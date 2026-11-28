import { SCENE_ORIGIN } from '@strait-watch/ais'
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { drawnVessel } from '../vessels/testing/vessel.ts'
import { createVesselMeshes } from '../vessels/vessel-meshes.ts'
import { drawnAt, vesselAt, vesselNear } from './vessel-at.ts'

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
        drawnVessel(219_000_001, { vesselClass: 'cargo', length: 200 }),
        // 600 m east: about a third of the way to the screen's right edge from 2 km up.
        drawnVessel(219_000_002, { vesselClass: 'tanker', length: 200, x: SCENE_ORIGIN.x + 600 }),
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
    meshes.draw([drawnVessel(219_000_003, { length: 200 })], view)
    expect(vesselAt(meshes.meshes, rayAt(lens, 0, 0))).toBe(219_000_003)
    meshes.draw([drawnVessel(219_000_003, { length: 200, x: SCENE_ORIGIN.x + 600 })], view)
    const east = new Vector3(600, 0, 0).project(lens)
    expect(vesselAt(meshes.meshes, rayAt(lens, east.x, east.y))).toBe(219_000_003)
    expect(vesselAt(meshes.meshes, rayAt(lens, 0, 0))).toBeNull()
    meshes.dispose()
  })

  it('skips a Vessel it isn’t to accept, such as one fading out after removal', () => {
    const meshes = createVesselMeshes()
    meshes.draw([drawnVessel(219_000_007, { length: 200 })], view)
    expect(vesselAt(meshes.meshes, rayAt(lens, 0, 0), (mmsi) => mmsi !== 219_000_007)).toBeNull()
    meshes.dispose()
  })

  it('says where a Vessel is drawn, how long and in which class, for the ring and the follow', () => {
    const meshes = createVesselMeshes()
    meshes.draw(
      [
        drawnVessel(219_000_004, { vesselClass: 'cargo', length: 150 }),
        drawnVessel(219_000_005, {
          vesselClass: 'passenger',
          length: 90,
          x: SCENE_ORIGIN.x + 600,
          y: SCENE_ORIGIN.y + 250,
        }),
      ],
      view,
    )
    const at = new Vector3()
    const drawn = drawnAt(meshes.meshes, 219_000_005, at)
    expect(drawn?.length).toBeCloseTo(90)
    expect(drawn?.vesselClass).toBe('passenger')
    expect(at.toArray().map((n) => Math.round(n))).toEqual([600, 0, -250])
    expect(drawnAt(meshes.meshes, 219_000_006, at)).toBeNull()
    meshes.dispose()
  })
})

describe('the Vessel near a tap', () => {
  const lens = camera()
  /** A square canvas 800 CSS px a side, so 1 px is 1/400 of normalised device coordinates. */
  const canvas = { width: 800, height: 800 }
  const px = 2 / canvas.width
  // True length: from 2 km up a metre is about 0.8 px, so a 4 m boat is about 3 px long, and one
  // 100 m east is drawn about 80 px away.
  const view = { camera: lens, viewportHeight: canvas.height, minPixels: 0 }

  function boats() {
    const meshes = createVesselMeshes()
    meshes.draw(
      [
        drawnVessel(219_000_011, { length: 4 }),
        drawnVessel(219_000_012, { length: 4, x: SCENE_ORIGIN.x + 100 }),
      ],
      view,
    )
    return meshes
  }

  it('is the Vessel drawn nearest the tap, within the radius, though the tap misses its glyph', () => {
    const meshes = boats()
    // 20 px north of the first boat, whose glyph is about 3 px long.
    const tap = { x: 0, y: 20 * px }
    expect(vesselAt(meshes.meshes, rayAt(lens, tap.x, tap.y))).toBeNull()
    expect(vesselNear(meshes.meshes, lens, tap, canvas, 24)).toBe(219_000_011)
    // Nearer the second boat, 80 px east: 70 px east is 10 px from it and 70 from the first.
    expect(vesselNear(meshes.meshes, lens, { x: 70 * px, y: 0 }, canvas, 40)).toBe(219_000_012)
    meshes.dispose()
  })

  it('is none when every Vessel is drawn further than the radius from the tap', () => {
    const meshes = boats()
    expect(vesselNear(meshes.meshes, lens, { x: 0, y: 30 * px }, canvas, 24)).toBeNull()
    meshes.dispose()
  })

  it('skips a Vessel it isn’t to accept', () => {
    const meshes = boats()
    expect(
      vesselNear(
        meshes.meshes,
        lens,
        { x: 0, y: 10 * px },
        canvas,
        24,
        (mmsi) => mmsi !== 219_000_011,
      ),
    ).toBeNull()
    meshes.dispose()
  })

  it('skips a Vessel behind the camera', () => {
    const meshes = createVesselMeshes()
    const level = new PerspectiveCamera(28, 1, 1, 1e7)
    level.position.set(0, 10, 0)
    level.lookAt(new Vector3(0, 10, -1_000))
    level.updateMatrixWorld()
    // Straight behind a camera looking north, which projects near the screen's centre too.
    meshes.draw([drawnVessel(219_000_013, { length: 4, y: SCENE_ORIGIN.y - 1_000 })], {
      ...view,
      camera: level,
    })
    expect(vesselNear(meshes.meshes, level, { x: 0, y: 0 }, canvas, 400)).toBeNull()
    meshes.dispose()
  })
})
