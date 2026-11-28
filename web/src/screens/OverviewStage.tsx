'use client'

import type { StraitId } from '@strait-watch/ais'
import dynamic from 'next/dynamic'
import { useCallback, useRef } from 'react'
import { useFeed, useFeedNotice } from '../feed/useFeed.ts'
import { PAPER } from '../scene/paper.ts'
import { OVERVIEW_LOOK } from '../terrain/terrain.ts'
import { useCloseUp } from '../terrain/useCloseUp.ts'
import { useOverviewFile } from '../terrain/useOverviewFile.ts'
import { useTerrain } from '../terrain/useTerrain.ts'
import { useReducedMotion } from '../view/useReducedMotion.ts'
import { useView } from '../view/useView.ts'
import { viewedStrait } from '../view/view.ts'
import { CloseUpPanel } from './CloseUpPanel.tsx'
import { FeedNotice } from './FeedNotice.tsx'
import styles from './OverviewStage.module.css'
import { StraitMarkers } from './StraitMarkers.tsx'
import { StraitPicker } from './StraitPicker.tsx'
import { TerrainLoading } from './TerrainLoading.tsx'

const VEIL_STYLE = { background: PAPER }

// Three and the scene are the heavy part of the page: they load after the shell and the loading
// state have painted, and never render on the server.
const Scene = dynamic(() => import('../scene/Scene.tsx').then((m) => m.Scene), { ssr: false })

/**
 * The scene with the Overview's terrain (the phone file on a phone) and the loading state while
 * it downloads, the Vessels streamed from the worker and the Feed Notice when they may not be current, the Strait markers and picker, and the Close-up panel with its Back button. `data-view` names the view
 * state, for the journeys in `e2e/`.
 */
export function OverviewStage() {
  const terrain = useTerrain(useOverviewFile(), OVERVIEW_LOOK)
  const [view, dispatch] = useView()
  const strait = viewedStrait(view)
  const closeUp = useCloseUp(strait)
  const reducedMotion = useReducedMotion()
  const veil = useRef<HTMLDivElement | null>(null)
  const markers = useRef(new Map<StraitId, HTMLElement>())
  const feed = useFeed()
  const notice = useFeedNotice(feed.client)
  const pick = useCallback(
    (id: StraitId) => dispatch({ type: 'pickStrait', strait: id }),
    [dispatch],
  )
  const entering = view.kind === 'flyingToStrait' || view.kind === 'closeUp' ? view.strait : null

  return (
    <div className={styles.stage} data-view={view.kind}>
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
      />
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
        <StraitPicker className={styles.picker} strait={entering} onPick={pick} />
        {entering ? (
          <CloseUpPanel
            strait={entering}
            status={closeUp.status}
            onBack={() => dispatch({ type: 'back' })}
          />
        ) : null}
      </div>
    </div>
  )
}
