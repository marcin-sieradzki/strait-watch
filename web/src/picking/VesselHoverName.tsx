'use client'

import { MapTooltip } from '@mylder/perron'
import { useEffect, useMemo, useState, type RefObject } from 'react'
import type { VesselStore } from '../feed/vessel-store.ts'
import { vesselTitle } from '../card/vessel-facts.ts'
import type { VesselHover } from './VesselPicking.tsx'

/** What the scene calls with the Vessel under the mouse, or null off every Vessel. */
export type HoverReporter = (hover: VesselHover | null) => void

/**
 * The hovered Vessel's name, on Perron's map hover card at the pointer. It holds the hover in its
 * own state and hands its setter out through `reporterRef`, so a hover re-renders only this card,
 * never the stage or the scene.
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

  const anchor = useMemo(() => {
    const { clientX = 0, clientY = 0 } = hover ?? {}
    return { getBoundingClientRect: () => new DOMRect(clientX, clientY, 0, 0) }
  }, [hover])
  const vessel = hover ? store.get(hover.mmsi) : undefined

  return (
    <MapTooltip anchorEl={anchor} open={vessel !== undefined} onClose={() => setHover(null)}>
      {vessel ? vesselTitle(vessel) : null}
    </MapTooltip>
  )
}
