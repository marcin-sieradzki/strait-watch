'use client'

import { preload } from 'react-dom'
import { useSyncExternalStore } from 'react'
import {
  DESKTOP_VIEWPORT,
  OVERVIEW_URL,
  PHONE_OVERVIEW_URL,
  PHONE_VIEWPORT,
  chooseOverview,
} from './overview-file.ts'

/** Chosen once for the visit: turning a phone or resizing a window doesn't download it again. */
const neverChanges = () => () => {}

function choose(): string {
  const { deviceMemory } = navigator as Navigator & { deviceMemory?: number }
  return chooseOverview({ phoneViewport: window.matchMedia(PHONE_VIEWPORT).matches, deviceMemory })
}

/**
 * The Overview file for this device (overview-file.ts), or null on the server and while hydrating.
 * The page's head preloads whichever file the viewport's media query picks, so the download starts
 * with the page, before the scene's code arrives.
 */
export function useOverviewFile(): string | null {
  preload(OVERVIEW_URL, { as: 'fetch', crossOrigin: 'anonymous', media: DESKTOP_VIEWPORT })
  preload(PHONE_OVERVIEW_URL, { as: 'fetch', crossOrigin: 'anonymous', media: PHONE_VIEWPORT })
  return useSyncExternalStore(neverChanges, choose, () => null)
}
