import { describe, expect, it } from 'vitest'
import { straitAt } from './strait-at.ts'

// Known-good points in UTM 32N metres, worked out by hand from the registry's centres and its
// 10 km half-side, not read back from the registry.
describe('the Strait a Vessel is in', () => {
  it('is the Strait whose Close-up extent holds its position', () => {
    // Øresund's centre, and a point 9.9 km north-east of it.
    expect(straitAt({ x: 728_031, y: 6_215_462 })).toBe('oresund')
    expect(straitAt({ x: 737_931, y: 6_225_362 })).toBe('oresund')
    expect(straitAt({ x: 628_779, y: 6_133_391 })).toBe('storebaelt')
    expect(straitAt({ x: 546_746, y: 6_150_682 })).toBe('lillebaelt')
    expect(straitAt({ x: 596_471, y: 6_399_804 })).toBe('skagen')
  })

  it('counts a position on the extent’s edge as inside', () => {
    expect(straitAt({ x: 718_031, y: 6_205_462 })).toBe('oresund')
  })

  it('is none just outside an extent, or out in the Kattegat away from every Strait', () => {
    expect(straitAt({ x: 738_032, y: 6_215_462 })).toBeNull()
    expect(straitAt({ x: 728_031, y: 6_205_461 })).toBeNull()
    expect(straitAt({ x: 640_000, y: 6_300_000 })).toBeNull()
  })
})
