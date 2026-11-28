'use client'

import type { LandShape } from '@strait-watch/ais'
import { useEffect, useState } from 'react'
import { preload } from 'react-dom'
import { loadLand } from './land.ts'

/**
 * The Land Shape file at `url`, once loaded; null while it loads, while no file is wanted (`url`
 * null), and for good if it is missing or fails, so the scene draws what lies under it alone. A
 * file loaded for an earlier `url` is never returned for this one. The page's head preloads the
 * file, so the download starts with the page, before the scene's code arrives; the browser's
 * cache keeps it for the next time.
 */
export function useLand(url: string | null): LandShape | null {
  if (url !== null) preload(url, { as: 'fetch', crossOrigin: 'anonymous' })
  const [loaded, setLoaded] = useState<{ url: string; land: LandShape | null } | null>(null)

  useEffect(() => {
    if (url === null) return
    const abort = new AbortController()
    loadLand(url, { signal: abort.signal }).then(
      (land) => {
        if (land === null) console.warn(`${url} is not baked yet: leaving it out`)
        if (!abort.signal.aborted) setLoaded({ url, land })
      },
      (error: unknown) => {
        if (abort.signal.aborted) return
        console.error(`${url} did not load`, error)
      },
    )
    return () => abort.abort()
  }, [url])

  return loaded !== null && loaded.url === url ? loaded.land : null
}
