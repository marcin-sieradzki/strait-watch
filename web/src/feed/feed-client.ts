import { SSE_EVENT, decodeFeedEvent } from '@strait-watch/ais'
import { createSseParser } from './sse.ts'
import type { VesselStore } from './vessel-store.ts'

/** The browser's clock and timers, injected so tests move time themselves. */
export type FeedClock = {
  now(): number
  /** Runs `run` once after `ms`; the returned function cancels it. */
  setTimeout(run: () => void, ms: number): () => void
}

export const systemFeedClock: FeedClock = {
  now: () => Date.now(),
  setTimeout(run, ms) {
    const handle = setTimeout(run, ms)
    return () => clearTimeout(handle)
  },
}

/**
 * Where the stream stands: `idle` before `start` (and after `stop`), `connecting` until the
 * worker answers, `open` while events can arrive, `closed` once the stream has ended or failed,
 * and `busy` when the worker refused it with a 503 (its connection cap). From `closed` and `busy`
 * the client tries again after a backoff.
 */
export type FeedStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'busy'

/**
 * What the Feed Notice tells the visitor: `delayed` when the Vessels may not be current (more
 * than {@link DELAYED_AFTER_MS} since the last event, or the stream is down), `busy` when the
 * worker is at its connection cap.
 */
export type FeedNotice = 'delayed' | 'busy'

/** Silence longer than this, on server time and heartbeats included, makes the feed delayed. */
export const DELAYED_AFTER_MS = 60_000

/** The first reconnect waits this long; each failed attempt doubles it, up to the cap. */
export const RECONNECT_BASE_MS = 1_000
export const RECONNECT_MAX_MS = 30_000

/**
 * Reads the worker's SSE stream (`GET <url>/events`, ADR 0006) and applies each `snapshot` and
 * `batch` to the Vessel Store. It reads the stream with `fetch` rather than `EventSource` so it
 * also sees the heartbeat comments, which count as events for the time since the last one. When
 * the stream ends or is refused it reconnects with backoff, one stream at a time; the worker
 * opens each stream with a fresh snapshot.
 */
export type FeedClient = {
  /** Opens the stream; does nothing while one is already open, opening or waiting to retry. */
  start(): void
  /** Closes the stream, cancels any retry and goes back to `idle`. */
  stop(): void
  status(): FeedStatus
  /** What the Feed Notice should say, or null when the Vessels are current. */
  notice(): FeedNotice | null
  /** Server time (epoch ms) of the last snapshot, batch or heartbeat; null before the first. */
  lastEventAt(): number | null
  /** Calls `listener` when the status or the notice changes. Returns the unsubscribe function. */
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
  let notice: FeedNotice | null = null
  let lastEventAt: number | null = null
  /** Server time the current stream opened, so silence counts from there before its first event. */
  let openedAt: number | null = null
  /** Whether a stream has dropped since `start`, so reconnecting counts as disconnected. */
  let dropped = false
  let failures = 0
  let abort: AbortController | null = null
  let cancelRetry: (() => void) | null = null
  let cancelSilence: (() => void) | null = null
  const listeners = new Set<() => void>()

  const serverNow = () => store.serverNow(clock.now()) ?? clock.now()

  const deriveNotice = (): FeedNotice | null => {
    if (status === 'busy') return 'busy'
    if (status === 'closed' || (status === 'connecting' && dropped)) return 'delayed'
    if (status !== 'open') return null
    const since = lastEventAt ?? openedAt
    return since !== null && serverNow() - since > DELAYED_AFTER_MS ? 'delayed' : null
  }

  const update = () => {
    const next = deriveNotice()
    if (next === notice) return false
    notice = next
    return true
  }

  const emit = () => {
    for (const listener of listeners) listener()
  }

  const setStatus = (next: FeedStatus) => {
    const changed = status !== next
    status = next
    if (update() || changed) emit()
  }

  /** Looks again just after the silence would pass the limit. */
  const watchSilence = () => {
    cancelSilence?.()
    cancelSilence = clock.setTimeout(() => {
      cancelSilence = null
      if (update()) emit()
    }, DELAYED_AFTER_MS + 1)
  }

  const heard = () => {
    lastEventAt = serverNow()
    watchSilence()
    if (update()) emit()
  }

  const parser = () =>
    createSseParser({
      onEvent(name, data) {
        const decoded = decodeFeedEvent(name, data)
        if (!decoded) {
          // Other names are ignored; a snapshot or batch that isn't JSON ends the stream, and the
          // reconnect opens a fresh one with a new snapshot.
          if (name === SSE_EVENT.snapshot || name === SSE_EVENT.batch)
            throw new Error(`The feed sent a ${name} that isn't JSON`)
          return
        }
        if (decoded.kind === 'snapshot') {
          store.applySnapshot(decoded.event, clock.now())
          failures = 0
        } else store.applyBatch(decoded.event, clock.now())
        heard()
      },
      onComment: heard,
    })

  /** Reads one stream to its end; resolves to the status the attempt ends in. */
  const read = async (signal: AbortSignal): Promise<'closed' | 'busy'> => {
    const response = await fetch(new URL('/events', url), {
      signal,
      headers: { Accept: 'text/event-stream' },
      cache: 'no-store',
    })
    if (response.status === 503) return 'busy'
    if (!response.ok || !response.body) return 'closed'
    openedAt = serverNow()
    watchSilence()
    setStatus('open')
    const events = parser()
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return 'closed'
      events.push(value)
    }
  }

  const connect = (signal: AbortSignal) => {
    setStatus('connecting')
    read(signal)
      .catch((): 'closed' => 'closed')
      .then((ended) => {
        if (signal.aborted) return
        dropped = true
        openedAt = null
        cancelSilence?.()
        cancelSilence = null
        setStatus(ended)
        const wait = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * 2 ** failures)
        failures += 1
        cancelRetry = clock.setTimeout(() => {
          cancelRetry = null
          if (!signal.aborted) connect(signal)
        }, wait)
      })
  }

  return {
    start() {
      if (abort) return
      abort = new AbortController()
      dropped = false
      failures = 0
      connect(abort.signal)
    },
    stop() {
      abort?.abort()
      abort = null
      cancelRetry?.()
      cancelRetry = null
      cancelSilence?.()
      cancelSilence = null
      openedAt = null
      setStatus('idle')
    },
    status: () => status,
    notice: () => notice,
    lastEventAt: () => lastEventAt,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
