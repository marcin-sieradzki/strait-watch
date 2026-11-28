'use client'

import type { Mmsi } from '@strait-watch/ais'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type RefObject } from 'react'
import { DoubleSide, Vector3, type InstancedMesh, type Mesh } from 'three'
import { drawnAt } from '../picking/vessel-at.ts'

/** The ring's ink: darker than every glyph, so it reads on the paper and the sea alike. */
const RING_COLOUR = '#1d2a33'
/** The ring's radius as a share of the glyph's drawn length, and how high it floats over the sea. */
const RING_SCALE = 0.75
const RING_LIFT = 0.5
const RING_ARGS: [number, number, number] = [0.85, 1, 48]

/**
 * A flat ring on the sea around the picked Vessel's glyph, where the Vessel Layer drew it this
 * frame (so it moves with the glyph) and sized to its drawn length. Hidden with no pick or when
 * the Vessel isn't drawn. Mount it after the Vessel Layer, so its frame runs after the glyphs are
 * written.
 */
export function PickedHighlight({
  meshesRef,
  picked,
}: {
  meshesRef: RefObject<readonly InstancedMesh[] | null>
  picked: Mmsi | null
}) {
  const ring = useRef<Mesh>(null)
  const at = useMemo(() => new Vector3(), [])

  useFrame(() => {
    const mesh = ring.current
    if (!mesh) return
    const meshes = meshesRef.current
    const length = picked === null || !meshes ? null : drawnAt(meshes, picked, at)
    mesh.visible = length !== null
    if (length === null) return
    mesh.position.set(at.x, RING_LIFT, at.z)
    mesh.scale.setScalar(length * RING_SCALE)
  })

  return (
    <mesh
      ref={ring}
      visible={false}
      frustumCulled={false}
      renderOrder={1}
      rotation-x={-Math.PI / 2}
    >
      <ringGeometry args={RING_ARGS} />
      <meshBasicMaterial color={RING_COLOUR} side={DoubleSide} depthWrite={false} />
    </mesh>
  )
}
