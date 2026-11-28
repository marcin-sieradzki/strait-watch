import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createBroadcaster } from './broadcaster.ts'
import { systemClock, type Clock } from './clock.ts'
import type { FeedSource } from './feed-source.ts'
import { createVesselRegistry } from './vessel-registry.ts'

export type Worker = {
  /** The HTTP server: `GET /events` is the SSE stream. Call `listen` on it. */
  server: Server
  /** Starts the Feed Source and the broadcast timers. */
  start(): void
  /** Stops the source, ends every stream and closes the server. */
  stop(): Promise<void>
}

/** The worker: a Feed Source into the Vessel Registry, broadcast over SSE from plain node:http. */
export function createWorker({
  source,
  clock = systemClock,
}: {
  source: FeedSource
  clock?: Clock
}): Worker {
  const registry = createVesselRegistry({ clock })
  const broadcaster = createBroadcaster({ registry, clock })

  const routes: Record<string, (req: IncomingMessage, res: ServerResponse) => void> = {
    '/events': (_req, res) => broadcaster.connect(res),
  }

  const server = createServer((req, res) => {
    const path = new URL(req.url ?? '/', 'http://worker').pathname
    const route = req.method === 'GET' ? routes[path] : undefined
    if (!route) {
      res.writeHead(404).end()
      return
    }
    route(req, res)
  })

  return {
    server,
    start() {
      source.start((message) => registry.apply(message))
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
