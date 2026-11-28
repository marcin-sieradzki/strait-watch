'use client'

import dynamic from 'next/dynamic'
import { OVERVIEW_EXAGGERATION, OVERVIEW_URL } from '../terrain/terrain.ts'
import { useTerrain } from '../terrain/useTerrain.ts'
import { TerrainLoading } from './TerrainLoading.tsx'

// Three and the scene are the heavy part of the page: they load after the shell and the loading
// state have painted, and never render on the server.
const Scene = dynamic(() => import('../scene/Scene.tsx').then((m) => m.Scene), { ssr: false })

/** The scene with the Overview's terrain, and the loading state while that terrain downloads. */
export function OverviewStage({
  sceneClassName,
  overlayClassName,
}: {
  sceneClassName: string
  overlayClassName: string
}) {
  const terrain = useTerrain(OVERVIEW_URL, OVERVIEW_EXAGGERATION)
  return (
    <>
      <Scene
        className={sceneClassName}
        terrain={terrain.status === 'ready' ? terrain.terrain : null}
      />
      {terrain.status === 'ready' ? null : (
        <TerrainLoading
          className={overlayClassName}
          failed={terrain.status === 'failed'}
          progress={terrain.status === 'loading' ? terrain.progress : null}
        />
      )}
    </>
  )
}
