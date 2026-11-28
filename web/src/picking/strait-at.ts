import { STRAITS, type StraitId, type Utm } from '@strait-watch/ais'

/**
 * The Strait a position is in: the one whose Close-up extent (from the Strait registry) holds it,
 * edges included, or null outside every Strait. Picking a Vessel flies into this Strait's
 * Close-up, or centres the Overview on the Vessel when it is null. The extents don't overlap.
 */
export function straitAt({ x, y }: Utm): StraitId | null {
  const found = STRAITS.find(
    ({ extent }) => x >= extent.minX && x <= extent.maxX && y >= extent.minY && y <= extent.maxY,
  )
  return found?.id ?? null
}
