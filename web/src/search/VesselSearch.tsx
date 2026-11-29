'use client'

import type { Mmsi, Vessel } from '@strait-watch/ais'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
} from '@ui-sdk/react/combobox'
import { useRef, useState, useSyncExternalStore } from 'react'
import type { VesselStore } from '../feed/vessel-store.ts'
import { searchVessels } from './search-vessels.ts'
import styles from './VesselSearch.module.css'

const NO_MATCH = 'No Vessel by that name right now'

type Item = { value: string; label: string; description: string | null }

function item(vessel: Vessel): Item {
  const mmsi = `MMSI ${vessel.mmsi}`
  return vessel.name === null
    ? { value: String(vessel.mmsi), label: mmsi, description: null }
    : { value: String(vessel.mmsi), label: vessel.name, description: mmsi }
}

/**
 * A combobox over the Vessel Store: typing part of a name or the start of an MMSI lists the best
 * matches (searchVessels), kept current as the store changes, and choosing one calls `onPick` with
 * its MMSI, the same pick path a click in the scene takes. Esc with the list open closes the list
 * and is marked handled, so the view's own Esc (useView) doesn't also fire. A pick takes focus off
 * the box, so the Esc after it goes to the view.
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
    <Combobox
      items={items}
      filter={false}
      query={query}
      onQueryChange={setQuery}
      onOpenChange={(_open, details) => {
        if (details.reason === 'escape-key') details.event?.preventDefault()
      }}
      onValueChange={(picked) => {
        if (typeof picked !== 'string') return
        // The box lets go of focus once a Vessel is picked, so the next Esc reaches the view
        // (closing the Card, then the Close-up) instead of being spent on the box. The combobox
        // settles after this handler, so letting go waits a task.
        setTimeout(() => {
          const focused = document.activeElement
          if (focused instanceof HTMLElement && root.current?.contains(focused)) focused.blur()
        }, 0)
        onPick(Number(picked))
      }}
    >
      <div ref={root} className={`${styles.search} ${className ?? ''}`}>
        <ComboboxLabel className={styles.label}>Find a Vessel</ComboboxLabel>
        <ComboboxInput className={styles.input} placeholder="Name or MMSI" />
      </div>
      <ComboboxContent className={styles.list}>
        <ComboboxEmpty>{(state) => (state.empty && state.query ? NO_MATCH : null)}</ComboboxEmpty>
        <ComboboxList>
          {(state) =>
            (state.items as Item[]).map(({ value, label, description }) => (
              <ComboboxItem key={value} value={value} label={label} className={styles.item}>
                <span className={styles.name}>{label}</span>
                {description ? <span className={styles.mmsi}>{description}</span> : null}
              </ComboboxItem>
            ))
          }
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
