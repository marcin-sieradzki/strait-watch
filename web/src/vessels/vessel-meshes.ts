import { toScene, type Mmsi, type Vessel, type VesselClass } from '@strait-watch/ais'
import {
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  Vector3,
  type Camera,
} from 'three'
import { glyphLength, glyphYaw } from './glyph-pose.ts'
import { GLYPH_COLOUR, glyphGeometry } from './glyphs.ts'
import { withInstanceOpacity } from './instance-opacity.ts'

export const VESSEL_CLASSES: readonly VesselClass[] = ['cargo', 'tanker', 'passenger', 'other']

/** The shortest a glyph may look in the Overview, CSS px bow to stern. */
export const OVERVIEW_MIN_PIXELS = 14

/** Instances each class's mesh holds; the whole Watch Area has under a thousand Vessels. */
const CAPACITY = 4_096

/** What each mesh's `userData` carries: the MMSI drawn at each instance index, for picking. */
export type VesselMeshData = { vesselClass: VesselClass; mmsis: Mmsi[] }

/** How a frame sees the Vessels. */
export type VesselView = {
  camera: Camera
  /** The canvas height, CSS px. */
  viewportHeight: number
  /** The shortest a glyph may look on screen, CSS px. */
  minPixels: number
}

/**
 * The four instanced meshes, one per Vessel Class, and the per-frame write of every Vessel into
 * them: each glyph on the sea at its position, turned by heading (or course), drawn at its length
 * but never shorter on screen than the view's `minPixels`.
 */
export type VesselMeshes = {
  meshes: readonly InstancedMesh[]
  /** Each Vessel at its `opacity` (drawn-vessels.ts), solid when it has none. */
  draw(vessels: readonly (Vessel & { opacity?: number })[], view: VesselView): void
  dispose(): void
}

export function createVesselMeshes(): VesselMeshes {
  const layers = VESSEL_CLASSES.map((vesselClass) => {
    const material = new MeshBasicMaterial({ color: GLYPH_COLOUR[vesselClass], vertexColors: true })
    const mesh = new InstancedMesh(glyphGeometry(vesselClass), material, CAPACITY)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    // Instances spread over the whole Watch Area; the glyph's own bounds would cull them.
    mesh.frustumCulled = false
    mesh.count = 0
    const data: VesselMeshData = { vesselClass, mmsis: [] }
    mesh.userData = data
    const opacity = withInstanceOpacity(mesh, material)
    return { mesh, data, material, opacity }
  })
  const byClass = new Map<VesselClass, (Vessel & { opacity?: number })[]>()
  let grouped: readonly Vessel[] | null = null

  const matrix = new Matrix4()
  const position = new Vector3()
  const rotation = new Quaternion()
  const scale = new Vector3()
  const up = new Vector3(0, 1, 0)

  return {
    meshes: layers.map(({ mesh }) => mesh),
    draw(vessels, { camera, viewportHeight, minPixels }) {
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
      const fov = camera instanceof PerspectiveCamera ? camera.fov : 28
      for (const { mesh, data, opacity } of layers) {
        const group = byClass.get(data.vesselClass) ?? []
        const count = Math.min(group.length, CAPACITY)
        data.mmsis.length = count
        for (let i = 0; i < count; i++) {
          const vessel = group[i]!
          const at = toScene(vessel.x, vessel.y)
          position.set(at.x, 0, -at.y)
          const length = glyphLength(vessel, {
            fov,
            viewportHeight,
            distance: camera.position.distanceTo(position),
            minPixels,
          })
          rotation.setFromAxisAngle(up, glyphYaw(vessel) ?? 0)
          scale.setScalar(length)
          mesh.setMatrixAt(i, matrix.compose(position, rotation, scale))
          data.mmsis[i] = vessel.mmsi
          opacity.setX(i, vessel.opacity ?? 1)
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
