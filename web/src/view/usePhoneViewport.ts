'use client'

import { useSyncExternalStore } from 'react'

const PHONE_WIDTH = 600
const PHONE_HEIGHT = 500

/** A phone's viewport, portrait or landscape. */
const PHONE_VIEWPORT = `(max-width: ${PHONE_WIDTH}px), (max-height: ${PHONE_HEIGHT}px)`

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE_VIEWPORT)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/**
 * Whether the viewport is a phone's (PHONE_VIEWPORT);
 * it follows the viewport as a phone turns or a window resizes. False on the server.
 */
export function usePhoneViewport(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE_VIEWPORT).matches,
    () => false,
  )
}
