import { SCENE_ORIGIN, type Vessel } from '@strait-watch/ais'
import { Matrix4, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { INSTANCE_OPACITY } from './instance-opacity.ts'
import { createVesselMeshes, type VesselMeshData } from './vessel-meshes.ts'

function vessel(mmsi: number, fields: Partial<Vessel>): Vessel {
  return {
    mmsi,
    x: SCENE_ORIGIN.x,
    y: SCENE_ORIGIN.y,
    cog: null,
    sog: null,
    heading: null,
    navStatus: null,
    lastReportAt: 0,
    stale: false,
    vesselClass: 'other',
    name: null,
    callSign: null,
    imo: null,
    shipType: null,
    length: null,
    beam: null,
    destination: null,
    eta: null,
    draught: null,
    ...fields,
  }
}

const near = () => {
  const camera = new PerspectiveCamera(28, 1, 1, 1e7)
  camera.position.set(0, 1_000, 0)
  camera.updateMatrixWorld()
  return { camera, viewportHeight: 800, minPixels: 0 }
}

describe('Vessel meshes', () => {
  it('draws each Vessel into its Vessel Class’s mesh, MMSI by instance', () => {
    const meshes = createVesselMeshes()
    meshes.draw(
      [
        vessel(219000001, { vesselClass: 'cargo' }),
        vessel(219000002, { vesselClass: 'tanker' }),
        vessel(219000003, { vesselClass: 'cargo' }),
        vessel(219000004, { vesselClass: 'passenger' }),
      ],
      near(),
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
    const ferry = vessel(219000004, {
      vesselClass: 'passenger',
      x: SCENE_ORIGIN.x + 2_000,
      y: SCENE_ORIGIN.y + 1_000,
      heading: 90,
      length: 120,
    })
    meshes.draw([ferry], near())
    const matrix = new Matrix4()
    meshes.meshes[2]!.getMatrixAt(0, matrix)
    const bow = new Vector3(0, 0, -0.5).applyMatrix4(matrix)
    const stern = new Vector3(0, 0, 0.5).applyMatrix4(matrix)
    expect(stern.toArray().map(Math.round)).toEqual([2_000 - 60, 0, -1_000])
    expect(bow.toArray().map(Math.round)).toEqual([2_000 + 60, 0, -1_000])
    meshes.dispose()
  })
})

describe('Vessel meshes, opacity', () => {
  it('draws each glyph at its Vessel’s drawn opacity, solid when it has none', () => {
    const meshes = createVesselMeshes()
    meshes.draw(
      [
        { ...vessel(219000001, { vesselClass: 'cargo' }), opacity: 0.35 },
        vessel(219000002, { vesselClass: 'cargo' }),
      ],
      near(),
    )
    const opacity = meshes.meshes[0]!.geometry.getAttribute(INSTANCE_OPACITY)
    expect(opacity.getX(0)).toBeCloseTo(0.35)
    expect(opacity.getX(1)).toBe(1)
    meshes.dispose()
  })
})
