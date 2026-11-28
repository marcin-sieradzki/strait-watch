import { systemClock, type Clock } from './clock.ts'
import type { FeedSource } from './feed-source.ts'
import { parseAisstreamMessage } from './aisstream.ts'
import type { Log } from './log.ts'

/**
 * One line of a Capture: a raw aisstream message and when it was received (ISO 8601). A Capture is
 * newline-delimited JSON of these.
 */
export type CaptureLine = { receivedAt: string; message: unknown }

/**
 * A Feed Source that replays a Capture on its original time gaps, divided by `speed` (2 plays
 * twice as fast). The first message goes out on `start`. Each raw message that yields nothing is
 * logged as `message-dropped`.
 */
export function captureSource(
  capture: string,
  {
    speed = 1,
    clock = systemClock,
    log = () => {},
  }: { speed?: number; clock?: Clock; log?: Log } = {},
): FeedSource {
  const lines = capture
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as CaptureLine)
    .map((line) => ({ at: Date.parse(line.receivedAt), message: line.message }))
  let cancel: (() => void) | null = null

  return {
    start(onMessage) {
      if (lines.length === 0) return
      const first = lines[0].at
      const startedAt = clock.now()
      let next = 0
      const playDue = () => {
        cancel = null
        const elapsed = (clock.now() - startedAt) * speed
        while (next < lines.length && lines[next].at - first <= elapsed) {
          const raw = lines[next].message
          const messages = parseAisstreamMessage(raw)
          if (messages.length === 0) log(droppedEntry(raw))
          for (const message of messages) onMessage(message)
          next++
        }
        if (next < lines.length) {
          const wait = Math.ceil((lines[next].at - first - elapsed) / speed)
          cancel = clock.setTimeout(playDue, wait)
        }
      }
      playDue()
    },
    stop() {
      cancel?.()
      cancel = null
    },
  }
}

/** The log entry for a raw aisstream message that yielded nothing: its type and MMSI, if any. */
export function droppedEntry(raw: unknown) {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const meta = (typeof r.MetaData === 'object' && r.MetaData !== null ? r.MetaData : {}) as Record<
    string,
    unknown
  >
  return {
    event: 'message-dropped',
    messageType: typeof r.MessageType === 'string' ? r.MessageType : null,
    mmsi: typeof meta.MMSI === 'number' ? meta.MMSI : null,
  }
}
