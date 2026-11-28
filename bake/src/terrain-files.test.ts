import { STRAITS, WATCH_AREA, decodeTerrain, fromUtm, type Strait } from '@strait-watch/ais'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bake } from './bake.ts'
import { TERRAIN_FILES, closeUpFile } from './terrain-files.ts'
import { writeDemTiles, writeLandPolygons } from './test-sources.ts'

describe('the terrain files', () => {
  it('bakes the Overview, the phone Overview and one Close-up for every Strait in the registry', () => {
    expect(TERRAIN_FILES.map((file) => file.name)).toEqual([
      'overview',
      'overview-phone',
      'closeup-oresund',
      'closeup-storebaelt',
      'closeup-lillebaelt',
      'closeup-skagen',
    ])
  })

  it('bakes the phone Overview over the whole Watch Area at about a quarter of the points', () => {
    const phone = TERRAIN_FILES.find(({ name }) => name === 'overview-phone')
    expect(phone?.extent).toEqual(WATCH_AREA.utm)
    // Twice the Overview's 690 m spacing each way: a quarter of the grid nodes.
    expect(phone?.spacing).toBe(1_380)
    expect(phone?.exaggeration).toBe(12)
  })

  it('bakes each Close-up over its Strait’s extent from the registry, at about 21 m', () => {
    for (const strait of STRAITS) {
      const file = TERRAIN_FILES.find(({ name }) => name === `closeup-${strait.id}`)
      expect(file?.extent).toEqual(strait.extent)
      expect(file?.spacing).toBe(21)
    }
  })
})

// A 2 km Strait on Zealand's latitude, land west of its centre meridian: a Close-up in miniature,
// baked from zoom 13 DEM tiles as the real ones are.
const STRAIT: Strait = {
  id: 'oresund',
  name: 'Øresund',
  centre: { x: 700_000, y: 6_200_000 },
  extent: { minX: 699_000, minY: 6_199_000, maxX: 701_000, maxY: 6_201_000 },
  closeUpDistance: 6_000,
}
const COAST_LON = fromUtm(700_000, 6_200_000).lon

let root: string
const noNetwork = async (url: string) => {
  throw new Error(`no network in tests, asked for ${url}`)
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'bake-close-up-'))
  const { lat, lon } = fromUtm(700_000, 6_200_000)
  writeDemTiles(
    join(root, 'cache'),
    13,
    { south: lat - 0.03, west: lon - 0.05, north: lat + 0.03, east: lon + 0.05 },
    () => 12,
  )
  writeLandPolygons(join(root, 'cache'), [
    [
      [10, 54],
      [COAST_LON, 54],
      [COAST_LON, 57],
      [10, 57],
    ],
  ])
})

afterAll(() => rmSync(root, { recursive: true, force: true }))

describe('a Close-up', () => {
  it('bakes its Strait’s land at about 21 m, inside the extent, with the DEM’s heights', async () => {
    const outDir = join(root, 'out')
    await bake({
      files: [closeUpFile(STRAIT)],
      cacheDir: join(root, 'cache'),
      outDir,
      download: noNetwork,
      log: () => {},
    })
    const { header, positions } = await decodeTerrain(
      readFileSync(join(outDir, 'closeup-oresund.bin')),
    )
    expect(header.extent).toEqual(STRAIT.extent)
    expect(header.spacing).toBe(21)
    // Half of a 2 km square at one point per 21 m cell.
    const half = (1_000 * 2_000) / 21 ** 2
    expect(header.count).toBeGreaterThan(0.85 * half)
    expect(header.count).toBeLessThan(1.15 * half)
    for (let i = 0; i < header.count; i++) {
      const x = positions[i * 3]! + header.origin.x
      const y = positions[i * 3 + 1]! + header.origin.y
      expect(x).toBeGreaterThanOrEqual(STRAIT.extent.minX - 0.1)
      expect(x).toBeLessThanOrEqual(STRAIT.extent.maxX + 0.1)
      expect(y).toBeGreaterThanOrEqual(STRAIT.extent.minY - 0.1)
      expect(y).toBeLessThanOrEqual(STRAIT.extent.maxY + 0.1)
      expect(fromUtm(x, y).lon).toBeLessThan(COAST_LON + 1e-6)
      expect(positions[i * 3 + 2]).toBeCloseTo(12, 0)
    }
  })
})
