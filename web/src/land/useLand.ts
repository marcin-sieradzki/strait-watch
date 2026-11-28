'use client'

import type { LandShape } from '@strait-watch/ais'
import { useEffect, useState } from 'react'
import { preload } from 'react-dom'
import { loadLand } from './land.ts'

/**
 * A Land Shape file, once loaded; null while it loads, and for good if it is missing or fails, so
 * the scene draws the sea alone. The page's head preloads it, so the download starts with the page,
 * before the scene's code arrives.
 */
export function useLand(url: string): LandShape | null {
  preload(url, { as: 'fetch', crossOrigin: 'anonymous' })
  const [land, setLand] = useState<LandShape | null>(null)

  useEffect(() => {
    const abort = new AbortController()
    loadLand(url, { signal: abort.signal }).then(
      (loaded) => {
        if (loaded === null) console.warn(`${url} is not baked yet: drawing the sea alone`)
        setLand(loaded)
      },
      (error: unknown) => {
        if (abort.signal.aborted) return
        console.error('The land did not load', error)
      },
    )
    return () => abort.abort()
  }, [url])

  return land
}
