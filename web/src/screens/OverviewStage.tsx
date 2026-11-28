'use client'

import { Surface, Text } from '@mylder/perron'
import type { StraitId } from '@strait-watch/ais'
import dynamic from 'next/dynamic'
import { useCallback, useRef } from 'react'
import { VesselCard } from '../card/VesselCard.tsx'
import { useFeed, useFeedNotice } from '../feed/useFeed.ts'
import { usePickVessel } from '../picking/usePickVessel.ts'
import { VesselHoverName, type HoverReporter } from '../picking/VesselHoverName.tsx'
import type { VesselHover } from '../picking/VesselPicking.tsx'
import { PAPER } from '../scene/paper.ts'
import { OVERVIEW_LOOK } from '../terrain/terrain.ts'
import { useCloseUp } from '../terrain/useCloseUp.ts'
import { useOverviewFile } from '../terrain/useOverviewFile.ts'
import { useTerrain } from '../terrain/useTerrain.ts'
import { VesselSearch } from '../search/VesselSearch.tsx'
import { useReducedMotion } from '../view/useReducedMotion.ts'
import { usePhoneViewport } from '../view/usePhoneViewport.ts'
import { useView } from '../view/useView.ts'
import { pickedVessel, viewedStrait } from '../view/view.ts'
import { CloseUpPanel } from './CloseUpPanel.tsx'
import { FeedNotice } from './FeedNotice.tsx'
import styles from './OverviewStage.module.css'
import { StraitMarkers } from './StraitMarkers.tsx'
import { StraitButtons } from './StraitButtons.tsx'
import { TerrainLoading } from './TerrainLoading.tsx'

const VEIL_STYLE = { background: PAPER }

// Three and the scene are the heavy part of the page: they load after the shell and the loading
// state have painted, and never render on the server.
const Scene = dynamic(() => import('../scene/Scene.tsx').then((m) => m.Scene), { ssr: false })

/**
 * The scene with the Overview's terrain (the phone file on a phone) and the loading state while
 * it downloads, the Vessels streamed from the worker and the Feed Notice when they may not be current, the Strait markers, the top bar with the Strait buttons and search, and the Close-up panel with its Back button. `data-view` names the view
 * state and `data-picked` the picked Vessel's MMSI, for the journeys in `e2e/`.
 *
 * Clicking a Vessel and choosing a search result (VesselSearch, in the top bar) both go
 * through `pickVessel` (usePickVessel), the one pick path; the picked Vessel's Card shows until it is closed, by its button or Esc. On a
 * phone the Card is a bottom sheet.
 */
export function OverviewStage() {
  const terrain = useTerrain(useOverviewFile(), OVERVIEW_LOOK)
  const [view, dispatch] = useView()
  const strait = viewedStrait(view)
  const closeUp = useCloseUp(strait)
  const reducedMotion = useReducedMotion()
  const phone = usePhoneViewport()
  const veil = useRef<HTMLDivElement | null>(null)
  const card = useRef<HTMLDivElement | null>(null)
  const markers = useRef(new Map<StraitId, HTMLElement>())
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
  const entering = view.kind === 'flyingToStrait' || view.kind === 'closeUp' ? view.strait : null

  return (
    <div className={styles.stage} data-view={view.kind} data-picked={picked ?? undefined}>
      <Scene
        className={styles.scene}
        terrain={terrain.status === 'ready' ? terrain.terrain : null}
        closeUp={closeUp.status === 'ready' ? closeUp.value : null}
        view={view}
        onViewEvent={dispatch}
        reducedMotion={reducedMotion}
        veilRef={veil}
        markersRef={markers}
        vessels={feed.store}
        onPickVessel={pickVessel}
        onHoverVessel={hover}
        coverRef={phone ? null : card}
      />
      <VesselHoverName store={feed.store} reporterRef={hoverName} />
      <div ref={veil} className={styles.veil} style={VEIL_STYLE} aria-hidden />
      {view.kind === 'overview' ? <StraitMarkers markersRef={markers} onPick={pick} /> : null}
      {terrain.status === 'ready' ? null : (
        <TerrainLoading
          className={styles.loading}
          failed={terrain.status === 'failed'}
          progress={terrain.status === 'loading' ? terrain.progress : null}
        />
      )}
      <FeedNotice className={styles.notice} notice={notice} />
      <div className={styles.controls}>
        <Surface variant="glass" className={styles.topBar} render={<header />}>
          <h1 className={styles.title}>
            <Text variant="heading-sm">Strait Watch</Text>
          </h1>
          <StraitButtons
            className={styles.straits}
            view={view}
            phone={phone}
            onViewEvent={dispatch}
          />
          <VesselSearch className={styles.search} store={feed.store} onPick={pickVessel} />
        </Surface>
        {entering ? (
          <CloseUpPanel
            strait={entering}
            status={closeUp.status}
            onBack={() => dispatch({ type: 'back' })}
          />
        ) : null}
      </div>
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
  )
}
