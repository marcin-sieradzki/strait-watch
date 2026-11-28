import { describe, expect, it } from 'vitest'
import { RING_MIN_PIXELS, ringRadius } from './picked-highlight.ts'

// The 28° lens 800 px tall: 50 km off it sees 2 × 50 km × tan 14° / 800 ≈ 31.17 m a pixel.
const far = { fov: 28, viewportHeight: 800, distance: 50_000 }
const metresPerPixel = 31.166

describe('the picked Vessel’s ring', () => {
  it('is never smaller on screen than 28 px across, however small the glyph', () => {
    expect(RING_MIN_PIXELS).toBeGreaterThanOrEqual(28)
    expect((2 * ringRadius(106, far)) / metresPerPixel).toBeCloseTo(RING_MIN_PIXELS, 1)
  })

  it('rings a glyph that is large on screen a little wider than its length', () => {
    // 500 m away, 0.31 m a pixel: a 106 m ferry is about 340 px long.
    const near = { ...far, distance: 500 }
    expect(ringRadius(106, near)).toBeCloseTo(106 * 0.75)
  })
})
