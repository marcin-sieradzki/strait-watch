'use client'

import { SearchField, type SearchFieldItem } from '@mylder/perron'
import type { Mmsi, Vessel } from '@strait-watch/ais'
import { useState, useSyncExternalStore } from 'react'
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
 * closes the list and is marked handled, so the view's own Esc (useView) doesn't also fire.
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
  // Re-render on every applied event, so the matches follow the store.
  useSyncExternalStore(store.subscribe, store.version, store.version)
  const items = searchVessels(store, query).map(item)

  return (
    <SearchField
      className={className}
      label="Find a Vessel"
      placeholder="Name or MMSI"
      items={items}
      filter={null}
      value={query}
      onChange={(_event, value) => setQuery(value)}
      noMatchesLabel={NO_MATCH}
      onItemSelect={(_event, picked) => onPick(Number(picked.value))}
    />
  )
}
