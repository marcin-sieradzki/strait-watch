import type { Theme } from '../theme/theme.ts'

/**
 * Design B's flat map (spec #24) in each theme: the sea, the land, a faint glow on the coast and
 * the foam of a wake. The sea is also the scene's background and fog, so the far map fades into
 * it.
 *
 * Values, not Perron's CSS tokens, because WebGL can't read CSS custom properties: they become the
 * canvas's clear colour, its fog and constants in the land's shaders. The sea mirrors Perron's
 * `--perron-color-map-water` in that theme, which the DOM reads itself (the reduced-motion veil,
 * the page behind the canvas).
 */
export type MapPalette = { sea: string; land: string; coastGlow: string; wake: string }

export const MAP_PALETTES: Record<Theme, MapPalette> = {
  dark: {
    sea: '#0a1115',
    // Deliberately lighter than Perron's dark map land (#151b1e): seen at design B's tilt,
    // through the fog, the token's land barely parts from the sea.
    land: '#25313a',
    coastGlow: '#6f8ca3',
    wake: '#cfe6ee',
  },
  light: {
    sea: '#c4d4dd',
    // Perron's light `--perron-color-map-land`.
    land: '#edefeb',
    // Perron's light `--perron-color-map-water-label`: a blue-grey that reads as a coast on the
    // light sea.
    coastGlow: '#5f7a88',
    wake: '#ffffff',
  },
}
