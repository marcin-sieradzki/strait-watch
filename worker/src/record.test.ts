import { describe, expect, it } from 'vitest'
import { captureSource } from './capture.ts'
import type { AisMessage } from './feed-source.ts'
import { aisstreamConnection, type OpenSocket, type SocketEvents } from './live-source.ts'
import { recordCapture } from './record.ts'
import { manualClock } from './testing/manual-clock.ts'

function report(mmsi: number, lat: number, lon: number) {
  return {
    MessageType: 'PositionReport',
    MetaData: { MMSI: mmsi },
    Message: {
      PositionReport: { UserID: mmsi, Valid: true, Sog: 10, Latitude: lat, Longitude: lon },
    },
  }
}

describe('recordCapture', () => {
  it('writes each raw message with its receive time for the given minutes, and the Capture replays', async () => {
    const clock = manualClock(Date.parse('2026-11-28T12:00:00.000Z'))
    let server: SocketEvents | undefined
    let closed = false
    const openSocket: OpenSocket = (_url, on) => {
      server = on
      return { send: () => {}, close: () => ((closed = true), on.close()) }
    }
    const connection = aisstreamConnection({ apiKey: 'k', openSocket, clock, log: () => {} })
    const lines: string[] = []

    const done = recordCapture({ connection, clock, minutes: 1, write: (line) => lines.push(line) })
    server!.open()
    server!.message(JSON.stringify({ MessageType: 'SubscriptionConfirmation', Message: {} }))
    clock.advance(500)
    server!.message(JSON.stringify(report(219000001, 56.5, 11.5)))
    clock.advance(1_000)
    // Junk is recorded too, so replays exercise the filtering.
    server!.message(JSON.stringify(report(992191234, 56.5, 11.5)))
    clock.advance(58_500)
    server!.message(JSON.stringify(report(265000002, 55.7, 12.7)))
    await expect(done).resolves.toEqual({ messages: 2 })
    expect(closed).toBe(true)

    expect(lines).toEqual([
      `{"receivedAt":"2026-11-28T12:00:00.500Z","message":${JSON.stringify(report(219000001, 56.5, 11.5))}}\n`,
      `{"receivedAt":"2026-11-28T12:00:01.500Z","message":${JSON.stringify(report(992191234, 56.5, 11.5))}}\n`,
    ])

    const replayed: AisMessage[] = []
    captureSource(lines.join(''), { clock }).start((message) => replayed.push(message))
    clock.advance(2_000)
    expect(replayed).toMatchObject([{ kind: 'position', mmsi: 219000001, lat: 56.5, lon: 11.5 }])
  })
})
