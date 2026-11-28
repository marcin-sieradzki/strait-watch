import type { Mmsi, VesselClass } from '@strait-watch/ais'
import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Camera, InstancedMesh, Intersection, Object3D, Raycaster } from 'three'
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
const centre = new Vector3()

/**
 * The MMSI of the Vessel whose glyph is drawn nearest the pointer on screen, if within `radius` CSS
 * px of it, or null: the invisible hit radius around each glyph, which a finger's tap needs where
 * glyphs are a few px long (and a mouse in a Close-up, where Vessels are drawn at true length).
 * `pointer` is in normalised device coordinates, as for a raycast; `canvas` is the canvas's size in
 * CSS px. Distance is to the glyph's centre, read from the instance matrices, so it follows the
 * drawn pose. Vessels behind the camera, and any `accept` turns down, don't count.
 */
export function vesselNear(
  meshes: readonly InstancedMesh[],
  camera: Camera,
  pointer: { x: number; y: number },
  canvas: { width: number; height: number },
  radius: number,
  accept: (mmsi: Mmsi) => boolean = () => true,
): Mmsi | null {
  let best: { distance: number; mmsi: Mmsi } | null = null
  for (const mesh of meshes) {
    const { mmsis } = mesh.userData as VesselMeshData
    for (let i = 0; i < mesh.count; i++) {
      const mmsi = mmsis[i]
      if (mmsi === undefined) continue
      mesh.getMatrixAt(i, matrix)
      centre.setFromMatrixPosition(matrix).project(camera)
      // Outside the depth range: behind the camera, or past its far plane.
      if (centre.z < -1 || centre.z > 1) continue
      const distance = Math.hypot(
        ((centre.x - pointer.x) * canvas.width) / 2,
        ((centre.y - pointer.y) * canvas.height) / 2,
      )
      if (distance <= radius && (!best || distance < best.distance) && accept(mmsi))
        best = { distance, mmsi }
    }
  }
  return best?.mmsi ?? null
}

/**
 * Where the Vessel Layer last drew this Vessel's glyph (scene metres, written into `out`), its
 * drawn length in metres and its Vessel Class, or null when it isn't drawn. Read from the instance
 * matrices, so it follows the drawn pose, not the last report.
 */
export function drawnAt(
  meshes: readonly InstancedMesh[],
  mmsi: Mmsi,
  out: Vector3,
): { length: number; vesselClass: VesselClass } | null {
  for (const mesh of meshes) {
    const { mmsis, vesselClass } = mesh.userData as VesselMeshData
    const index = mmsis.indexOf(mmsi)
    if (index === -1 || index >= mesh.count) continue
    mesh.getMatrixAt(index, matrix)
    matrix.decompose(out, rotation, scale)
    // z runs bow to stern; x may be widened for an Overview glyph (glyphScale).
    return { length: scale.z, vesselClass }
  }
  return null
}
