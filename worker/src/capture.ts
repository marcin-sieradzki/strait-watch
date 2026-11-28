import { systemClock, type Clock } from './clock.ts'
import type { FeedSource } from './feed-source.ts'
import { parseAisstreamMessage } from './aisstream.ts'
import type { Log } from './log.ts'

/**
 * One line of a Capture: a raw aisstream message and when it was received (ISO 8601). A Capture is
 * newline-delimited JSON of these.
 */
export type CaptureLine = { receivedAt: string; message: unknown }

/** With `loop`, how long a replay waits after the last message before starting over. */
export const LOOP_GAP_MS = 1_000

/**
 * A Feed Source that replays a Capture on its original time gaps, divided by `speed` (2 plays
 * twice as fast). The first message goes out on `start`. Each raw message that yields nothing is
 * logged as `message-dropped`. With `loop` it starts over LOOP_GAP_MS after the last message, for
 * local development that shouldn't go quiet after one pass.
 */
export function captureSource(
  capture: string,
  {
    speed = 1,
    loop = false,
    clock = systemClock,
    log = () => {},
  }: { speed?: number; loop?: boolean; clock?: Clock; log?: Log } = {},
): FeedSource {
  const lines = capture
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as CaptureLine)
    .map((line) => ({ at: Date.parse(line.receivedAt), message: line.message }))
  let cancel: (() => void) | null = null

  return {
    start(onMessage, onReceived = () => {}) {
      if (lines.length === 0) return
      const first = lines[0].at
      let startedAt = clock.now()
      let next = 0
      const playDue = () => {
        cancel = null
        const elapsed = (clock.now() - startedAt) * speed
        while (next < lines.length && lines[next].at - first <= elapsed) {
          const raw = lines[next].message
          onReceived()
          const messages = parseAisstreamMessage(raw)
          if (messages.length === 0) log(droppedEntry(raw))
          for (const message of messages) onMessage(message)
          next++
        }
        if (next < lines.length) {
          const wait = Math.ceil((lines[next].at - first - elapsed) / speed)
          cancel = clock.setTimeout(playDue, wait)
        } else if (loop) {
          cancel = clock.setTimeout(() => {
            startedAt = clock.now()
            next = 0
            playDue()
          }, LOOP_GAP_MS)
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
