'use client'

import type { StraitId } from '@strait-watch/ais'
import { useEffect, useSyncExternalStore } from 'react'
import { CLOSE_UP_LOOK, closeUpUrl, loadTerrain, type Terrain } from './terrain.ts'
import { createTerrainCache, type TerrainCacheState } from './terrain-cache.ts'

/** Every Close-up this visit has entered, kept for the rest of it. */
const closeUps = createTerrainCache((strait: StraitId) =>
  // Never aborted: a Close-up left half-loaded is still wanted the next time its Strait is entered.
  loadTerrain(closeUpUrl(strait), CLOSE_UP_LOOK, () => {}, new AbortController().signal).catch(
    (error: unknown) => {
      console.error(`The ${strait} Close-up did not load`, error)
      throw error
    },
  ),
)

const NONE: TerrainCacheState<Terrain> = { status: 'idle' }

/**
 * The Close-up of the Strait being entered, shown or left (null in the Overview): fetched the
 * first time that Strait is entered, then kept.
 */
export function useCloseUp(strait: StraitId | null): TerrainCacheState<Terrain> {
  useEffect(() => {
    if (strait) closeUps.get(strait).catch(() => {})
  }, [strait])
  return useSyncExternalStore(
    closeUps.subscribe,
    () => (strait ? closeUps.state(strait) : NONE),
    () => NONE,
  )
}
