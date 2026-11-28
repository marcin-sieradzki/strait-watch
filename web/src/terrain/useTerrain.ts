'use client'

import { useEffect, useState } from 'react'
import { preload } from 'react-dom'
import { loadTerrain, type Terrain } from './terrain.ts'

export type TerrainState =
  | { status: 'loading'; progress: number | null }
  | { status: 'ready'; terrain: Terrain }
  | { status: 'failed' }

/** Loads a terrain file once, reporting progress in whole percent so React redraws rarely. */
export function useTerrain(url: string, exaggeration: number): TerrainState {
  // Start the download with the page, before the scene's code arrives.
  preload(url, { as: 'fetch', crossOrigin: 'anonymous' })
  const [state, setState] = useState<TerrainState>({ status: 'loading', progress: null })

  useEffect(() => {
    const abort = new AbortController()
    const onProgress = (done: number | null) => {
      const progress = done === null ? null : Math.floor(done * 100)
      setState((current) =>
        current.status === 'loading' && current.progress === progress
          ? current
          : { status: 'loading', progress },
      )
    }
    loadTerrain(url, exaggeration, onProgress, abort.signal).then(
      (terrain) => setState({ status: 'ready', terrain }),
      (error: unknown) => {
        if (abort.signal.aborted) return
        console.error('The terrain did not load', error)
        setState({ status: 'failed' })
      },
    )
    return () => abort.abort()
  }, [url, exaggeration])

  return state
}
