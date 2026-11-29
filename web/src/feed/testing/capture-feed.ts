import { readFileSync } from 'node:fs'
import {
  HEARTBEAT_FRAME,
  SSE_EVENT,
  STREAM_PREAMBLE,
  encodeEvent,
  type BatchEvent,
  type SnapshotEvent,
} from '@strait-watch/ais'
// The worker's own Capture replay and Vessel Registry build the events, so the stream a test
// feeds the Feed Client is the one the worker would send for the same Capture (ADR 0009).
import { captureSource } from '../../../../worker/src/capture.ts'
import { createVesselRegistry } from '../../../../worker/src/vessel-registry.ts'
import { manualClock } from '../../../../worker/src/testing/manual-clock.ts'

/** The committed Capture of the whole Watch Area. */
export const WATCH_AREA_CAPTURE = readFileSync(
  new URL('../../../../worker/src/fixtures/watch-area.ndjson', import.meta.url),
  'utf8',
)

/** Frames are cut into chunks this long, so the Feed Client must join lines across reads. */
const CHUNK = 997

/**
 * A fake worker for Feed Client tests: it replays a Capture into the worker's Vessel Registry on
 * a manual clock, and serves the result as an SSE stream through `fetch`. Nothing is sent until
 * the test says so: `sendSnapshot` on connect, then `stream` for the worker's batch-a-second.
 */
export function captureFeed({ capture = WATCH_AREA_CAPTURE }: { capture?: string } = {}) {
  const clock = manualClock(Date.parse('2026-11-28T13:13:30.000Z'))
  const registry = createVesselRegistry({ clock })
  const source = captureSource(capture, { clock })
  source.start((message) => registry.apply(message))

  let controller: ReadableStreamDefaultController<Uint8Array> | null = null
  let closeCurrent = () => {}
  const encoder = new TextEncoder()
  const requests: string[] = []
  let streams = 0
  /** How the next fetches answer: with the stream, a 503, or a network failure. */
  let answer: 'stream' | 'busy' | 'offline' = 'stream'

  const push = (text: string) => {
    if (!controller) throw new Error('No Feed Client is connected')
    for (let at = 0; at < text.length; at += CHUNK)
      controller.enqueue(encoder.encode(text.slice(at, at + CHUNK)))
  }

  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push(String(input))
    if (answer === 'offline') throw new TypeError('Failed to fetch')
    if (answer === 'busy') return new Response('busy', { status: 503 })
    let open = true
    const close = () => {
      if (!open) return
      open = false
      streams -= 1
    }
    streams += 1
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c
        init?.signal?.addEventListener('abort', () => {
          close()
          if (controller === c) controller = null
          c.error(init.signal?.reason)
        })
      },
      cancel: close,
    })
    closeCurrent = close
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    })
  }) as typeof globalThis.fetch

  return {
    clock,
    registry,
    fetch,
    /** The URLs the Feed Client fetched. */
    requests,
    /** Replays `ms` of the Capture into the registry without sending anything. */
    replay(ms: number) {
      clock.advance(ms)
    },
    sendSnapshot() {
      const snapshot: SnapshotEvent = { serverTime: clock.now(), vessels: registry.snapshot() }
      push(STREAM_PREAMBLE + encodeEvent(SSE_EVENT.snapshot, snapshot))
    },
    /** Replays `ms` of the Capture, sending a batch at the end of each second that changed something. */
    stream(ms: number) {
      for (let left = ms; left > 0; left -= 1_000) {
        clock.advance(Math.min(1_000, left))
        const changes = registry.takeChanges()
        if (!changes) continue
        const batch: BatchEvent = { serverTime: clock.now(), ...changes }
        push(encodeEvent(SSE_EVENT.batch, batch))
      }
    },
    /** Sends `text` as it is, for frames the worker would never send. */
    sendRaw(text: string) {
      push(text)
    },
    /** Sends the worker's heartbeat comment. */
    ping() {
      push(HEARTBEAT_FRAME)
    },
    /** Ends the stream, as the worker does when it stops. */
    end() {
      controller?.close()
      controller = null
      closeCurrent()
    },
    /** How many streams are open right now. */
    openStreams: () => streams,
    /** From now on, refuse each connection with a 503, as the worker does at its cap. */
    busy() {
      answer = 'busy'
    },
    /** From now on, fail each fetch as the network does when the worker is unreachable. */
    offline() {
      answer = 'offline'
    },
    /** From now on, answer each fetch with the stream again. */
    online() {
      answer = 'stream'
    },
  }
}
