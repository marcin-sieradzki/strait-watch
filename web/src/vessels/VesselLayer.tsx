'use client'

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { Vessel } from '@strait-watch/ais'
import type { VesselStore } from '../feed/vessel-store.ts'
import { OVERVIEW_MIN_PIXELS, createVesselMeshes } from './vessel-meshes.ts'

/**
 * Every Vessel in the store as a glyph, one instanced mesh per Vessel Class (vessel-meshes.ts).
 * The meshes are written each frame from the store through refs and never through React state
 * (ADR 0003), so a Vessel that moves re-renders nothing.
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

  // The store's Vessels, re-read only when an event has changed it.
  const read = useRef<{ version: number; vessels: Vessel[] }>({ version: -1, vessels: [] })

  useFrame(({ camera, size }) => {
    const latest = read.current
    if (latest.version !== store.version()) {
      latest.version = store.version()
      latest.vessels = store.vessels()
    }
    meshes.draw(latest.vessels, { camera, viewportHeight: size.height, minPixels })
  })

  return (
    <>
      {meshes.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  )
}
