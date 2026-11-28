/**
 * The place names drawn over the map: a fixed list of towns by lat/lon, projected once into UTM 32N
 * (ADR 0011). Pure: which names a view shows, and where each one stands.
 */
import { straitById, toUtm, type Utm } from '@strait-watch/ais'
import type { ViewState } from '../view/view.ts'

export type Place = {
  name: string
  /** Where the name stands, in UTM 32N metres. */
  at: Utm
  /** Whether the Overview shows it. A Close-up shows every place inside its extent. */
  inOverview: boolean
}

function place(name: string, lat: number, lon: number, inOverview: boolean): Place {
  return { name, at: toUtm(lat, lon), inOverview }
}

/** Every place name on the map, in the order the labels are drawn. */
export const PLACES: readonly Place[] = [
  place('Copenhagen', 55.6761, 12.5683, true),
  place('Malmö', 55.605, 13.0038, true),
  place('Gothenburg', 57.7089, 11.9746, true),
  place('Aarhus', 56.1629, 10.2039, true),
  place('Frederikshavn', 57.4407, 10.5366, true),
  place('Esbjerg', 55.4765, 8.4594, true),
  place('Kiel', 54.3233, 10.1228, true),
  place('Rostock', 54.0924, 12.0991, true),
  place('Rønne', 55.1009, 14.7066, true),
  place('Helsingør', 56.0361, 12.6136, false),
  place('Helsingborg', 56.0465, 12.6945, false),
  place('Korsør', 55.3299, 11.1387, false),
  place('Sprogø', 55.3333, 10.9667, false),
  place('Middelfart', 55.5059, 9.7307, false),
  place('Fredericia', 55.5657, 9.7526, false),
  place('Strib', 55.5403, 9.7653, false),
  place('Skagen', 57.7209, 10.5839, false),
]

/** The place names `view` shows. */
export function placesShown(view: ViewState): readonly Place[] {
  if (view.kind === 'overview') return PLACES.filter((p) => p.inOverview)
  if (view.kind !== 'closeUp') return []
  const { minX, minY, maxX, maxY } = straitById(view.strait).extent
  return PLACES.filter(({ at }) => at.x >= minX && at.x <= maxX && at.y >= minY && at.y <= maxY)
}
