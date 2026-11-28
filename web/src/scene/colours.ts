/**
 * Design B's flat map (spec #24): a dark sea, darker-than-mid land and a faint blue-grey glow on
 * the coast. The sea is also the scene's background and fog, so the far map fades into it.
 *
 * These are literals, not Perron's CSS tokens, because WebGL can't read CSS custom properties:
 * they become the canvas's clear colour, its fog and constants in the land's shaders, all set
 * when the scene is built. DOM pieces use the tokens themselves (the reduced-motion veil is
 * `var(--perron-color-map-water)`).
 */

/** Mirrors Perron's dark `--perron-color-map-water` (the page is always Perron's dark theme). */
export const SEA = '#0a1115'
/**
 * Deliberately lighter than Perron's dark `--perron-color-map-land` (#151b1e): seen at design B's
 * tilt, through the fog, the token's land barely parts from the sea.
 */
export const LAND = '#25313a'
/** The coast glow; Perron has no token for it. */
export const COAST_GLOW = '#6f8ca3'
