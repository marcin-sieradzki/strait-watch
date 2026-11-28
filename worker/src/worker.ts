import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { HealthReport } from '@strait-watch/ais'
import { createBroadcaster } from './broadcaster.ts'
import { systemClock, type Clock } from './clock.ts'
import type { FeedSource } from './feed-source.ts'
import { originPolicyFromEnv, type OriginPolicy } from './origins.ts'
import { createVesselRegistry } from './vessel-registry.ts'

export type Worker = {
  /** The HTTP server: `GET /events` is the SSE stream, `GET /health` the HealthReport. Call
   * `listen` on it. */
  server: Server
  /** Starts the Feed Source and the broadcast timers. */
  start(): void
  /** Stops the source, ends every stream and closes the server. */
  stop(): Promise<void>
}

/** How many browsers may hold an SSE stream at once by default; the next one gets a 503. */
export const DEFAULT_MAX_CLIENTS = 500

/** The worker: a Feed Source into the Vessel Registry, broadcast over SSE from plain node:http. */
export function createWorker({
  source,
  clock = systemClock,
  allowOrigin = originPolicyFromEnv({}),
  maxClients = DEFAULT_MAX_CLIENTS,
}: {
  source: FeedSource
  clock?: Clock
  /** Which browser origins may connect; the defaults when left out. */
  allowOrigin?: OriginPolicy
  /** The connection cap: past this many browsers, `/events` answers 503 (busy). */
  maxClients?: number
}): Worker {
  const registry = createVesselRegistry({ clock })
  const broadcaster = createBroadcaster({ registry, clock })
  let lastMessageAt: number | null = null

  const routes: Record<
    string,
    (req: IncomingMessage, res: ServerResponse, cors: Record<string, string>) => void
  > = {
    '/events': (_req, res, cors) => {
      if (broadcaster.clientCount() >= maxClients) {
        res.writeHead(503, { 'Retry-After': '30', ...cors }).end()
        return
      }
      broadcaster.connect(res, cors)
    },
    '/health': (_req, res, cors) => {
      const health: HealthReport = {
        lastMessageAgeMs: lastMessageAt === null ? null : clock.now() - lastMessageAt,
        vessels: registry.size(),
        clients: broadcaster.clientCount(),
      }
      res
        .writeHead(200, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          ...cors,
        })
        .end(JSON.stringify(health))
    },
  }

  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://worker').pathname
    const route = req.method === 'GET' ? routes[path] : undefined
    if (!route) {
      res.writeHead(404).end()
      return
    }
    // Browsers send Origin; curl and health checks don't, and are served without CORS headers.
    const origin = req.headers.origin
    if (origin !== undefined && !allowOrigin(origin)) {
      res.writeHead(403, { Vary: 'Origin' }).end()
      return
    }
    route(req, res, origin ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {})
  })

  return {
    server,
    start() {
      source.start((message) => {
        lastMessageAt = clock.now()
        registry.apply(message)
      })
      broadcaster.start()
    },
    stop() {
      source.stop()
      broadcaster.stop()
      return new Promise((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      })
    },
  }
}
