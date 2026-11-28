import { systemClock, type Clock } from './clock.ts'
import type { FeedSource } from './feed-source.ts'
import { parseAisstreamMessage } from './aisstream.ts'

/**
 * One line of a Capture: a raw aisstream message and when it was received (ISO 8601). A Capture is
 * newline-delimited JSON of these.
 */
export type CaptureLine = { receivedAt: string; message: unknown }

/**
 * A Feed Source that replays a Capture on its original time gaps, divided by `speed` (2 plays
 * twice as fast). The first message goes out on `start`.
 */
export function captureSource(
  capture: string,
  { speed = 1, clock = systemClock }: { speed?: number; clock?: Clock } = {},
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
          for (const message of parseAisstreamMessage(lines[next].message)) onMessage(message)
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
