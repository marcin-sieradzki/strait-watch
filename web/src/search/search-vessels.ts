import type { Vessel } from '@strait-watch/ais'
import type { VesselStore } from '../feed/vessel-store.ts'

/** How many matches a search returns at most: enough to choose from, few enough to scan. */
export const SEARCH_LIMIT = 8

const NO_MATCH = Infinity

/**
 * How well `vessel` matches the lower-cased `words`, lower is better: its exact MMSI, then a name
 * or MMSI that starts with the words, then a word in the name that does, then the words anywhere
 * in the name. NO_MATCH when they appear in neither.
 */
function rank(vessel: Vessel, words: string): number {
  const mmsi = String(vessel.mmsi)
  if (mmsi === words) return 0
  let best = mmsi.startsWith(words) ? 1 : NO_MATCH
  const name = vessel.name?.toLowerCase()
  if (name === undefined) return best
  const at = name.indexOf(words)
  if (at === 0) return 1
  if (at < 0) return best
  const wordStart = name.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(words))
  best = Math.min(best, wordStart ? 2 : 3)
  return best
}

/**
 * The Vessels in the store whose name holds the typed words (ignoring case) or whose MMSI starts
 * with them, best match first (see `rank`), then by name, Vessels with no name yet last. At most
 * `limit` of them; none for blank words.
 */
export function searchVessels(
  store: Pick<VesselStore, 'vessels'>,
  query: string,
  limit = SEARCH_LIMIT,
): Vessel[] {
  const words = query.trim().toLowerCase()
  if (words === '') return []
  return store
    .vessels()
    .map((vessel) => ({ vessel, rank: rank(vessel, words) }))
    .filter((match) => match.rank !== NO_MATCH)
    .sort(
      (a, b) =>
        a.rank - b.rank || byName(a.vessel.name, b.vessel.name) || a.vessel.mmsi - b.vessel.mmsi,
    )
    .slice(0, limit)
    .map((match) => match.vessel)
}

function byName(a: string | null, b: string | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a.localeCompare(b)
}
