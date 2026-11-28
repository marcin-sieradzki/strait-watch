import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createBroadcaster } from './broadcaster.ts'
import { systemClock, type Clock } from './clock.ts'
import type { FeedSource } from './feed-source.ts'
import { originPolicyFromEnv, type OriginPolicy } from './origins.ts'
import { createVesselRegistry } from './vessel-registry.ts'
import { createWarmStart, type WarmStartOptions } from './warm-start.ts'

export type Worker = {
  /** The HTTP server: `GET /events` is the SSE stream. Call `listen` on it. */
  server: Server
  /** Loads the warm start (if any), then starts the Feed Source and the timers. Never rejects. */
  start(): Promise<void>
  /** Stops the source, ends every stream and closes the server. */
  stop(): Promise<void>
}

/** The worker: a Feed Source into the Vessel Registry, broadcast over SSE from plain node:http. */
export function createWorker({
  source,
  clock = systemClock,
  allowOrigin = originPolicyFromEnv({}),
  warmStart: warmStartOptions,
}: {
  source: FeedSource
  clock?: Clock
  /** Which browser origins may connect; the defaults when left out. */
  allowOrigin?: OriginPolicy
  /** Where the registry is saved and loaded across restarts; off when left out (ADR 0008). */
  warmStart?: WarmStartOptions
}): Worker {
  const registry = createVesselRegistry({ clock })
  const warmStart = warmStartOptions && createWarmStart({ ...warmStartOptions, registry, clock })
  const broadcaster = createBroadcaster({ registry, clock })

  const routes: Record<
    string,
    (req: IncomingMessage, res: ServerResponse, cors: Record<string, string>) => void
  > = {
    '/events': (_req, res, cors) => broadcaster.connect(res, cors),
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
      const run = () => {
        source.start((message) => registry.apply(message))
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
