import { toScene } from '@strait-watch/ais'
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  Vector3,
} from 'three'
import type { DrawnVessel } from './drawn-vessels.ts'
import { glyphLength, glyphYaw } from './glyph-pose.ts'
import { withInstanceOpacity } from './instance-opacity.ts'
import type { VesselView } from './vessel-meshes.ts'
import { wakeLength } from './wake.ts'

/** The foam colour of a wake, on the dark sea. */
export const WAKE_COLOUR = '#cfe6ee'

const CAPACITY = 4_096

/** A wake's half-width at the stern and at its far end, in glyph lengths. */
const STERN_HALF_WIDTH = 0.06
const FAR_HALF_WIDTH = 0.16

/**
 * The wake layer: one instanced flat strip per moving Vessel, trailing aft from the stern of its
 * glyph, widening and fading to nothing. Its length is `wakeLength` glyph lengths; still and
 * Stale Vessels trail none, and a wake fades with its Vessel.
 */
export type WakeMesh = {
  mesh: InstancedMesh
  draw(vessels: readonly DrawnVessel[], view: VesselView): void
  dispose(): void
}

export function createWakeMesh(): WakeMesh {
  const material = new MeshBasicMaterial({
    color: WAKE_COLOUR,
    vertexColors: true,
    side: DoubleSide,
    depthWrite: false,
  })
  const mesh = new InstancedMesh(wakeGeometry(), material, CAPACITY)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  const opacity = withInstanceOpacity(mesh, material)

  const matrix = new Matrix4()
  const aft = new Matrix4()
  const position = new Vector3()
  const rotation = new Quaternion()
  const scale = new Vector3()
  const up = new Vector3(0, 1, 0)
  const sternOffset = new Vector3()
  const unturned = new Quaternion()
  const unscaled = new Vector3(1, 1, 1)

  return {
    mesh,
    draw(vessels, { camera, viewportHeight, minPixels }) {
      const fov = camera instanceof PerspectiveCamera ? camera.fov : 28
      let count = 0
      for (const vessel of vessels) {
        if (count === CAPACITY) break
        const yaw = glyphYaw(vessel)
        const wake = wakeLength(vessel.sog)
        if (vessel.stale || yaw === null || wake === 0 || vessel.opacity === 0) continue
        const at = toScene(vessel.x, vessel.y)
        position.set(at.x, 0, -at.y)
        const length = glyphLength(vessel, {
          fov,
          viewportHeight,
          distance: camera.position.distanceTo(position),
          minPixels,
        })
        rotation.setFromAxisAngle(up, yaw)
        scale.set(length, 1, length * wake)
        // From the glyph's centre half a length aft (+z) to the stern, then the strip from there.
        aft.compose(sternOffset.set(0, 0, length / 2), unturned, scale)
        matrix.compose(position, rotation, unscaled).multiply(aft)
        mesh.setMatrixAt(count, matrix)
        opacity.setX(count, vessel.opacity)
        count++
      }
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      opacity.needsUpdate = true
    },
    dispose() {
      mesh.geometry.dispose()
      material.dispose()
      mesh.dispose()
    },
  }
}

/** A flat strip on the sea from z = 0 (the stern) to z = 1 (its far end), fading as it goes. */
function wakeGeometry(): BufferGeometry {
  const geometry = new BufferGeometry()
  const s = STERN_HALF_WIDTH
  const f = FAR_HALF_WIDTH
  // prettier-ignore
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([
    -s, 0, 0,   s, 0, 0,   f, 0, 1,
    -s, 0, 0,   f, 0, 1,  -f, 0, 1,
  ]), 3))
  // RGBA: foam at the stern, clear at the far end.
  // prettier-ignore
  geometry.setAttribute('color', new BufferAttribute(new Float32Array([
    1, 1, 1, 0.55,   1, 1, 1, 0.55,   1, 1, 1, 0,
    1, 1, 1, 0.55,   1, 1, 1, 0,      1, 1, 1, 0,
  ]), 4))
  geometry.computeBoundingSphere()
  return geometry
}
