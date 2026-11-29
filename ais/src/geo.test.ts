import { describe, expect, it } from 'vitest'
import {
  EPSG,
  SCENE_ORIGIN,
  STRAITS,
  WATCH_AREA,
  boxAround,
  boxCentre,
  boxContains,
  boxesMeet,
  fromUtm,
  isInWatchArea,
  latLonBoxesMeet,
  straitAt,
  toScene,
  toUtm,
} from './index.ts'

// Reference values from PROJ 9.8.1 (pyproj 3.8.0), EPSG:4326 -> EPSG:25832.
const RAADHUSPLADSEN = { lat: 55.6761, lon: 12.5683, x: 724351.929, y: 6175804.022 }
const BORNHOLM = { lat: 55.1, lon: 14.9, x: 876244.779, y: 6121830.558 }

describe('the projection', () => {
  it('is ETRS89 / UTM zone 32N', () => {
    expect(EPSG).toBe(25832)
  })

  it('puts Rådhuspladsen where PROJ puts it, to the centimetre', () => {
    const { x, y } = toUtm(RAADHUSPLADSEN.lat, RAADHUSPLADSEN.lon)
    expect(x).toBeCloseTo(RAADHUSPLADSEN.x, 2)
    expect(y).toBeCloseTo(RAADHUSPLADSEN.y, 2)
  })

  it('projects Bornholm in zone 32 too, far from the central meridian', () => {
    const { x, y } = toUtm(BORNHOLM.lat, BORNHOLM.lon)
    expect(x).toBeCloseTo(BORNHOLM.x, 2)
    expect(y).toBeCloseTo(BORNHOLM.y, 2)
  })

  it('round-trips a Copenhagen lat/lon to within 1 m', () => {
    const { x, y } = toUtm(RAADHUSPLADSEN.lat, RAADHUSPLADSEN.lon)
    const back = fromUtm(x, y)
    const metresNorth = (back.lat - RAADHUSPLADSEN.lat) * 111_320
    const metresEast =
      (back.lon - RAADHUSPLADSEN.lon) * 111_320 * Math.cos((RAADHUSPLADSEN.lat * Math.PI) / 180)
    expect(Math.hypot(metresNorth, metresEast)).toBeLessThan(1)
  })

  it('inverts PROJ’s metres back to the lat/lon they came from', () => {
    const { lat, lon } = fromUtm(BORNHOLM.x, BORNHOLM.y)
    expect(lat).toBeCloseTo(BORNHOLM.lat, 7)
    expect(lon).toBeCloseTo(BORNHOLM.lon, 7)
  })
})

