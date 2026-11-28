'use client'

import type { LandShape } from '@strait-watch/ais'
import { useEffect, useState } from 'react'
import { preload } from 'react-dom'
import { loadLand } from './land.ts'

const NOT_LOADED: LandLoad = { land: null, failed: false }

/** A Land Shape file as `useLand` holds it. */
export type LandLoad = {
  /** The file, once loaded; null while it loads, while none is wanted, or if missing or failed. */
  land: LandShape | null
  /** True once the file failed to load (a file not baked yet is no failure). */
  failed: boolean
}

/**
 * The Land Shape file at `url`, once loaded; null while it loads, while no file is wanted (`url`
 * null), and for good if it is missing or fails, so the scene draws what lies under it alone, and
 * `failed` says when it failed, for the visitor to be told. A file loaded (or failed) for an
 * earlier `url` is never returned for this one. The page's head preloads the
 * file, so the download starts with the page, before the scene's code arrives; the browser's
 * cache keeps it for the next time.
 */
export function useLand(url: string | null): LandLoad {
  if (url !== null) preload(url, { as: 'fetch', crossOrigin: 'anonymous' })
  const [loaded, setLoaded] = useState<({ url: string } & LandLoad) | null>(null)

  useEffect(() => {
    if (url === null) return
    const abort = new AbortController()
    loadLand(url, { signal: abort.signal }).then(
      (land) => {
        if (land === null) console.warn(`${url} is not baked yet: leaving it out`)
        if (!abort.signal.aborted) setLoaded({ url, land, failed: false })
      },
      (error: unknown) => {
        if (abort.signal.aborted) return
        console.error(`${url} did not load`, error)
        setLoaded({ url, land: null, failed: true })
      },
    )
    return () => abort.abort()
  }, [url])

  return loaded !== null && loaded.url === url
    ? { land: loaded.land, failed: loaded.failed }
    : NOT_LOADED
}
