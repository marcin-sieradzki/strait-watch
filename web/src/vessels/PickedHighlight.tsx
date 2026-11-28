'use client'

import type { Mmsi } from '@strait-watch/ais'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type RefObject } from 'react'
import { DoubleSide, PerspectiveCamera, Vector3, type InstancedMesh, type Mesh } from 'three'
import { drawnAt } from '../picking/vessel-at.ts'
import { FOV } from '../scene/frame.ts'
import { ringRadius } from './picked-highlight.ts'

/** The ring's ink: darker than every glyph, so it reads on the paper and the sea alike. */
const RING_COLOUR = '#1d2a33'
/** How high the ring's centre floats over the sea. */
const RING_LIFT = 0.5
const RING_ARGS: [number, number, number] = [0.82, 1, 48]
/** Drawn after the glyphs, wakes and terrain. */
const RING_ORDER = 10

/**
 * A ring around the picked Vessel's glyph, where the Vessel Layer drew it this frame (so it moves
 * with the glyph). It faces the camera, so it is a true circle on screen at any tilt, a little
 * wider than the glyph but never under `RING_MIN_PIXELS` across (picked-highlight.ts), and draws
 * over the sea and the terrain. Hidden with no pick or when the Vessel isn't drawn. Mount it after
 * the Vessel Layer, so its frame runs after the glyphs are written.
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

  useFrame(({ camera, size }) => {
    const mesh = ring.current
    if (!mesh) return
    const meshes = meshesRef.current
    const length = picked === null || !meshes ? null : drawnAt(meshes, picked, at)
    mesh.visible = length !== null
    if (length === null) return
    mesh.position.set(at.x, RING_LIFT, at.z)
    mesh.quaternion.copy(camera.quaternion)
    const fov = camera instanceof PerspectiveCamera ? camera.fov : FOV
    const distance = camera.position.distanceTo(mesh.position)
    mesh.scale.setScalar(ringRadius(length, { fov, viewportHeight: size.height, distance }))
  })

  return (
    <mesh ref={ring} visible={false} frustumCulled={false} renderOrder={RING_ORDER}>
      <ringGeometry args={RING_ARGS} />
      <meshBasicMaterial
        color={RING_COLOUR}
        side={DoubleSide}
        depthTest={false}
        depthWrite={false}
        transparent
        fog={false}
      />
    </mesh>
  )
}
