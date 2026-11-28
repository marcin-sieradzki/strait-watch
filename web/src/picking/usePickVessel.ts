'use client'

import type { Mmsi } from '@strait-watch/ais'
import { useCallback } from 'react'
import type { VesselStore } from '../feed/vessel-store.ts'
import type { ViewEvent } from '../view/view.ts'
import { pickVesselEvent } from './pick-vessel.ts'

/**
 * The one way to pick a Vessel by MMSI: a click in the scene and a search result both call it.
 * It flies into the Strait the Vessel is in, or keeps to the Overview, and opens its Card; an MMSI
 * the store no longer holds does nothing.
 */
export function usePickVessel(
  store: VesselStore,
  dispatch: (event: ViewEvent) => void,
): (mmsi: Mmsi) => void {
  return useCallback(
    (mmsi: Mmsi) => {
      const event = pickVesselEvent(store, mmsi)
      if (event) dispatch(event)
    },
    [store, dispatch],
  )
}
