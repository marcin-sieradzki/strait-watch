import { describe, expect, it } from 'vitest'
import { glyphGeometry } from './glyphs.ts'

/** The shade written on a glyph's faces that face along `[x, y, z]` (scene space: north is -z). */
function shadeFacing(direction: [number, number, number]): number {
  const geometry = glyphGeometry('cargo')
  const normals = geometry.getAttribute('normal')
  const colours = geometry.getAttribute('color')
  const shades: number[] = []
  for (let i = 0; i < normals.count; i++) {
    const dot =
      normals.getX(i) * direction[0] +
      normals.getY(i) * direction[1] +
      normals.getZ(i) * direction[2]
    if (dot > 0.99) shades.push(colours.getX(i))
  }
  geometry.dispose()
  expect(shades.length).toBeGreaterThan(0)
  return shades[0]!
}

describe('glyph shading', () => {
  it('is lit from the north-west: the west and north sides are lighter than the east and south', () => {
    expect(shadeFacing([-1, 0, 0])).toBeGreaterThan(shadeFacing([1, 0, 0]))
    expect(shadeFacing([0, 0, -1])).toBeGreaterThan(shadeFacing([0, 0, 1]))
  })

  it('lights the decks most', () => {
    expect(shadeFacing([0, 1, 0])).toBeGreaterThan(shadeFacing([-1, 0, 0]))
    expect(shadeFacing([0, 1, 0])).toBeGreaterThan(shadeFacing([0, 0, -1]))
  })
})
