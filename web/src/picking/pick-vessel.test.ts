import { describe, expect, it } from 'vitest'
import { createVesselStore } from '../feed/vessel-store.ts'
import { testVessel } from '../vessels/testing/vessel.ts'
import { pickVesselEvent } from './pick-vessel.ts'

function storeWith(...vessels: ReturnType<typeof testVessel>[]) {
  const store = createVesselStore()
  store.applySnapshot({ serverTime: 0, vessels }, 0)
  return store
}

describe('picking a Vessel by MMSI', () => {
  it('asks for the Close-up of the Strait the Vessel is in', () => {
    // Off Helsingør, inside Øresund's extent.
    const store = storeWith(testVessel(219_000_001, { x: 727_000, y: 6_216_000 }))
    expect(pickVesselEvent(store, 219_000_001)).toEqual({
      type: 'pickVessel',
      mmsi: 219_000_001,
      strait: 'oresund',
    })
  })

  it('asks for no Strait for a Vessel out in the Kattegat', () => {
    const store = storeWith(testVessel(219_000_002, { x: 640_000, y: 6_300_000 }))
    expect(pickVesselEvent(store, 219_000_002)).toEqual({
      type: 'pickVessel',
      mmsi: 219_000_002,
      strait: null,
    })
  })

  it('is nothing for an MMSI the store doesn’t hold', () => {
    expect(pickVesselEvent(storeWith(), 219_000_003)).toBeNull()
  })
})
