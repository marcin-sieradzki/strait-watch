'use client'

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, type RefObject } from 'react'
import type { Mmsi } from '@strait-watch/ais'
import type { InstancedMesh } from 'three'
import type { VesselStore } from '../feed/vessel-store.ts'
import { createDrawnVessels } from './drawn-vessels.ts'
import { OVERVIEW_MIN_PIXELS, createVesselMeshes } from './vessel-meshes.ts'
import { createShadowMesh } from './shadow-mesh.ts'
import { createWakeMesh } from './wake-mesh.ts'

/**
 * Every Vessel in the store as a glyph, one instanced mesh per Vessel Class (vessel-meshes.ts).
 * The meshes are written each frame from the store through refs and never through React state
 * (ADR 0003), so a Vessel that moves re-renders nothing. Each frame places them at their drawn
 * poses on server time (drawn-vessels.ts, motion.ts), with wakes (wake-mesh.ts) and shadows on the
 * water (shadow-mesh.ts).
 */
export function VesselLayer({
  store,
  minPixels = OVERVIEW_MIN_PIXELS,
  picked = null,
  meshesRef,
  wakeColour,
}: {
  store: VesselStore
  /** The shortest a glyph may look on screen, CSS px. */
  minPixels?: number
  /** The picked Vessel, never drawn shorter than `PICKED_MIN_PIXELS`. */
  picked?: Mmsi | null
  /** Handed the glyph meshes, for picking and the picked Vessel's highlight (picking/). */
  meshesRef?: RefObject<readonly InstancedMesh[] | null>
  /** The foam of a wake on the theme's sea. */
  wakeColour?: string
}) {
  const meshes = useMemo(() => createVesselMeshes(), [])
  useEffect(() => () => meshes.dispose(), [meshes])
  useEffect(() => {
    if (!meshesRef) return
    meshesRef.current = meshes.meshes
    return () => {
      meshesRef.current = null
    }
  }, [meshes, meshesRef])
  const wakes = useMemo(() => createWakeMesh(), [])
  useEffect(() => () => wakes.dispose(), [wakes])
  useEffect(() => {
    if (wakeColour) wakes.setColour(wakeColour)
  }, [wakes, wakeColour])
  const shadows = useMemo(() => createShadowMesh(), [])
  useEffect(() => () => shadows.dispose(), [shadows])
  // It re-reads the store only when an event has changed it.
  const drawn = useMemo(() => createDrawnVessels(), [])

  useFrame(({ camera, size }) => {
    // Date.now() is the clock the Feed Client stamps events with, so serverNow lines up.
    const vessels = drawn.frame(store, Date.now())
    const view = { camera, viewportHeight: size.height, minPixels, picked }
    meshes.draw(vessels, view)
    wakes.draw(vessels, view)
    shadows.draw(vessels, view)
  })

  return (
    <>
      {meshes.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <primitive object={shadows.mesh} />
      <primitive object={wakes.mesh} />
    </>
  )
}
