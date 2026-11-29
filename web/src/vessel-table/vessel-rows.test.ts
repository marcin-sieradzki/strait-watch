import { STRAITS, boxCentre } from '@strait-watch/ais'
import { describe, expect, it } from 'vitest'
import { testVessel } from '../vessels/testing/vessel.ts'
import { vesselRow, vesselRows } from './vessel-rows.ts'

const oresund = boxCentre(STRAITS.find(({ id }) => id === 'oresund')!.extent)
const skagen = boxCentre(STRAITS.find(({ id }) => id === 'skagen')!.extent)

describe('the Vessel table rows', () => {
  it('names a Vessel by its broadcast name, or its MMSI when it sends none', () => {
    expect(vesselRow(testVessel(219000001, { name: 'HAMLET' })).name).toBe('HAMLET')
    expect(vesselRow(testVessel(219000002, { name: null })).name).toBe('MMSI 219000002')
  })

  it('says which Strait each Vessel is in', () => {
    expect(vesselRow(testVessel(219000001, oresund)).strait).toBe('oresund')
    expect(vesselRow(testVessel(219000002, { x: 0, y: 0 })).strait).toBeNull()
  })

  it('lists every Vessel in the Overview, and only the Strait’s in its Close-up', () => {
    const vessels = [
      testVessel(219000001, oresund),
      testVessel(219000002, skagen),
      testVessel(219000003, { x: 0, y: 0 }),
    ]
    expect(vesselRows(vessels, null).map((row) => row.mmsi)).toEqual([
      219000001, 219000002, 219000003,
    ])
    expect(vesselRows(vessels, 'skagen').map((row) => row.mmsi)).toEqual([219000002])
  })
})
