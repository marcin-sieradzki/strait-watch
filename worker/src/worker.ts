import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { HealthReport } from '@strait-watch/ais'
import { createBroadcaster } from './broadcaster.ts'
import { systemClock, type Clock } from './clock.ts'
import type { FeedSource } from './feed-source.ts'
import { jsonLog, type Log } from './log.ts'
import { originPolicyFromEnv, type OriginPolicy } from './origins.ts'
import { createVesselRegistry } from './vessel-registry.ts'
import { createWarmStart, type WarmStartOptions } from './warm-start.ts'

export type Worker = {
  /** The HTTP server: `GET /events` is the SSE stream, `GET /health` the HealthReport. Call
   * `listen` on it. */
  server: Server
  /** Loads the warm start (if any), then starts the Feed Source and the timers. Never rejects. */
  start(): Promise<void>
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
  log = jsonLog,
  warmStart: warmStartOptions,
}: {
  source: FeedSource
  clock?: Clock
  /** Which browser origins may connect; the defaults when left out. */
  allowOrigin?: OriginPolicy
  /** The connection cap: past this many browsers, `/events` answers 503 (busy). */
  maxClients?: number
  /** Where connects, disconnects and refusals are logged; JSON lines on stdout by default. */
  log?: Log
  /** Where the registry is saved and loaded across restarts; off when left out (ADR 0008). */
  warmStart?: WarmStartOptions
}): Worker {
  const registry = createVesselRegistry({ clock })
  const warmStart =
    warmStartOptions && createWarmStart({ log, ...warmStartOptions, registry, clock })
  const broadcaster = createBroadcaster({ registry, clock, log })
  let lastMessageAt: number | null = null

  const routes: Record<
    string,
    (
      req: IncomingMessage,
      res: ServerResponse,
      cors: Record<string, string>,
      origin: string | null,
    ) => void
  > = {
    '/events': (_req, res, cors, origin) => {
      const clients = broadcaster.clientCount()
      if (clients >= maxClients) {
        log({ event: 'client-refused', reason: 'busy', origin, clients })
        res.writeHead(503, { 'Retry-After': '30', ...cors }).end()
        return
      }
      broadcaster.connect(res, cors, origin)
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
      log({ event: 'client-refused', reason: 'origin', origin })
      res.writeHead(403, { Vary: 'Origin' }).end()
      return
    }
    const cors: Record<string, string> = origin
      ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }
      : {}
    route(req, res, cors, origin ?? null)
  })

  return {
    server,
    start() {
      const run = () => {
        source.start(
          (message) => registry.apply(message),
          () => {
            lastMessageAt = clock.now()
          },
        )
        broadcaster.start()
        warmStart?.start()
      }
      // Without a warm start, everything starts synchronously.
      if (!warmStart) return Promise.resolve(run())
      return warmStart.load().then(run)
    },
    stop() {
      source.stop()
      warmStart?.stop()
      broadcaster.stop()
      return new Promise((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      })
    },
  }
}
