import type { Mmsi } from '@strait-watch/ais'
import type { VesselStore } from '../feed/vessel-store.ts'
import type { ViewEvent } from '../view/view.ts'
import { straitAt } from './strait-at.ts'

/**
 * The view event for picking the Vessel with this MMSI: into the Close-up of the Strait it is in,
 * or the Overview when it is in none. Null when the store doesn't hold it (it has just gone).
 * Every way of picking (a click in the scene, a search result) goes through here, by way of the
 * stage's `pickVessel`.
 */
export function pickVesselEvent(store: VesselStore, mmsi: Mmsi): ViewEvent | null {
  const vessel = store.get(mmsi)
  if (!vessel) return null
  return { type: 'pickVessel', mmsi, strait: straitAt(vessel) }
}
