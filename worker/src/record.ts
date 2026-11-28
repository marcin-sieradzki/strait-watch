import { systemClock, type Clock } from './clock.ts'
import type { CaptureLine } from './capture.ts'
import type { AisstreamConnection } from './live-source.ts'

/**
 * Records a Capture: every raw aisstream message the connection delivers for `minutes`, written as
 * one Capture line each (`{"receivedAt": ISO, "message": raw}` and a newline). Junk is kept, so a
 * replay exercises the same filtering as the live feed. Resolves with the message count once the
 * time is up and the connection is closed.
 */
export function recordCapture({
  connection,
  minutes,
  write,
  clock = systemClock,
}: {
  connection: AisstreamConnection
  minutes: number
  write: (line: string) => void
  clock?: Clock
}): Promise<{ messages: number }> {
  return new Promise((resolve) => {
    let messages = 0
    let recording = true
    clock.setTimeout(() => {
      recording = false
      connection.stop()
      resolve({ messages })
    }, minutes * 60_000)
    connection.start((message, receivedAt) => {
      if (!recording) return
      const line: CaptureLine = { receivedAt: new Date(receivedAt).toISOString(), message }
      write(JSON.stringify(line) + '\n')
      messages++
    })
  })
}
