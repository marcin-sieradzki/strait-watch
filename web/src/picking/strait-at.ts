import { STRAITS, boxContains, type StraitId, type Utm } from '@strait-watch/ais'

/**
 * The Strait a position is in: the one whose Close-up extent (from the Strait registry) holds it,
 * edges included, or null outside every Strait. Picking a Vessel flies into this Strait's
 * Close-up, or centres the Overview on the Vessel when it is null. The extents don't overlap.
 */
export function straitAt(p: Utm): StraitId | null {
  return STRAITS.find(({ extent }) => boxContains(extent, p))?.id ?? null
}