describe('boxes', () => {
  const box = { minX: 100, minY: 200, maxX: 300, maxY: 600 }

  it('hold the points inside them, edges and corners included', () => {
    expect(boxContains(box, { x: 150, y: 400 })).toBe(true)
    expect(boxContains(box, { x: 100, y: 200 })).toBe(true)
    expect(boxContains(box, { x: 300, y: 600 })).toBe(true)
    expect(boxContains(box, { x: 300, y: 450 })).toBe(true)
  })

  it('do not hold a point just past any edge', () => {
    expect(boxContains(box, { x: 99.9, y: 400 })).toBe(false)
    expect(boxContains(box, { x: 300.1, y: 400 })).toBe(false)
    expect(boxContains(box, { x: 150, y: 199.9 })).toBe(false)
    expect(boxContains(box, { x: 150, y: 600.1 })).toBe(false)
  })

  it('meet when they overlap, or only touch along an edge or at a corner', () => {
    expect(boxesMeet(box, { minX: 250, minY: 500, maxX: 900, maxY: 900 })).toBe(true)
    expect(boxesMeet(box, { minX: 150, minY: 300, maxX: 160, maxY: 310 })).toBe(true)
    expect(boxesMeet(box, { minX: 300, minY: 0, maxX: 400, maxY: 250 })).toBe(true)
    expect(boxesMeet(box, { minX: 300, minY: 600, maxX: 400, maxY: 700 })).toBe(true)
  })

  it('do not meet when a gap lies between them on either axis', () => {
    expect(boxesMeet(box, { minX: 301, minY: 200, maxX: 400, maxY: 600 })).toBe(false)
    expect(boxesMeet(box, { minX: 0, minY: 0, maxX: 99, maxY: 900 })).toBe(false)
    expect(boxesMeet(box, { minX: 100, minY: 601, maxX: 300, maxY: 700 })).toBe(false)
    expect(boxesMeet(box, { minX: 100, minY: 0, maxX: 300, maxY: 199 })).toBe(false)
  })

  it('have their centre halfway along each axis', () => {
    expect(boxCentre(box)).toEqual({ x: 200, y: 400 })
  })

  it('can be drawn tight around a set of points', () => {
    const points = [
      { x: 5, y: -2 },
      { x: -3, y: 7 },
      { x: 1, y: 1 },
    ]
    expect(boxAround(points)).toEqual({ minX: -3, minY: -2, maxX: 5, maxY: 7 })
    expect(boxAround([{ x: 4, y: 9 }])).toEqual({ minX: 4, minY: 9, maxX: 4, maxY: 9 })
  })

  it('meet in lat/lon by the same rule, edges counting', () => {
    const area = { south: 54, west: 8, north: 58, east: 15 }
    expect(latLonBoxesMeet(area, { south: 57, west: 14, north: 59, east: 16 })).toBe(true)
    expect(latLonBoxesMeet(area, { south: 58, west: 15, north: 59, east: 16 })).toBe(true)
    expect(latLonBoxesMeet(area, { south: 58.1, west: 9, north: 59, east: 10 })).toBe(false)
    expect(latLonBoxesMeet(area, { south: 55, west: 2, north: 56, east: 7.9 })).toBe(false)
  })
})

describe('the scene origin', () => {
  it('lies near the middle of the Watch Area', () => {
    const { minX, minY, maxX, maxY } = WATCH_AREA.utm
    expect(Math.abs(SCENE_ORIGIN.x - (minX + maxX) / 2)).toBeLessThan(5_000)
    expect(Math.abs(SCENE_ORIGIN.y - (minY + maxY) / 2)).toBeLessThan(5_000)
  })

  it('makes scene coordinates relative to it', () => {
    expect(toScene(SCENE_ORIGIN.x, SCENE_ORIGIN.y)).toEqual({ x: 0, y: 0 })
    expect(toScene(SCENE_ORIGIN.x + 1_000, SCENE_ORIGIN.y - 250)).toEqual({ x: 1_000, y: -250 })
  })
})

describe('the Watch Area', () => {
  it('spans Skagerrak to Bornholm in lat/lon', () => {
    expect(WATCH_AREA.latLon).toEqual({ south: 54.4, west: 7.5, north: 58.0, east: 15.3 })
  })

  it('holds its whole lat/lon box in its metre box', () => {
    const { south, west, north, east } = WATCH_AREA.latLon
    const { minX, minY, maxX, maxY } = WATCH_AREA.utm
    for (let i = 0; i <= 20; i++) {
      const f = i / 20
      for (const [lat, lon] of [
        [south, west + f * (east - west)],
        [north, west + f * (east - west)],
        [south + f * (north - south), west],
        [south + f * (north - south), east],
      ] as const) {
        const { x, y } = toUtm(lat, lon)
        expect(x).toBeGreaterThanOrEqual(minX)
        expect(x).toBeLessThanOrEqual(maxX)
        expect(y).toBeGreaterThanOrEqual(minY)
        expect(y).toBeLessThanOrEqual(maxY)
      }
    }
  })

  it('has a metre box no bigger than the lat/lon box needs (PROJ, edges sampled)', () => {
    const { minX, minY, maxX, maxY } = WATCH_AREA.utm
    expect(minX).toBeCloseTo(402_624, -1)
    expect(minY).toBeCloseTo(6_028_027, -1)
    expect(maxX).toBeCloseTo(908_727, -1)
    expect(maxY).toBeCloseTo(6_446_084, -1)
  })

  it('tells a Vessel in Danish waters from one in the North Sea or the Baltic', () => {
    expect(isInWatchArea(55.6761, 12.5683)).toBe(true)
    expect(isInWatchArea(55.1, 14.9)).toBe(true)
    expect(isInWatchArea(56.0, 4.0)).toBe(false)
    expect(isInWatchArea(54.0, 12.0)).toBe(false)
    expect(isInWatchArea(58.5, 10.0)).toBe(false)
    expect(isInWatchArea(55.0, 16.0)).toBe(false)
  })

  it('counts a position on its edge as inside', () => {
    expect(isInWatchArea(54.4, 10.0)).toBe(true)
    expect(isInWatchArea(56.0, 15.3)).toBe(true)
    expect(isInWatchArea(58.0, 7.5)).toBe(true)
  })
})

