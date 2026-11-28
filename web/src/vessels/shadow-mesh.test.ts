import { SCENE_ORIGIN } from '@strait-watch/ais'
import { Matrix4, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { INSTANCE_OPACITY } from './instance-opacity.ts'
import { PICKED_MIN_PIXELS } from './glyph-placement.ts'
import { createShadowMesh } from './shadow-mesh.ts'
import { drawnVessel } from './testing/vessel.ts'
import { testView } from './testing/view.ts'

describe('Shadow mesh', () => {
  it('lays each Vessel’s shadow on the water south-east of its glyph, along its hull', () => {
    const shadows = createShadowMesh()
    // 2 km east of the scene origin, heading east, 100 m long.
    const ferry = drawnVessel(1, {
      vesselClass: 'passenger',
      x: SCENE_ORIGIN.x + 2_000,
      heading: 90,
      length: 100,
    })
    shadows.draw([ferry], testView())
    expect(shadows.mesh.count).toBe(1)
    const matrix = new Matrix4()
    shadows.mesh.getMatrixAt(0, matrix)
    const centre = new Vector3(0, 0, 0).applyMatrix4(matrix)
    // Off the glyph to the south-east (+x, +z); how far is shadow.test.ts's to say.
    expect(centre.x).toBeGreaterThan(2_000)
    expect(centre.z).toBeGreaterThan(0)
    expect(centre.x - 2_000).toBeCloseTo(centre.z)
    expect(centre.y).toBeGreaterThanOrEqual(0)
    expect(centre.y).toBeLessThan(1)
    // The shadow's long axis (model z) turns with the hull: heading east, it runs along x.
    const bowEnd = new Vector3(0, 0, -0.5).applyMatrix4(matrix).sub(centre)
    expect(bowEnd.x).toBeCloseTo(115 / 2)
    expect(bowEnd.z).toBeCloseTo(0)
    shadows.dispose()
  })

  it('fades with its Vessel, and is not drawn for a Vessel faded out', () => {
    const shadows = createShadowMesh()
    shadows.draw(
      [
        drawnVessel(1, { stale: true }, 0.35),
        drawnVessel(2, {}, 0),
        drawnVessel(3, { heading: null, cog: null }),
      ],
      testView(),
    )
    expect(shadows.mesh.count).toBe(2)
    const opacity = shadows.mesh.geometry.getAttribute(INSTANCE_OPACITY)
    expect(opacity.getX(0)).toBeCloseTo(0.35)
    expect(opacity.getX(1)).toBe(1)
    shadows.dispose()
  })

  it('follows the picked Vessel’s enlarged glyph, at least PICKED_MIN_PIXELS long', () => {
    const shadows = createShadowMesh()
    // 50 km up, 31.17 m a pixel: a 106 m ferry is about 3.4 px at true length.
    const metresPerPixel = 31.166
    shadows.draw(
      [
        drawnVessel(219622000, { vesselClass: 'passenger', heading: 0, length: 106 }),
        drawnVessel(219000002, { vesselClass: 'passenger', heading: 0, length: 106 }),
      ],
      { ...testView(50_000, 0), picked: 219622000 },
    )
    const matrix = new Matrix4()
    const length = (index: number) => {
      shadows.mesh.getMatrixAt(index, matrix)
      return new Vector3().setFromMatrixScale(matrix).z
    }
    // The shadow runs 1.15 times its glyph's length (shadow.ts).
    expect(length(0) / 1.15 / metresPerPixel).toBeCloseTo(PICKED_MIN_PIXELS, 1)
    expect(length(1) / 1.15).toBeCloseTo(106, 3)
    shadows.dispose()
  })
})
