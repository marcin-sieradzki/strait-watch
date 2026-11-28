/** Below this speed over ground (knots) a Vessel trails no wake: it is all but still. */
export const WAKE_MIN_KNOTS = 0.5

/** Wake length per knot, in glyph lengths: a 20-knot Vessel trails about its own length. */
const LENGTH_PER_KNOT = 0.055

/**
 * How long a Vessel's wake is, in lengths of its drawn glyph, for its speed over ground (knots):
 * it follows speed, and is hidden (0) below `WAKE_MIN_KNOTS` or when the speed is unknown.
 */
export function wakeLength(sog: number | null): number {
  return sog === null || sog < WAKE_MIN_KNOTS ? 0 : sog * LENGTH_PER_KNOT
}
