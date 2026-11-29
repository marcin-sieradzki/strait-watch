import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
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
import { withInstanceOpacity } from './instance-opacity.ts'
import { wakeLength } from './wake.ts'

/** The foam colour of a wake on the dark sea, until the scene sets its theme's. */
export const WAKE_COLOUR = '#cfe6ee'

/** Metres the strip floats over the sea plane, with the polygon offset, against z-fighting. */
const WAKE_LIFT = 0.5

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
  /** The foam's colour, for the theme's sea. */
  setColour(colour: string): void
  dispose(): void
}

export function createWakeMesh(): WakeMesh {
  const material = new MeshBasicMaterial({
    color: WAKE_COLOUR,
    vertexColors: true,
    side: DoubleSide,
    depthWrite: false,
    // The strip lies on the sea plane (y = 0): pull it toward the camera so it never z-fights.
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const mesh = new InstancedMesh(wakeGeometry(), material, VESSEL_CAPACITY)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  const opacity = withInstanceOpacity(mesh, material)

  const matrix = new Matrix4()
  const aft = new Matrix4()
  const position = new Vector3()
  const rotation = new Quaternion()
  const glyph = new Vector3()
  const scale = new Vector3()
  const up = new Vector3(0, 1, 0)
  const sternOffset = new Vector3()
  const unturned = new Quaternion()
  const unscaled = new Vector3(1, 1, 1)

  return {
    mesh,
    draw(vessels, view) {
      let count = 0
      for (const vessel of vessels) {
        if (count === VESSEL_CAPACITY) break
        const yaw = glyphYaw(vessel)
        const wake = wakeLength(vessel.sog)
        if (vessel.stale || yaw === null || wake === 0 || vessel.opacity === 0) continue
        placeGlyph(vessel, view, position, glyph)
        rotation.setFromAxisAngle(up, yaw)
        // As wide as the glyph, `wake` glyph lengths long.
        scale.set(glyph.x, 1, glyph.z * wake)
        // From the glyph's centre half a length aft (+z) to the stern, then the strip from there.
        aft.compose(sternOffset.set(0, WAKE_LIFT, glyph.z / 2), unturned, scale)
        matrix.compose(position, rotation, unscaled).multiply(aft)
        mesh.setMatrixAt(count, matrix)
        opacity.setX(count, vessel.opacity)
        count++
      }
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      opacity.needsUpdate = true
    },
    setColour(colour) {
      material.color.set(colour)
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