describe('the Strait registry', () => {
  it('starts with Øresund, Storebælt, Lillebælt and Skagen', () => {
    expect(STRAITS.map((s) => [s.id, s.name])).toEqual([
      ['oresund', 'Øresund'],
      ['storebaelt', 'Storebælt'],
      ['lillebaelt', 'Lillebælt'],
      ['skagen', 'Skagen'],
    ])
  })

  it('centres each Strait on its prototype close-up', () => {
    // The prototype's close-up centres (home-repo PR 5, patches.py), in lat/lon.
    const prototype = {
      oresund: [56.03, 12.66],
      storebaelt: [55.33, 11.03],
      lillebaelt: [55.5, 9.74],
      skagen: [57.73, 10.62],
    } as const
    for (const strait of STRAITS) {
      const { lat, lon } = fromUtm(strait.centre.x, strait.centre.y)
      const [protoLat, protoLon] = prototype[strait.id as keyof typeof prototype]
      expect(lat).toBeCloseTo(protoLat, 3)
      expect(lon).toBeCloseTo(protoLon, 3)
    }
  })

  it('gives each Strait a 20 km Close-up around its centre, inside the Watch Area', () => {
    for (const { centre, extent } of STRAITS) {
      expect(extent).toEqual({
        minX: centre.x - 10_000,
        minY: centre.y - 10_000,
        maxX: centre.x + 10_000,
        maxY: centre.y + 10_000,
      })
      expect(extent.minX).toBeGreaterThan(WATCH_AREA.utm.minX)
      expect(extent.maxX).toBeLessThan(WATCH_AREA.utm.maxX)
      expect(extent.minY).toBeGreaterThan(WATCH_AREA.utm.minY)
      expect(extent.maxY).toBeLessThan(WATCH_AREA.utm.maxY)
    }
  })

  it('has no two Close-up extents that overlap or touch, so a position is in one Strait at most', () => {
    for (const [i, a] of STRAITS.entries()) {
      for (const b of STRAITS.slice(i + 1)) {
        const apart =
          a.extent.maxX < b.extent.minX ||
          b.extent.maxX < a.extent.minX ||
          a.extent.maxY < b.extent.minY ||
          b.extent.maxY < a.extent.minY
        expect(apart, `${a.id} and ${b.id}`).toBe(true)
      }
    }
  })
})

// Known-good points in UTM 32N metres, worked out by hand from the registry's centres and its
// 10 km half-side, not read back from the registry.
describe('the Strait a Vessel is in', () => {
  it('is the Strait whose Close-up extent holds its position', () => {
    // Øresund's centre, and a point 9.9 km north-east of it.
    expect(straitAt({ x: 728_031, y: 6_215_462 })).toBe('oresund')
    expect(straitAt({ x: 737_931, y: 6_225_362 })).toBe('oresund')
    expect(straitAt({ x: 628_779, y: 6_133_391 })).toBe('storebaelt')
    expect(straitAt({ x: 546_746, y: 6_150_682 })).toBe('lillebaelt')
    expect(straitAt({ x: 596_471, y: 6_399_804 })).toBe('skagen')
  })

  it('counts a position on the extent’s edge as inside', () => {
    expect(straitAt({ x: 718_031, y: 6_205_462 })).toBe('oresund')
  })

  it('is none just outside an extent, or out in the Kattegat away from every Strait', () => {
    expect(straitAt({ x: 738_032, y: 6_215_462 })).toBeNull()
    expect(straitAt({ x: 728_031, y: 6_205_461 })).toBeNull()
    expect(straitAt({ x: 640_000, y: 6_300_000 })).toBeNull()
  })
})
