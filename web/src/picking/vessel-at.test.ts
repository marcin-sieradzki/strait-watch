import { SCENE_ORIGIN } from '@strait-watch/ais'
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { testVessel } from '../vessels/testing/vessel.ts'
import { createVesselMeshes } from '../vessels/vessel-meshes.ts'
import { drawnAt, vesselAt } from './vessel-at.ts'

/** A camera 2 km straight above the scene origin, looking down. */
function camera() {
  const lens = new PerspectiveCamera(28, 1, 1, 1e7)
  lens.position.set(0, 2_000, 0)
  lens.up.set(0, 0, -1)
  lens.lookAt(new Vector3(0, 0, 0))
  lens.updateMatrixWorld()
  return lens
}

/** The ray through a point on screen, in normalised device coordinates. */
function rayAt(lens: PerspectiveCamera, x: number, y: number) {
  const raycaster = new Raycaster()
  raycaster.setFromCamera(new Vector2(x, y), lens)
  return raycaster
}

describe('the Vessel under the pointer', () => {
  const lens = camera()
  const view = { camera: lens, viewportHeight: 800, minPixels: 0 }

  it('is the Vessel whose glyph the ray hits, and none over open sea', () => {
    const meshes = createVesselMeshes()
    meshes.draw(
      [
        testVessel(219_000_001, { vesselClass: 'cargo', length: 200 }),
        // 600 m east: about a third of the way to the screen's right edge from 2 km up.
        testVessel(219_000_002, { vesselClass: 'tanker', length: 200, x: SCENE_ORIGIN.x + 600 }),
      ],
      view,
    )
    expect(vesselAt(meshes.meshes, rayAt(lens, 0, 0))).toBe(219_000_001)
    const east = new Vector3(600, 0, 0).project(lens)
    expect(vesselAt(meshes.meshes, rayAt(lens, east.x, east.y))).toBe(219_000_002)
    expect(vesselAt(meshes.meshes, rayAt(lens, -0.8, 0.8))).toBeNull()
    meshes.dispose()
  })

  it('finds a Vessel where it is drawn now, after it has moved', () => {
    const meshes = createVesselMeshes()
    meshes.draw([testVessel(219_000_003, { length: 200 })], view)
    expect(vesselAt(meshes.meshes, rayAt(lens, 0, 0))).toBe(219_000_003)
    meshes.draw([testVessel(219_000_003, { length: 200, x: SCENE_ORIGIN.x + 600 })], view)
    const east = new Vector3(600, 0, 0).project(lens)
    expect(vesselAt(meshes.meshes, rayAt(lens, east.x, east.y))).toBe(219_000_003)
    expect(vesselAt(meshes.meshes, rayAt(lens, 0, 0))).toBeNull()
    meshes.dispose()
  })

  it('skips a Vessel it isn’t to accept, such as one fading out after removal', () => {
    const meshes = createVesselMeshes()
    meshes.draw([testVessel(219_000_007, { length: 200 })], view)
    expect(vesselAt(meshes.meshes, rayAt(lens, 0, 0), (mmsi) => mmsi !== 219_000_007)).toBeNull()
    meshes.dispose()
  })

  it('says where a Vessel is drawn and how long, for the highlight and the camera to follow', () => {
    const meshes = createVesselMeshes()
    meshes.draw(
      [
        testVessel(219_000_004, { vesselClass: 'cargo', length: 150 }),
        testVessel(219_000_005, {
          vesselClass: 'passenger',
          length: 90,
          x: SCENE_ORIGIN.x + 600,
          y: SCENE_ORIGIN.y + 250,
        }),
      ],
      view,
    )
    const at = new Vector3()
    expect(drawnAt(meshes.meshes, 219_000_005, at)).toBeCloseTo(90)
    expect(at.toArray().map((n) => Math.round(n))).toEqual([600, 0, -250])
    expect(drawnAt(meshes.meshes, 219_000_006, at)).toBeNull()
    meshes.dispose()
  })
})
