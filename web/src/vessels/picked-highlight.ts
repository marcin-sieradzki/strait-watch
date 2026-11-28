import { metresPerPixel, type GlyphLens } from './glyph-pose.ts'

/** The ring's radius as a share of the glyph's drawn length. */
const RING_SCALE = 0.75
/** The smallest the ring may look across on screen, CSS px, so a pick shows from any distance. */
export const RING_MIN_PIXELS = 28

/**
 * The radius (metres) of the ring around the picked Vessel's glyph, drawn `length` metres long:
 * a little wider than the glyph, but never under `RING_MIN_PIXELS` across as the lens sees it.
 */
export function ringRadius(
  length: number,
  lens: Pick<GlyphLens, 'fov' | 'viewportHeight' | 'distance'>,
): number {
  return Math.max(length * RING_SCALE, (RING_MIN_PIXELS / 2) * metresPerPixel(lens))
}
