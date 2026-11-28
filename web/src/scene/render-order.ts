/**
 * The order the scene draws what lies on the sea, lowest first: each layer over the ones before
 * it. Three draws opaque meshes before see-through ones, each group in this order, so the opaque
 * sea and Overview land come first whatever their numbers; the rest are see-through. The wakes and
 * glyphs keep three's default of 0, so they lie over all of these.
 *
 * - The sea plane.
 * - The Overview's land.
 * - The Overview's coast glow.
 * - A Close-up's patch of sea, covering the Overview's coarser coast across its extent.
 * - A Close-up's land.
 * - A Close-up's coast glow.
 * - The picked Vessel's ring.
 * - The Vessels' shadows.
 */
const STACK = [
  'sea',
  'land',
  'glow',
  'closeUpPatch',
  'closeUpLand',
  'closeUpGlow',
  'ring',
  'shadow',
] as const

type Layer = (typeof STACK)[number]

/** Each layer's three `renderOrder`: distinct, rising through the stack, all under 0. */
export const RENDER_ORDER = Object.fromEntries(
  STACK.map((layer, index) => [layer, index - STACK.length]),
) as Record<Layer, number>
