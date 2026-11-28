import { describe, expect, it } from 'vitest'
import { indexLand } from './land.ts'

const EXTENT = { minX: 0, minY: 0, maxX: 1_000, maxY: 1_000 }

/** A rectangle as a ring of x, y pairs, anticlockwise unless `clockwise`. */
function rect(minX: number, minY: number, maxX: number, maxY: number, clockwise = false) {
  const ring = [minX, minY, maxX, minY, maxX, maxY, minX, maxY]
  if (!clockwise) return Float64Array.from(ring)
  return Float64Array.from([minX, minY, minX, maxY, maxX, maxY, maxX, minY])
}

describe('indexLand', () => {
  it('counts ground inside two overlapping pieces as land, as where osmdata’s split pieces overlap', () => {
    // osmdata's split land polygons overlap their neighbours by a few tens of metres.
    const land = indexLand(
      [rect(-100, -100, 1_100, 520), rect(-100, 480, 1_100, 1_100)],
      EXTENT,
      63,
    )
    for (let y = 5; y < 1_000; y += 10) {
      for (let x = 5; x < 1_000; x += 10) expect(land.isLand(x, y), `${x}, ${y}`).toBe(true)
    }
  })

  it('counts a hole, wound against its outer ring as shapefiles wind them, as sea', () => {
    const land = indexLand(
      [rect(-100, -100, 1_100, 1_100, true), rect(300, 300, 700, 700)],
      EXTENT,
      63,
    )
    expect(land.isLand(500, 500)).toBe(false)
    expect(land.isLand(310, 690)).toBe(false)
    expect(land.isLand(100, 100)).toBe(true)
    expect(land.isLand(900, 500)).toBe(true)
  })

  it('counts ground outside every piece as sea', () => {
    const land = indexLand([rect(-100, -100, 400, 1_100)], EXTENT, 63)
    expect(land.isLand(200, 500)).toBe(true)
    expect(land.isLand(600, 500)).toBe(false)
  })
})
