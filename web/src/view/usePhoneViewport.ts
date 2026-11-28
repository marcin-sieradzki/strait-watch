'use client'

import { useSyncExternalStore } from 'react'
import { PHONE_VIEWPORT } from '../terrain/overview-file.ts'

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE_VIEWPORT)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * Whether the viewport is a phone's (PHONE_VIEWPORT, the query that also picks the phone Overview);
 * it follows the viewport as a phone turns or a window resizes. False on the server.
 */
export function usePhoneViewport(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE_VIEWPORT).matches,
    () => false,
  )
}
