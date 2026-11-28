import { SSE_EVENT, type BatchEvent, type SnapshotEvent } from '@strait-watch/ais'
import { createSseParser } from './sse.ts'
import type { VesselStore } from './vessel-store.ts'

/** The browser's clock, injected so tests move time themselves. */
export type FeedClock = { now(): number }

export const systemFeedClock: FeedClock = { now: () => Date.now() }

/**
 * Where the stream stands: `idle` before `start` (and after `stop`), `connecting` until the
 * worker answers, `open` while events can arrive, `closed` once the stream has ended or failed.
 */
export type FeedStatus = 'idle' | 'connecting' | 'open' | 'closed'

/**
 * Reads the worker's SSE stream (`GET <url>/events`, ADR 0006) and applies each `snapshot` and
 * `batch` to the Vessel Store. It reads the stream with `fetch` rather than `EventSource` so it
 * also sees the heartbeat comments, which count as events for the time since the last one.
 */
export type FeedClient = {
  /** Opens the stream; does nothing while one is already open or opening. */
  start(): void
  /** Closes the stream and goes back to `idle`. */
  stop(): void
  status(): FeedStatus
  /** Server time (epoch ms) of the last snapshot, batch or heartbeat; null before the first. */
  lastEventAt(): number | null
  /** Calls `listener` when the status changes. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void
}

export function createFeedClient({
  url,
  store,
  fetch = globalThis.fetch,
  clock = systemFeedClock,
}: {
  /** The worker's base URL, such as `NEXT_PUBLIC_FEED_URL`. */
  url: string
  store: VesselStore
  fetch?: typeof globalThis.fetch
  clock?: FeedClock
}): FeedClient {
  let status: FeedStatus = 'idle'
  let lastEventAt: number | null = null
  let abort: AbortController | null = null
  const listeners = new Set<() => void>()

  const setStatus = (next: FeedStatus) => {
    if (status === next) return
    status = next
    for (const listener of listeners) listener()
  }

  const heard = () => {
    lastEventAt = store.serverNow(clock.now()) ?? clock.now()
  }

  const parser = () =>
    createSseParser({
      onEvent(event, data) {
        if (event === SSE_EVENT.snapshot)
          store.applySnapshot(JSON.parse(data) as SnapshotEvent, clock.now())
        else if (event === SSE_EVENT.batch)
          store.applyBatch(JSON.parse(data) as BatchEvent, clock.now())
        else return
        heard()
      },
      onComment: heard,
    })

  const read = async (signal: AbortSignal) => {
    const response = await fetch(new URL('/events', url), {
      signal,
      headers: { Accept: 'text/event-stream' },
      cache: 'no-store',
    })
    // A 503 (busy) or any other refusal ends the attempt like a dropped stream for now.
    if (!response.ok || !response.body) return
    setStatus('open')
    const events = parser()
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      events.push(value)
    }
  }

  const connect = (signal: AbortSignal) => {
    setStatus('connecting')
    read(signal)
      .catch(() => {})
      .finally(() => {
        if (signal.aborted) return
        setStatus('closed')
        // Reconnecting with backoff (and the busy state on a 503) starts here (spec #3, ticket 14).
      })
  }

  return {
    start() {
      if (abort) return
      abort = new AbortController()
      connect(abort.signal)
    },
    stop() {
      abort?.abort()
      abort = null
      setStatus('idle')
    },
    status: () => status,
    lastEventAt: () => lastEventAt,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
