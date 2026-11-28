import type { Mmsi, VesselClass } from '@strait-watch/ais'
import {
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three'
import type { DrawnVessel } from './drawn-vessels.ts'
import { VESSEL_CAPACITY, placeGlyph, type VesselView } from './glyph-placement.ts'
import { glyphYaw } from './glyph-pose.ts'
import { glyphGeometry } from './glyphs.ts'
import { withInstanceOpacity } from './instance-opacity.ts'

export const VESSEL_CLASSES: readonly VesselClass[] = ['cargo', 'tanker', 'passenger', 'other']

/** The shortest a glyph may look in the Overview, CSS px bow to stern. */
export const OVERVIEW_MIN_PIXELS = 14

/**
 * The shortest a glyph may look in a Close-up, CSS px bow to stern: most Vessels there are longer
 * on screen already, and the smallest are enlarged to stay visible (spec #24 allows it).
 */
export const CLOSE_UP_MIN_PIXELS = 20

export { PICKED_MIN_PIXELS } from './glyph-placement.ts'

/** What each mesh's `userData` carries: the MMSI drawn at each instance index, for picking. */
export type VesselMeshData = { vesselClass: VesselClass; mmsis: Mmsi[] }

/**
 * The four instanced meshes, one per Vessel Class, and the per-frame write of every Vessel into
 * them: each glyph on the sea at its position, turned by heading (or course), drawn at its length
 * but never shorter on screen than the view's `minPixels` (nor too narrow, nor taller than true:
 * see `glyphScale`).
 */
export type VesselMeshes = {
  meshes: readonly InstancedMesh[]
  /** Each Vessel at its drawn `opacity` (drawn-vessels.ts). */
  draw(vessels: readonly DrawnVessel[], view: VesselView): void
  dispose(): void
}

export function createVesselMeshes(): VesselMeshes {
  const layers = VESSEL_CLASSES.map((vesselClass) => {
    // Transparent only for the per-instance fades (instance-opacity.ts); solid glyphs still write
    // depth, so they hide one another and the wakes behind them in any draw order.
    // White: the glyph's vertex colours carry its class colour, shaded (glyphs.ts).
    const material = new MeshBasicMaterial({
      vertexColors: true,
      depthWrite: true,
    })
    const mesh = new InstancedMesh(glyphGeometry(vesselClass), material, VESSEL_CAPACITY)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    // Instances spread over the whole Watch Area; the glyph's own bounds would cull them.
    mesh.frustumCulled = false
    mesh.count = 0
    const data: VesselMeshData = { vesselClass, mmsis: [] }
    mesh.userData = data
    const opacity = withInstanceOpacity(mesh, material)
    return { mesh, data, material, opacity }
  })
  const byClass = new Map<VesselClass, DrawnVessel[]>()
  let grouped: readonly DrawnVessel[] | null = null

  const matrix = new Matrix4()
  const position = new Vector3()
  const rotation = new Quaternion()
  const scale = new Vector3()
  const up = new Vector3(0, 1, 0)

  return {
    meshes: layers.map(({ mesh }) => mesh),
    draw(vessels, view) {
      // Regroup by class only when handed a new list, not every frame.
      if (vessels !== grouped) {
        grouped = vessels
        byClass.clear()
        for (const vessel of vessels) {
          const group = byClass.get(vessel.vesselClass)
          if (group) group.push(vessel)
          else byClass.set(vessel.vesselClass, [vessel])
        }
      }
      for (const { mesh, data, opacity } of layers) {
        const group = byClass.get(data.vesselClass) ?? []
        const count = Math.min(group.length, VESSEL_CAPACITY)
        data.mmsis.length = count
        for (let i = 0; i < count; i++) {
          const vessel = group[i]!
          placeGlyph(vessel, view, position, scale)
          rotation.setFromAxisAngle(up, glyphYaw(vessel) ?? 0)
          mesh.setMatrixAt(i, matrix.compose(position, rotation, scale))
          data.mmsis[i] = vessel.mmsi
          opacity.setX(i, vessel.opacity)
        }
        mesh.count = count
        mesh.instanceMatrix.needsUpdate = true
        opacity.needsUpdate = true
      }
    },
    dispose() {
      for (const { mesh, material } of layers) {
        mesh.geometry.dispose()
        material.dispose()
        mesh.dispose()
      }
    },
  }
}
