import { Object3D, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { glyphLength, glyphYaw, DEFAULT_LENGTH } from './glyph-pose.ts'

/** Where a glyph modelled bow-forward (bow toward scene north, -z) points after the yaw. */
function bowAfter(yaw: number | null) {
  const glyph = new Object3D()
  glyph.rotation.y = yaw ?? 0
  glyph.updateMatrixWorld()
  const bow = new Vector3(0, 0, -1).transformDirection(glyph.matrixWorld)
  return [bow.x, bow.y, bow.z].map((n) => Math.round(n * 1000) / 1000 + 0)
}

describe('glyphYaw', () => {
  it('points the bow along the heading: east is +x, south is +z in scene space', () => {
    expect(bowAfter(glyphYaw({ heading: 0, cog: 200 }))).toEqual([0, 0, -1])
    expect(bowAfter(glyphYaw({ heading: 90, cog: 200 }))).toEqual([1, 0, 0])
    expect(bowAfter(glyphYaw({ heading: 180, cog: null }))).toEqual([0, 0, 1])
    expect(bowAfter(glyphYaw({ heading: 270, cog: null }))).toEqual([-1, 0, 0])
  })

  it('falls back to course when the transponder sends no heading', () => {
    expect(bowAfter(glyphYaw({ heading: null, cog: 90 }))).toEqual([1, 0, 0])
  })

  it('has no direction with neither heading nor course', () => {
    expect(glyphYaw({ heading: null, cog: null })).toBeNull()
  })
})

describe('glyphLength', () => {
  // A 90° lens 1000 px tall sees 1000 m from 500 m away: one metre a pixel.
  const lens = { fov: 90, viewportHeight: 1000 }

  it('keeps the true length when the Vessel is already bigger than the minimum on screen', () => {
    const at = { ...lens, distance: 500, minPixels: 14 }
    expect(glyphLength({ length: 200, vesselClass: 'cargo' }, at)).toBeCloseTo(200)
  })

  it('enlarges a Vessel to the minimum on-screen size from far out', () => {
    // 50 km out the lens sees 100 m a pixel, so 14 px is 1400 m.
    const at = { ...lens, distance: 50_000, minPixels: 14 }
    expect(glyphLength({ length: 200, vesselClass: 'cargo' }, at)).toBeCloseTo(1400)
  })

  it('uses its Vessel Class’s default length when the transponder sends none', () => {
    const at = { ...lens, distance: 500, minPixels: 0 }
    expect(glyphLength({ length: null, vesselClass: 'tanker' }, at)).toBe(DEFAULT_LENGTH.tanker)
    expect(DEFAULT_LENGTH.tanker).toBeGreaterThan(DEFAULT_LENGTH.other)
  })
})
