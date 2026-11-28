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

/**
 * The length (metres, bow to stern) to draw a Vessel's glyph at: its true length (or its Vessel
 * Class's default) but never shorter on screen than `minPixels`, so traffic shows from far out.
 */
export function glyphLength(
  vessel: Pick<Vessel, 'length' | 'vesselClass'>,
  { fov, viewportHeight, distance, minPixels }: GlyphLens,
): number {
  const trueLength = vessel.length ?? DEFAULT_LENGTH[vessel.vesselClass]
  const metresPerPixel = (2 * distance * Math.tan((fov * Math.PI) / 360)) / viewportHeight
  return Math.max(trueLength, minPixels * metresPerPixel)
}
