import {
  DynamicDrawUsage,
  InstancedBufferAttribute,
  type InstancedMesh,
  type Material,
} from 'three'

/** The per-instance attribute that carries each instance's opacity, 0 to 1. */
export const INSTANCE_OPACITY = 'instanceOpacity'

/**
 * Gives an instanced mesh an opacity per instance: adds the `instanceOpacity` attribute to its
 * geometry and patches its material's shader to multiply each fragment's alpha by it. Returns
 * the attribute for the caller to write, then flag `needsUpdate`.
 */
export function withInstanceOpacity(
  mesh: InstancedMesh,
  material: Material,
): InstancedBufferAttribute {
  const opacity = new InstancedBufferAttribute(
    new Float32Array(mesh.instanceMatrix.count).fill(1),
    1,
  )
  opacity.setUsage(DynamicDrawUsage)
  mesh.geometry.setAttribute(INSTANCE_OPACITY, opacity)
  material.transparent = true
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float ${INSTANCE_OPACITY};\nvarying float vInstanceOpacity;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvInstanceOpacity = ${INSTANCE_OPACITY};`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vInstanceOpacity;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a *= vInstanceOpacity;',
      )
  }
  return opacity
}
