import { SCENE_ORIGIN } from '@strait-watch/ais'
import { Box3, Matrix4, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { INSTANCE_OPACITY } from './instance-opacity.ts'
import { drawnVessel } from './testing/vessel.ts'
import { testView } from './testing/view.ts'
import {
  CLOSE_UP_MIN_PIXELS,
  PICKED_MIN_PIXELS,
  createVesselMeshes,
  type VesselMeshData,
} from './vessel-meshes.ts'

describe('Vessel meshes', () => {
  it('draws each Vessel into its Vessel Class’s mesh, MMSI by instance', () => {
    const meshes = createVesselMeshes()
    meshes.draw(
      [
        drawnVessel(219000001, { vesselClass: 'cargo' }),
        drawnVessel(219000002, { vesselClass: 'tanker' }),
        drawnVessel(219000003, { vesselClass: 'cargo' }),
        drawnVessel(219000004, { vesselClass: 'passenger' }),
      ],
      testView(),
    )
    const drawn = meshes.meshes.map((mesh) => {
      const { vesselClass, mmsis } = mesh.userData as VesselMeshData
      return { vesselClass, count: mesh.count, mmsis: [...mmsis] }
    })
    expect(drawn).toEqual([
      { vesselClass: 'cargo', count: 2, mmsis: [219000001, 219000003] },
      { vesselClass: 'tanker', count: 1, mmsis: [219000002] },
      { vesselClass: 'passenger', count: 1, mmsis: [219000004] },
      { vesselClass: 'other', count: 0, mmsis: [] },
    ])
    meshes.dispose()
  })

  it('places a glyph on the sea at its position, bow along its heading, at its length', () => {
    const meshes = createVesselMeshes()
    // 2 km east and 1 km north of the scene origin, heading east, 120 m long.
    const ferry = drawnVessel(219000004, {
      vesselClass: 'passenger',
      x: SCENE_ORIGIN.x + 2_000,
      y: SCENE_ORIGIN.y + 1_000,
      heading: 90,
      length: 120,
    })
    meshes.draw([ferry], testView())
    const matrix = new Matrix4()
    meshes.meshes[2]!.getMatrixAt(0, matrix)
    const bow = new Vector3(0, 0, -0.5).applyMatrix4(matrix)
    const stern = new Vector3(0, 0, 0.5).applyMatrix4(matrix)
    expect(stern.toArray().map(Math.round)).toEqual([2_000 - 60, 0, -1_000])
    expect(bow.toArray().map(Math.round)).toEqual([2_000 + 60, 0, -1_000])
    meshes.dispose()
  })

  it('enlarges a far-off glyph along and across the sea, never upward', () => {
    const meshes = createVesselMeshes()
    // 50 km up, the 28° lens 800 px tall sees 2 × 50 km × tan 14° / 800 ≈ 31.17 m a pixel.
    const metresPerPixel = 31.166
    meshes.draw(
      [drawnVessel(1, { vesselClass: 'cargo', heading: 0, length: 100 })],
      testView(50_000, 14),
    )
    const mesh = meshes.meshes[0]!
    const matrix = new Matrix4()
    mesh.getMatrixAt(0, matrix)
    mesh.geometry.computeBoundingBox()
    const modelled = mesh.geometry.boundingBox!.getSize(new Vector3())
    const drawn = new Box3()
      .setFromCenterAndSize(new Vector3(), modelled)
      .applyMatrix4(matrix)
      .getSize(new Vector3())
    // Bow to stern 14 px, beam at least 4 px, but only as tall as a real 100 m cargo Vessel.
    expect(drawn.z / metresPerPixel).toBeCloseTo(14, 1)
    expect(drawn.x / metresPerPixel).toBeGreaterThanOrEqual(3.99)
    expect(drawn.y).toBeCloseTo(modelled.y * 100, 3)
    meshes.dispose()
  })
})

describe('Vessel meshes, the picked Vessel', () => {
  it('draws the picked Vessel at least 10 px long while the others stay at true length', () => {
    const meshes = createVesselMeshes()
    // 50 km up, 31.17 m a pixel: a 106 m ferry is about 3.4 px at true length.
    const metresPerPixel = 31.166
    meshes.draw(
      [
        drawnVessel(219622000, { vesselClass: 'passenger', heading: 0, length: 106 }),
        drawnVessel(219000002, { vesselClass: 'passenger', heading: 0, length: 106 }),
      ],
      { ...testView(50_000, 0), picked: 219622000 },
    )
    const mesh = meshes.meshes[2]!
    const matrix = new Matrix4()
    const length = (index: number) => {
      mesh.getMatrixAt(index, matrix)
      return new Vector3().setFromMatrixScale(matrix).z
    }
    expect(length(0) / metresPerPixel).toBeCloseTo(PICKED_MIN_PIXELS, 1)
    expect(PICKED_MIN_PIXELS).toBeGreaterThanOrEqual(10)
    expect(length(1)).toBeCloseTo(106, 3)
    meshes.dispose()
  })
})

describe('Vessel meshes, in a Close-up', () => {
  it('enlarges a Vessel small on screen to about 20 px, never under the picked minimum', () => {
    const meshes = createVesselMeshes()
    // 5 km up, 3.12 m a pixel: a 30 m tug is under 10 px at true length.
    const metresPerPixel = 3.1166
    meshes.draw(
      [drawnVessel(219000001, { vesselClass: 'other', heading: 0, length: 30 })],
      testView(5_000, CLOSE_UP_MIN_PIXELS),
    )
    const matrix = new Matrix4()
    meshes.meshes[3]!.getMatrixAt(0, matrix)
    const length = new Vector3().setFromMatrixScale(matrix).z
    expect(length / metresPerPixel).toBeCloseTo(CLOSE_UP_MIN_PIXELS, 1)
    expect(CLOSE_UP_MIN_PIXELS).toBeGreaterThanOrEqual(18)
    expect(CLOSE_UP_MIN_PIXELS).toBeGreaterThanOrEqual(PICKED_MIN_PIXELS)
    meshes.dispose()
  })
})

describe('Vessel meshes, opacity', () => {
  it('draws each glyph at its Vessel’s drawn opacity', () => {
    const meshes = createVesselMeshes()
    meshes.draw(
      [
        { ...drawnVessel(219000001, { vesselClass: 'cargo' }), opacity: 0.35 },
        drawnVessel(219000002, { vesselClass: 'cargo' }),
      ],
      testView(),
    )
    const opacity = meshes.meshes[0]!.geometry.getAttribute(INSTANCE_OPACITY)
    expect(opacity.getX(0)).toBeCloseTo(0.35)
    expect(opacity.getX(1)).toBe(1)
    meshes.dispose()
  })
})
