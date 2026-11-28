import { describe, expect, it } from 'vitest'
import { createVesselStore } from '../feed/vessel-store.ts'
import { FADE_OUT_MS, STALE_OPACITY, createDrawnVessels } from './drawn-vessels.ts'
import { testVessel } from './testing/vessel.ts'

const SERVER_START = 1_700_000_000_000

describe('Drawn Vessels', () => {
  it('glides on the server’s clock, however far off the browser’s is', () => {
    const store = createVesselStore()
    const ferry = testVessel(1, { x: 1_000, sog: 10, cog: 90, lastReportAt: SERVER_START })
    // The browser's clock is hours behind the server's.
    const browserStart = SERVER_START - 3 * 3_600_000
    store.applySnapshot({ serverTime: SERVER_START, vessels: [ferry] }, browserStart)
    const drawn = createDrawnVessels()
    const [glided] = drawn.frame(store, browserStart + 30_000)
    expect(Math.round(glided!.x)).toBe(1_154)
  })

  it('draws Stale Vessels faded and the rest solid', () => {
    const store = createVesselStore()
    store.applySnapshot(
      {
        serverTime: SERVER_START,
        vessels: [testVessel(1, { stale: true }), testVessel(2, { stale: false })],
      },
      SERVER_START,
    )
    const drawn = createDrawnVessels().frame(store, SERVER_START)
    expect(drawn.map(({ mmsi, opacity }) => [mmsi, opacity])).toEqual([
      [1, STALE_OPACITY],
      [2, 1],
    ])
    expect(STALE_OPACITY).toBeLessThan(0.6)
  })

  it('fades a removed Vessel out where it was, then drops it', () => {
    const store = createVesselStore()
    const leaving = testVessel(1, { x: 1_000, sog: 10, cog: 90, lastReportAt: SERVER_START })
    store.applySnapshot(
      { serverTime: SERVER_START, vessels: [leaving, testVessel(2)] },
      SERVER_START,
    )
    const drawn = createDrawnVessels()
    drawn.frame(store, SERVER_START + 10_000)
    store.applyBatch(
      { serverTime: SERVER_START + 10_000, changed: [], removed: [1] },
      SERVER_START + 10_000,
    )
    const opacityOf = (frame: readonly { mmsi: number; opacity: number }[]) =>
      frame.find(({ mmsi }) => mmsi === 1)?.opacity

    const justRemoved = drawn.frame(store, SERVER_START + 10_000)
    expect(opacityOf(justRemoved)).toBe(1)
    const fading = drawn.frame(store, SERVER_START + 10_000 + FADE_OUT_MS / 2)
    expect(opacityOf(fading)).toBeCloseTo(0.5)
    // It stays where it was last drawn instead of gliding on.
    expect(Math.round(fading.find(({ mmsi }) => mmsi === 1)!.x)).toBe(1_051)
    const gone = drawn.frame(store, SERVER_START + 10_000 + FADE_OUT_MS)
    expect(gone.map(({ mmsi }) => mmsi)).toEqual([2])
  })
})
