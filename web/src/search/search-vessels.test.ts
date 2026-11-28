import { describe, expect, it } from 'vitest'
import { createVesselStore } from '../feed/vessel-store.ts'
import { testVessel } from '../vessels/testing/vessel.ts'
import { searchVessels } from './search-vessels.ts'

function storeOf(...vessels: ReturnType<typeof testVessel>[]) {
  const store = createVesselStore()
  store.applySnapshot({ serverTime: 0, vessels }, 0)
  return store
}

const store = storeOf(
  testVessel(219000001, { name: 'PRINSESSE BENEDIKTE' }),
  testVessel(219000002, { name: 'AURORA AF HELSINGBORG' }),
  testVessel(265000003, { name: 'HAMLET' }),
  testVessel(219123456, { name: null }),
)

const mmsis = (query: string, limit?: number) =>
  searchVessels(store, query, limit).map((vessel) => vessel.mmsi)

describe('searching the Vessels by name or MMSI', () => {
  it('matches part of a name, ignoring case', () => {
    expect(mmsis('hamlet')).toEqual([265000003])
    expect(mmsis('Benedik')).toEqual([219000001])
  })

  it('matches the start of an MMSI, including a Vessel with no name yet', () => {
    expect(mmsis('2191')).toEqual([219123456])
    expect(mmsis('265')).toEqual([265000003])
    expect(mmsis('123456')).toEqual([])
  })

  it('ranks names that start with the words first, then a word that does, then the rest', () => {
    const harbour = storeOf(
      testVessel(1, { name: 'NORDHAVN' }),
      testVessel(2, { name: 'ARK HAV' }),
      testVessel(3, { name: 'HAVØRN' }),
      testVessel(4, { name: 'HAVHINGSTEN' }),
    )
    const names = (query: string, limit?: number) =>
      searchVessels(harbour, query, limit).map((vessel) => vessel.name)
    expect(names('hav')).toEqual(['HAVHINGSTEN', 'HAVØRN', 'ARK HAV', 'NORDHAVN'])
    expect(names('hav', 2)).toEqual(['HAVHINGSTEN', 'HAVØRN'])
  })

  it('finds nothing for blank words', () => {
    expect(mmsis('   ')).toEqual([])
  })
})
