import { SCENE_ORIGIN } from '@strait-watch/ais'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { INSTANCE_OPACITY } from './instance-opacity.ts'
import { wakeLength } from './wake.ts'
import { createWakeMesh } from './wake-mesh.ts'
import { testVessel } from './testing/vessel.ts'

const near = () => {
  const camera = new PerspectiveCamera(28, 1, 1, 1e7)
  camera.position.set(0, 1_000, 0)
  camera.updateMatrixWorld()
  return { camera, viewportHeight: 800, minPixels: 0 }
}

describe('Wake mesh', () => {
  it('trails a moving Vessel’s wake aft from its stern, as long as its speed says', () => {
    const wakes = createWakeMesh()
    // 2 km east of the scene origin, heading east at 20 knots, 100 m long.
    const ferry = {
      ...testVessel(1, { x: SCENE_ORIGIN.x + 2_000, heading: 90, sog: 20, length: 100 }),
      opacity: 1,
    }
    wakes.draw([ferry], near())
    expect(wakes.mesh.count).toBe(1)
    const matrix = new Matrix4()
    wakes.mesh.getMatrixAt(0, matrix)
    // The wake geometry runs from z = 0 (the stern) to z = 1 (its far end), in the glyph's frame.
    const start = new Vector3(0, 0, 0).applyMatrix4(matrix)
    const end = new Vector3(0, 0, 1).applyMatrix4(matrix)
    expect(Math.round(start.x)).toBe(2_000 - 50)
    expect(Math.round(end.x)).toBe(Math.round(2_000 - 50 - 100 * wakeLength(20)))
    expect(Math.round(end.z)).toBe(0)
    wakes.dispose()
  })

  it('draws no wake for a Vessel that is still or Stale, and fades with its Vessel', () => {
    const wakes = createWakeMesh()
    wakes.draw(
      [
        { ...testVessel(1, { sog: 0.3, heading: 90 }), opacity: 1 },
        { ...testVessel(2, { sog: 12, heading: 90, stale: true }), opacity: 0.35 },
        { ...testVessel(3, { sog: 12, heading: 90 }), opacity: 0.5 },
      ],
      near(),
    )
    expect(wakes.mesh.count).toBe(1)
    expect(wakes.mesh.geometry.getAttribute(INSTANCE_OPACITY).getX(0)).toBeCloseTo(0.5)
    wakes.dispose()
  })
})
