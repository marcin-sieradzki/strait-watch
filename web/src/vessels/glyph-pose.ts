import type { Vessel, VesselClass } from '@strait-watch/ais'

/** Metres, for a Vessel whose transponder hasn't sent its dimensions: a typical one of its class. */
export const DEFAULT_LENGTH: Record<VesselClass, number> = {
  cargo: 160,
  tanker: 180,
  passenger: 120,
  other: 30,
}

/**
 * The yaw (radians about scene +y) that turns a glyph modelled bow toward scene north (-z) to
 * point along the Vessel's heading, or its course when it sends no heading. Null when it sends
 * neither. Degrees true run clockwise from north, and scene east is +x (see space.ts).
 */
export function glyphYaw(vessel: Pick<Vessel, 'heading' | 'cog'>): number | null {
  const degrees = vessel.heading ?? vessel.cog
  return degrees === null ? null : (-degrees * Math.PI) / 180
}

/** How the camera sees a glyph: its vertical field of view (degrees), the viewport height
 * (CSS px), the glyph's distance from the camera (metres) and the smallest length it may show
 * on screen (px). */
export type GlyphLens = {
  fov: number
  viewportHeight: number
  distance: number
  minPixels: number
}

/** Metres a CSS pixel spans at the glyph's distance. */
export function metresPerPixel({
  fov,
  viewportHeight,
  distance,
}: Pick<GlyphLens, 'fov' | 'viewportHeight' | 'distance'>): number {
  return (2 * distance * Math.tan((fov * Math.PI) / 360)) / viewportHeight
}

/**
 * The length (metres, bow to stern) to draw a Vessel's glyph at: its true length (or its Vessel
 * Class's default) but never shorter on screen than `minPixels`, so traffic shows from far out.
 */
export function glyphLength(
  vessel: Pick<Vessel, 'length' | 'vesselClass'>,
  lens: GlyphLens,
): number {
  const trueLength = vessel.length ?? DEFAULT_LENGTH[vessel.vesselClass]
  return Math.max(trueLength, lens.minPixels * metresPerPixel(lens))
}

/** A glyph enlarged to `minPixels` is at least this share of that wide on screen (4 px of 14),
 * so its Vessel Class's shape and colour read and not a sliver. */
export const MIN_WIDTH_SHARE = 4 / 14

/**
 * How to scale a one-metre glyph whose beam is `beam` of its length: `z` (bow to stern) is
 * `glyphLength`; `x` (across) as much but widened so the beam is never narrower on screen than
 * `MIN_WIDTH_SHARE` of `minPixels`; and `y` (up) stays at the true length, so an enlarged glyph
 * spreads over the sea and never stands up into a tall stroke from a tilted camera.
 */
export function glyphScale(
  vessel: Pick<Vessel, 'length' | 'vesselClass'>,
  lens: GlyphLens,
  beam: number,
): { x: number; y: number; z: number } {
  const trueLength = vessel.length ?? DEFAULT_LENGTH[vessel.vesselClass]
  const pixel = metresPerPixel(lens)
  const length = Math.max(trueLength, lens.minPixels * pixel)
  const width = Math.max(length, (MIN_WIDTH_SHARE * lens.minPixels * pixel) / beam)
  return { x: width, y: trueLength, z: length }
}
