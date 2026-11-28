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
import { GLYPH_BEAM } from './glyphs.ts'
import { withInstanceOpacity } from './instance-opacity.ts'
import { shadowPose } from './shadow.ts'

/** Metres the shadow floats over the sea plane, under the wakes, with the polygon offset. */
const SHADOW_LIFT = 0.3
/** How dark the shadow is at its centre, before it fades to nothing at its rim. */
const SHADOW_ALPHA = 0.5
/** Segments round the shadow's rim. */
const SHADOW_SEGMENTS = 20
/** Drawn before the wakes and glyphs, so they lie over it. */
const SHADOW_ORDER = -1

/**
 * The shadow layer: one instanced soft oval per Vessel on the water, placed by `shadowPose`
 * (shadow.ts) from where its glyph is drawn and turned with the hull. A shadow fades with its
 * Vessel, Stale ones included.
 */
export type ShadowMesh = {
  mesh: InstancedMesh
  draw(vessels: readonly DrawnVessel[], view: VesselView): void
  dispose(): void
}

export function createShadowMesh(): ShadowMesh {
  const material = new MeshBasicMaterial({
    color: '#000000',
    vertexColors: true,
    side: DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const mesh = new InstancedMesh(shadowGeometry(), material, VESSEL_CAPACITY)
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.renderOrder = SHADOW_ORDER
  mesh.count = 0
  const opacity = withInstanceOpacity(mesh, material)

  const matrix = new Matrix4()
  const position = new Vector3()
  const glyph = new Vector3()
  const rotation = new Quaternion()
  const scale = new Vector3()
  const up = new Vector3(0, 1, 0)

  return {
    mesh,
    draw(vessels, view) {
      let count = 0
      for (const vessel of vessels) {
        if (count === VESSEL_CAPACITY) break
        if (vessel.opacity === 0) continue
        placeGlyph(vessel, view, position, glyph)
        const shadow = shadowPose({
          x: position.x,
          z: position.z,
          length: glyph.z,
          width: glyph.x * GLYPH_BEAM,
        })
        position.set(shadow.x, SHADOW_LIFT, shadow.z)
        rotation.setFromAxisAngle(up, glyphYaw(vessel) ?? 0)
        scale.set(shadow.width, 1, shadow.length)
        mesh.setMatrixAt(count, matrix.compose(position, rotation, scale))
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

/** A flat oval on the sea, one metre across each way, dark at its centre and clear at its rim. */
function shadowGeometry(): BufferGeometry {
  const positions: number[] = []
  const colours: number[] = []
  const rim = (i: number) => {
    const angle = (i / SHADOW_SEGMENTS) * Math.PI * 2
    return [0.5 * Math.cos(angle), 0, 0.5 * Math.sin(angle)]
  }
  for (let i = 0; i < SHADOW_SEGMENTS; i++) {
    positions.push(0, 0, 0, ...rim(i + 1), ...rim(i))
    colours.push(1, 1, 1, SHADOW_ALPHA, 1, 1, 1, 0, 1, 1, 1, 0)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colours), 4))
  geometry.computeBoundingSphere()
  return geometry
}
