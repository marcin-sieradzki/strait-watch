'use client'

import type { Mmsi } from '@strait-watch/ais'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type RefObject } from 'react'
import { DoubleSide, PerspectiveCamera, Vector3 } from 'three'
import type { Group, InstancedMesh, MeshBasicMaterial } from 'three'
import { drawnAt } from '../picking/vessel-at.ts'
import { FOV } from '../scene/frame.ts'
import { GLYPH_COLOUR } from './glyphs.ts'
import { ringRadius } from './picked-highlight.ts'

/** How high the ring floats over the sea, above the shadows and wakes. */
const RING_LIFT = 0.7
/** The ring, then a wider faint halo round it that gives it design B's glow, in ring radii. */
const RING_ARGS: [number, number, number] = [0.9, 1, 64]
const HALO_ARGS: [number, number, number] = [0.8, 1.15, 64]
const HALO_OPACITY = 0.25
/** Drawn over the land and sea but before the shadows, wakes and glyphs, which lie over it. */
const RING_ORDER = -2

/**
 * A ring on the water round the picked Vessel's glyph, in its Vessel Class's colour, where the
 * Vessel Layer drew it this frame (so it moves with the glyph). It lies flat, so the tilted camera
 * sees it as an ellipse round the hull, a little wider than the glyph but never under
 * `RING_MIN_PIXELS` across (picked-highlight.ts). Hidden with no pick or when the Vessel isn't
 * drawn. Mount it after the Vessel Layer, so its frame runs after the glyphs are written.
 */
export function PickedHighlight({
  meshesRef,
  picked,
}: {
  meshesRef: RefObject<readonly InstancedMesh[] | null>
  picked: Mmsi | null
}) {
  const ring = useRef<Group>(null)
  const ringInk = useRef<MeshBasicMaterial>(null)
  const haloInk = useRef<MeshBasicMaterial>(null)
  const at = useMemo(() => new Vector3(), [])

  useFrame(({ camera, size }) => {
    const mesh = ring.current
    if (!mesh) return
    const meshes = meshesRef.current
    const drawn = picked === null || !meshes ? null : drawnAt(meshes, picked, at)
    mesh.visible = drawn !== null
    if (drawn === null) return
    mesh.position.set(at.x, RING_LIFT, at.z)
    const fov = camera instanceof PerspectiveCamera ? camera.fov : FOV
    const distance = camera.position.distanceTo(mesh.position)
    mesh.scale.setScalar(ringRadius(drawn.length, { fov, viewportHeight: size.height, distance }))
    const colour = GLYPH_COLOUR[drawn.vesselClass]
    ringInk.current?.color.set(colour)
    haloInk.current?.color.set(colour)
  })

  return (
    <group ref={ring} visible={false}>
      <mesh rotation-x={-Math.PI / 2} frustumCulled={false} renderOrder={RING_ORDER}>
        <ringGeometry args={HALO_ARGS} />
        <meshBasicMaterial
          ref={haloInk}
          side={DoubleSide}
          depthTest={false}
          depthWrite={false}
          transparent
          opacity={HALO_OPACITY}
          fog={false}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} frustumCulled={false} renderOrder={RING_ORDER}>
        <ringGeometry args={RING_ARGS} />
        <meshBasicMaterial
          ref={ringInk}
          side={DoubleSide}
          depthTest={false}
          depthWrite={false}
          transparent
          fog={false}
        />
      </mesh>
    </group>
  )
}
