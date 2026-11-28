import type { VesselClass } from '@strait-watch/ais'
import { Color } from 'three'
import { describe, expect, it } from 'vitest'
import { GLYPH_COLOUR, glyphGeometry } from './glyphs.ts'

/**
 * The colour, as it reaches the screen (sRGB), written on a glyph's faces that face along
 * `[x, y, z]` (scene space: north is -z).
 */
function colourFacing(direction: [number, number, number], vesselClass: VesselClass = 'cargo') {
  const geometry = glyphGeometry(vesselClass)
  const normals = geometry.getAttribute('normal')
  const colours = geometry.getAttribute('color')
  const found: Color[] = []
  for (let i = 0; i < normals.count; i++) {
    const dot =
      normals.getX(i) * direction[0] +
      normals.getY(i) * direction[1] +
      normals.getZ(i) * direction[2]
    // Vertex colours are linear, as three reads them; getHSL and getHex give sRGB.
    if (dot > 0.99) found.push(new Color(colours.getX(i), colours.getY(i), colours.getZ(i)))
  }
  geometry.dispose()
  expect(found.length).toBeGreaterThan(0)
  return found[0]!
}

const lightness = (colour: Color) => colour.getHSL({ h: 0, s: 0, l: 0 }).l
const hue = (colour: Color) => colour.getHSL({ h: 0, s: 0, l: 0 }).h

/** The largest gap between two colours' sRGB channels, 0–255. */
function channelGap(colour: Color, hex: string): number {
  const a = colour.getHex()
  const b = new Color(hex).getHex()
  return Math.max(
    ...[16, 8, 0].map((shift) => Math.abs(((a >> shift) & 0xff) - ((b >> shift) & 0xff))),
  )
}

describe('glyph shading', () => {
  it('draws the decks in the Vessel Class’s own colour', () => {
    for (const vesselClass of ['cargo', 'tanker', 'passenger', 'other'] as const) {
      expect(
        channelGap(colourFacing([0, 1, 0], vesselClass), GLYPH_COLOUR[vesselClass]),
      ).toBeLessThanOrEqual(3)
    }
  })

  it('draws the sides as darker shades of the same colour, never toward white', () => {
    const deck = colourFacing([0, 1, 0])
    for (const side of [
      [-1, 0, 0],
      [1, 0, 0],
      [0, 0, -1],
      [0, 0, 1],
    ] as const) {
      const colour = colourFacing([...side])
      expect(lightness(colour)).toBeLessThan(lightness(deck) - 0.08)
      expect(Math.abs(hue(colour) - hue(deck))).toBeLessThan(0.02)
    }
  })

  it('is lit from the north-west: the west and north sides are lighter than the east and south', () => {
    expect(lightness(colourFacing([-1, 0, 0]))).toBeGreaterThan(lightness(colourFacing([1, 0, 0])))
    expect(lightness(colourFacing([0, 0, -1]))).toBeGreaterThan(lightness(colourFacing([0, 0, 1])))
  })
})
