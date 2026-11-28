'use client'

import { useEffect, useReducer } from 'react'
import { INITIAL_VIEW, nextView } from './view.ts'

/**
 * The app's one view state (view.ts), with Esc wired to it. Returns the state and the dispatch
 * that the UI, the camera rig and (in spec 03) a picked Vessel move it with.
 */
export function useView() {
  const [view, dispatch] = useReducer(nextView, INITIAL_VIEW)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A popup closing on Esc (the phone's Strait Select) has had the key already.
      if (event.key === 'Escape' && !event.defaultPrevented) dispatch({ type: 'escape' })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return [view, dispatch] as const
}
