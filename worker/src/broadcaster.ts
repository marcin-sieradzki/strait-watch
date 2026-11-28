import type { ServerResponse } from 'node:http'
import {
  BATCH_INTERVAL_MS,
  HEARTBEAT_INTERVAL_MS,
  SSE_EVENT,
  type BatchEvent,
  type SnapshotEvent,
} from '@strait-watch/ais'
import type { Clock } from './clock.ts'
import type { Log } from './log.ts'
import type { VesselRegistry } from './vessel-registry.ts'

/**
 * Streams the Vessel Registry to browsers over SSE (ADR 0006): the snapshot on connect, a batch
 * of changes every second when there are any, and a heartbeat comment every 15 seconds.
 */
export type Broadcaster = {
  /** Turns `res` into an SSE stream and sends it the snapshot. `headers` go on the response;
   * `origin` (null for non-browsers) goes in the connect and disconnect logs. */
  connect(res: ServerResponse, headers?: Record<string, string>, origin?: string | null): void
  /** How many browsers are connected. */
  clientCount(): number
  start(): void
  /** Stops the timers and ends every stream. */
  stop(): void
}

export function createBroadcaster({
  registry,
  clock,
  log = () => {},
}: {
  registry: VesselRegistry
  clock: Clock
  log?: Log
}): Broadcaster {
  const clients = new Set<ServerResponse>()
  let cancelTimers: (() => void)[] = []

  const sendAll = (chunk: string) => {
    for (const res of clients) res.write(chunk)
  }

  const tick = () => {
    const changes = registry.takeChanges()
    if (!changes) return
    const batch: BatchEvent = { serverTime: clock.now(), ...changes }
    sendAll(frame(SSE_EVENT.batch, batch))
  }

  return {
    connect(res, headers = {}, origin = null) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
        ...headers,
      })
      const snapshot: SnapshotEvent = { serverTime: clock.now(), vessels: registry.snapshot() }
      res.write('retry: 3000\n\n' + frame(SSE_EVENT.snapshot, snapshot))
      clients.add(res)
      log({ event: 'client-connected', origin, clients: clients.size })
      res.on('close', () => {
        if (!clients.delete(res)) return
        log({ event: 'client-disconnected', origin, clients: clients.size })
      })
    },
    clientCount: () => clients.size,
    start() {
      cancelTimers = [
        clock.setInterval(tick, BATCH_INTERVAL_MS),
        clock.setInterval(() => sendAll(': ping\n\n'), HEARTBEAT_INTERVAL_MS),
      ]
    },
    stop() {
      for (const cancel of cancelTimers) cancel()
      cancelTimers = []
      for (const res of clients) res.end()
      clients.clear()
    },
  }
}

/** One named SSE event. JSON.stringify output has no raw newlines, so one data line is enough. */
function frame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}
