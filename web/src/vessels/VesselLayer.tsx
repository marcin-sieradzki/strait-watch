'use client'

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import type { VesselStore } from '../feed/vessel-store.ts'
import { createDrawnVessels } from './drawn-vessels.ts'
import { OVERVIEW_MIN_PIXELS, createVesselMeshes } from './vessel-meshes.ts'
import { createWakeMesh } from './wake-mesh.ts'

/**
 * Every Vessel in the store as a glyph, one instanced mesh per Vessel Class (vessel-meshes.ts).
 * The meshes are written each frame from the store through refs and never through React state
 * (ADR 0003), so a Vessel that moves re-renders nothing. Each frame places them at their drawn
 * poses on server time (drawn-vessels.ts, motion.ts), with wakes (wake-mesh.ts).
 */
export function VesselLayer({
  store,
  minPixels = OVERVIEW_MIN_PIXELS,
}: {
  store: VesselStore
  /** The shortest a glyph may look on screen, CSS px. */
  minPixels?: number
}) {
  const meshes = useMemo(() => createVesselMeshes(), [])
  useEffect(() => () => meshes.dispose(), [meshes])
  const wakes = useMemo(() => createWakeMesh(), [])
  useEffect(() => () => wakes.dispose(), [wakes])
  // It re-reads the store only when an event has changed it.
  const drawn = useMemo(() => createDrawnVessels(), [])

  useFrame(({ camera, size }) => {
    // Date.now() is the clock the Feed Client stamps events with, so serverNow lines up.
    const vessels = drawn.frame(store, Date.now())
    const view = { camera, viewportHeight: size.height, minPixels }
    meshes.draw(vessels, view)
    wakes.draw(vessels, view)
  })

  return (
    <>
      {meshes.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <primitive object={wakes.mesh} />
    </>
  )
}
