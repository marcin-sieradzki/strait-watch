import { describe, expect, it } from 'vitest'
import { shadowPose } from './shadow.ts'

describe('a Vessel’s shadow on the water', () => {
  // A glyph drawn 100 m long and 16 m across, centred 2 km east and 1 km north of the origin.
  const glyph = { x: 2_000, z: -1_000, length: 100, width: 16 }

  it('falls south-east of the glyph, a fifth of its drawn length away', () => {
    const { x, z } = shadowPose(glyph)
    // South-east in scene space is +x and +z, equally.
    expect(x - glyph.x).toBeCloseTo(20 / Math.SQRT2)
    expect(z - glyph.z).toBeCloseTo(20 / Math.SQRT2)
  })

  it('is a little longer and wider than the glyph, so its soft edge shows round the hull', () => {
    const { length, width } = shadowPose(glyph)
    expect(length).toBeCloseTo(115)
    expect(width).toBeCloseTo(28)
  })

  it('grows with the drawn length, so an Overview glyph enlarged on screen keeps its shadow', () => {
    const enlarged = shadowPose({ ...glyph, length: 1_400, width: 400 })
    expect(enlarged.length).toBeCloseTo(1_610)
    expect(enlarged.x - glyph.x).toBeCloseTo(280 / Math.SQRT2)
  })
})
