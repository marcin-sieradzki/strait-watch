/** How far the shadow falls from its glyph, in drawn lengths, toward the south-east. */
const SHADOW_OFFSET = 0.2
/** The shadow's size against the glyph's drawn hull, so its soft edge shows round it. */
const SHADOW_LENGTH = 1.15
const SHADOW_WIDTH = 1.75

/** A glyph or its shadow on the water: its centre in scene metres (x east, z south), its length
 * bow to stern and its width across, in metres. */
export type WaterPose = { x: number; z: number; length: number; width: number }

/**
 * Where a Vessel's shadow lies, from where its glyph is drawn: the light comes from the
 * north-west (glyphs.ts), so the shadow falls `SHADOW_OFFSET` drawn lengths to the south-east,
 * a little longer and wider than the hull. It scales with the drawn length, so a glyph enlarged
 * for the Overview keeps a shadow in proportion.
 */
export function shadowPose(glyph: WaterPose): WaterPose {
  const step = (SHADOW_OFFSET * glyph.length) / Math.SQRT2
  return {
    x: glyph.x + step,
    z: glyph.z + step,
    length: glyph.length * SHADOW_LENGTH,
    width: glyph.width * SHADOW_WIDTH,
  }
}
