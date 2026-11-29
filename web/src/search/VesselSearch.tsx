'use client'

import { SearchField, type SearchFieldItem } from '@mylder/perron'
import type { Mmsi, Vessel } from '@strait-watch/ais'
import { useRef, useState, useSyncExternalStore } from 'react'
import type { VesselStore } from '../feed/vessel-store.ts'
import { searchVessels } from './search-vessels.ts'

const NO_MATCH = 'No Vessel by that name right now'

function item(vessel: Vessel): SearchFieldItem {
  const mmsi = `MMSI ${vessel.mmsi}`
  return vessel.name === null
    ? { value: String(vessel.mmsi), label: mmsi }
    : { value: String(vessel.mmsi), label: vessel.name, description: mmsi }
}

/**
 * Perron's SearchField over the Vessel Store: typing part of a name or the start of an MMSI lists
 * the best matches (searchVessels), kept current as the store changes, and choosing one calls
 * `onPick` with its MMSI, the same pick path a click in the scene takes. Esc with the list open
 * closes the list and is marked handled, so the view's own Esc (useView) doesn't also fire. A pick
 * takes focus off the box, so the Esc after it goes to the view.
 */
export function VesselSearch({
  className,
  store,
  onPick,
}: {
  className?: string
  store: VesselStore
  onPick: (mmsi: Mmsi) => void
}) {
  const [query, setQuery] = useState('')
  const root = useRef<HTMLDivElement>(null)
  // Re-render on every applied event, so the matches follow the store.
  useSyncExternalStore(store.subscribe, store.version, store.version)
  const items = searchVessels(store, query).map(item)

  return (
    <SearchField
      ref={root}
      className={className}
      label="Find a Vessel"
      // Heard, not seen: the icon and placeholder say what the box is, and a visible label would
      // lift the box off the top bar's centre line.
      hiddenLabel
      placeholder="Name or MMSI"
      items={items}
      filter={null}
      value={query}
      onChange={(_event, value) => setQuery(value)}
      noMatchesLabel={NO_MATCH}
      onItemSelect={(_event, picked) => {
        // The box lets go of focus once a Vessel is picked, so the next Esc reaches the view
        // (closing the Card, then the Close-up) instead of being spent on the box. Base UI
        // settles the box after this handler, so letting go waits a task.
        setTimeout(() => {
          const focused = document.activeElement
          if (focused instanceof HTMLElement && root.current?.contains(focused)) focused.blur()
        }, 0)
        onPick(Number(picked.value))
      }}
    />
  )
}
