import type { Mmsi } from '@strait-watch/ais'
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { InstancedMesh, Intersection, Object3D, Raycaster } from 'three'
import type { VesselMeshData } from '../vessels/vessel-meshes.ts'

const hits: Intersection<Object3D>[] = []

/**
 * The MMSI of the nearest Vessel glyph the ray hits, across the Vessel Layer's instanced meshes,
 * or null over open sea, skipping any MMSI `accept` turns down (the stage accepts only Vessels the
 * store still holds: removed ones stay drawn while they fade out). Instance index to MMSI comes
 * from each mesh's `userData.mmsis`. The
 * glyphs move every frame, so each mesh's bounds (which three keeps once worked out) are dropped
 * and worked out again before the ray is cast.
 */
export function vesselAt(
  meshes: readonly InstancedMesh[],
  raycaster: Raycaster,
  accept: (mmsi: Mmsi) => boolean = () => true,
): Mmsi | null {
  hits.length = 0
  for (const mesh of meshes) {
    if (mesh.count === 0) continue
    mesh.boundingSphere = null
    mesh.boundingBox = null
    mesh.raycast(raycaster, hits)
  }
  let best: { distance: number; mmsi: Mmsi } | null = null
  for (const hit of hits) {
    const { mmsis } = hit.object.userData as VesselMeshData
    const mmsi = hit.instanceId === undefined ? undefined : mmsis[hit.instanceId]
    if (mmsi !== undefined && accept(mmsi) && (!best || hit.distance < best.distance))
      best = { distance: hit.distance, mmsi }
  }
  hits.length = 0
  return best?.mmsi ?? null
}

const matrix = new Matrix4()
const rotation = new Quaternion()
const scale = new Vector3()

/**
 * Where the Vessel Layer last drew this Vessel's glyph (scene metres, written into `out`) and its
 * drawn length in metres, or null when it isn't drawn. Read from the instance matrices, so it
 * follows the drawn pose, not the last report.
 */
export function drawnAt(meshes: readonly InstancedMesh[], mmsi: Mmsi, out: Vector3): number | null {
  for (const mesh of meshes) {
    const index = (mesh.userData as VesselMeshData).mmsis.indexOf(mmsi)
    if (index === -1 || index >= mesh.count) continue
    mesh.getMatrixAt(index, matrix)
    matrix.decompose(out, rotation, scale)
    return scale.x
  }
  return null
}
