import { describe, expect, it } from 'vitest'
import { captureSource } from './capture.ts'
import { manualClock } from './testing/manual-clock.ts'

function line(receivedAt: string, mmsi: number) {
  const message = {
    MessageType: 'PositionReport',
    Message: {
      PositionReport: { UserID: mmsi, Valid: true, Sog: 10, Latitude: 56.5, Longitude: 11.5 },
    },
  }
  return JSON.stringify({ receivedAt, message })
}

const CAPTURE = [
  line('2026-11-28T12:00:00.000Z', 219000001),
  line('2026-11-28T12:00:00.500Z', 265000002),
].join('\n')

function replay(options: { loop?: boolean; speed?: number }) {
  const clock = manualClock()
  const heard: { at: number; mmsi: number }[] = []
  const start = clock.now()
  captureSource(CAPTURE, { clock, ...options }).start((m) =>
    heard.push({ at: clock.now() - start, mmsi: m.mmsi }),
  )
  return { clock, heard }
}

describe('captureSource', () => {
  it('plays a Capture once by default', () => {
    const { clock, heard } = replay({})
    clock.advance(10_000)
    expect(heard).toEqual([
      { at: 0, mmsi: 219000001 },
      { at: 500, mmsi: 265000002 },
    ])
  })

  it('with loop, starts over a second after the last message, for ever', () => {
    const { clock, heard } = replay({ loop: true })
    clock.advance(3_000)
    expect(heard).toEqual([
      { at: 0, mmsi: 219000001 },
      { at: 500, mmsi: 265000002 },
      { at: 1_500, mmsi: 219000001 },
      { at: 2_000, mmsi: 265000002 },
      { at: 3_000, mmsi: 219000001 },
    ])
  })
})
