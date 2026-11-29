'use client'

import { useEffect, useState, type RefObject } from 'react'
import type { VesselStore } from '../feed/vessel-store.ts'
import { vesselTitle } from '../card/vessel-facts.ts'
import styles from './VesselHoverName.module.css'
import type { VesselHover } from './VesselPicking.tsx'

/** What the scene calls with the Vessel under the mouse, or null off every Vessel. */
export type HoverReporter = (hover: VesselHover | null) => void

/**
 * The hovered Vessel's name, on a small map label beside the pointer. It holds the hover in its own
 * state and hands its setter out through `reporterRef`, so a hover re-renders only this label,
 * never the stage or the scene. Hidden from assistive tech: it only follows a mouse, and picking
 * the Vessel (or finding it by name) opens its Card, which says the same and more.
 */
export function VesselHoverName({
  store,
  reporterRef,
}: {
  store: VesselStore
  reporterRef: RefObject<HoverReporter | null>
}) {
  const [hover, setHover] = useState<VesselHover | null>(null)
  useEffect(() => {
    reporterRef.current = setHover
    return () => {
      reporterRef.current = null
    }
  }, [reporterRef])

  const vessel = hover ? store.get(hover.mmsi) : undefined
  if (!hover || !vessel) return null
  return (
    <div
      className={styles.name}
      aria-hidden
      style={{ transform: `translate(${hover.clientX}px, ${hover.clientY}px)` }}
    >
      {vesselTitle(vessel)}
    </div>
  )
}
