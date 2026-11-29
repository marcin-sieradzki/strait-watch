'use client'

import type { StraitId } from '@strait-watch/ais'
import dynamic from 'next/dynamic'
import { useCallback, useRef } from 'react'
import { VesselCard } from '../card/VesselCard.tsx'
import { VesselTable } from '../vessel-table/VesselTable.tsx'
import { freshTableMemory, type VesselTableMemory } from '../vessel-table/table-memory.ts'
import { useFeed, useFeedNotice } from '../feed/useFeed.ts'
import { usePickVessel } from '../picking/usePickVessel.ts'
import { VesselHoverName, type HoverReporter } from '../picking/VesselHoverName.tsx'
import type { VesselHover } from '../picking/VesselPicking.tsx'
import { OVERVIEW_LAND_URL, closeUpLandUrl } from '../land/land.ts'
import { useLand } from '../land/useLand.ts'
import { MAP_PALETTES } from '../scene/colours.ts'
import { PlaceLabels } from '../places/PlaceLabels.tsx'
import { VesselSearch } from '../search/VesselSearch.tsx'
import { ThemeToggle } from '../theme/ThemeToggle.tsx'
import { useTheme } from '../theme/useTheme.ts'
import { useReducedMotion } from '../view/useReducedMotion.ts'
import { usePhoneViewport } from '../view/usePhoneViewport.ts'
import { useView } from '../view/useView.ts'
import { pickedVessel, viewedStrait } from '../view/view.ts'
import { CloseUpPanel } from './CloseUpPanel.tsx'
import { FeedNotice } from './FeedNotice.tsx'
import styles from './OverviewStage.module.css'
import { StraitMarkers } from './StraitMarkers.tsx'
import { StraitButtons } from './StraitButtons.tsx'
import { VesselCount } from './VesselCount.tsx'

// Three and the scene are the heavy part of the page: they load after the shell has painted, and
// never render on the server.
const Scene = dynamic(() => import('../scene/Scene.tsx').then((m) => m.Scene), { ssr: false })

/**
 * The scene with the Overview's flat land (the sea alone until it has loaded, or if it can't) and
 * the fine land of the Close-up being entered, shown or left, the Vessels streamed from the worker and the Feed Notice when they may not be current, the place names, the Strait markers, the top bar with the Vessel count, the Strait buttons, search and the dark mode switch, and the Close-up panel with its Back button. `data-view` names the view
 * state and `data-picked` the picked Vessel's MMSI, for the journeys in `e2e/`.
 *
 * Clicking a Vessel and choosing a search result (VesselSearch, in the top bar) both go
 * through `pickVessel` (usePickVessel), the one pick path; the picked Vessel's Card shows until it is closed, by its button or Esc. On a
 * phone the Card is a bottom sheet. Beside the scene, until a Vessel is picked, the Vessel table
 * lists every Vessel (in a Close-up, that Strait's) and picks one the same way; a phone has no room for it.
 */
export function OverviewStage() {
  const land = useLand(OVERVIEW_LAND_URL)
  const [view, dispatch] = useView()
  const strait = viewedStrait(view)
  const closeUp = useLand(strait ? closeUpLandUrl(strait) : null)
  const reducedMotion = useReducedMotion()
  const phone = usePhoneViewport()
  const veil = useRef<HTMLDivElement | null>(null)
  const card = useRef<HTMLDivElement | null>(null)
  const table = useRef<HTMLDivElement | null>(null)
  // The table's sort, fold and scroll, kept while a Vessel's Card takes its place.
  const tableMemory = useRef<VesselTableMemory>(freshTableMemory())
  const markers = useRef(new Map<StraitId, HTMLElement>())
  const places = useRef(new Map<string, HTMLElement>())
  const feed = useFeed()
  const notice = useFeedNotice(feed.client)
  const pick = useCallback(
    (id: StraitId) => dispatch({ type: 'pickStrait', strait: id }),
    [dispatch],
  )
  const pickVessel = usePickVessel(feed.store, dispatch)
  const picked = pickedVessel(view)
  const hoverName = useRef<HoverReporter | null>(null)
  const hover = useCallback((at: VesselHover | null) => hoverName.current?.(at), [])
  const closeCard = useCallback(() => dispatch({ type: 'closeCard' }), [dispatch])
  const escape = useCallback(() => dispatch({ type: 'escape' }), [dispatch])
  const [theme] = useTheme()
  const entering = view.kind === 'flyingToStrait' || view.kind === 'closeUp' ? view.strait : null

  return (
    <div className={styles.stage} data-view={view.kind} data-picked={picked ?? undefined}>
      <Scene
        className={styles.scene}
        palette={MAP_PALETTES[theme]}
        land={land.land}
        closeUp={closeUp.land}
        view={view}
        onViewEvent={dispatch}
        reducedMotion={reducedMotion}
        veilRef={veil}
        markersRef={markers}
        placesRef={places}
        vessels={feed.store}
        onPickVessel={pickVessel}
        onHoverVessel={hover}
        coverRef={phone ? null : card}
        overviewCoverRef={phone ? null : table}
      />
      <VesselHoverName store={feed.store} reporterRef={hoverName} />
      <div ref={veil} className={styles.veil} aria-hidden />
      <PlaceLabels view={view} labelsRef={places} />
      {view.kind === 'overview' ? <StraitMarkers markersRef={markers} onPick={pick} /> : null}
      <FeedNotice className={styles.notice} notice={notice} />
      <div className={styles.controls}>
        <header className={`glass ${styles.topBar}`}>
          <div className={styles.brand}>
            <h1 className={styles.title}>Strait Watch</h1>
            <VesselCount className={styles.count} store={feed.store} />
          </div>
          <StraitButtons
            className={styles.straits}
            view={view}
            phone={phone}
            onViewEvent={dispatch}
          />
          <VesselSearch className={styles.search} store={feed.store} onPick={pickVessel} />
          <ThemeToggle />
        </header>
        {entering ? (
          <CloseUpPanel
            strait={entering}
            failed={closeUp.failed}
            onBack={() => dispatch({ type: 'back' })}
          />
        ) : null}
        {picked === null && !phone ? (
          <VesselTable
            ref={table}
            store={feed.store}
            strait={entering}
            onPick={pickVessel}
            memory={tableMemory}
          />
        ) : null}
        {picked === null ? null : (
          <VesselCard
            key={picked}
            store={feed.store}
            mmsi={picked}
            anchor={phone ? 'bottom' : 'right'}
            onClose={closeCard}
            onEscape={escape}
            panelRef={card}
          />
        )}
      </div>
    </div>
  )
}
