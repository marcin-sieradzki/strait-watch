import { STRAITS, WATCH_AREA } from '@strait-watch/ais'
import { describe, expect, it } from 'vitest'
import { LAND_FILES } from './land-files.ts'

describe('the land files', () => {
  it('bakes the Overview and one Close-up for every Strait in the registry', () => {
    expect(LAND_FILES.map((file) => file.name)).toEqual([
      'overview',
      'closeup-oresund',
      'closeup-storebaelt',
      'closeup-lillebaelt',
      'closeup-skagen',
    ])
  })

  it('bakes the Overview over the whole Watch Area, simplified to about 150 m', () => {
    const overview = LAND_FILES.find(({ name }) => name === 'overview')
    expect(overview).toEqual({ name: 'overview', extent: WATCH_AREA.utm, tolerance: 150 })
  })

  it('bakes each Close-up over its Strait’s extent from the registry, simplified to about 5 m', () => {
    for (const strait of STRAITS) {
      const file = LAND_FILES.find(({ name }) => name === `closeup-${strait.id}`)
      expect(file).toEqual({ name: `closeup-${strait.id}`, extent: strait.extent, tolerance: 5 })
    }
  })
})
