import { describe, expect, it } from 'vitest'
import {
  EPSG,
  SCENE_ORIGIN,
  STRAITS,
  WATCH_AREA,
  fromUtm,
  isInWatchArea,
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
})
