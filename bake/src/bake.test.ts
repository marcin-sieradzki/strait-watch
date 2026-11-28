import { decodeTerrain, fromUtm, toUtm, type UtmBox } from '@strait-watch/ais'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bake, type TerrainFileSpec } from './bake.ts'
import { writeDemTiles, writeLandPolygons } from './test-sources.ts'

// A 20 km square on Zealand's latitude. Land is everything west of the square's centre meridian;
// the DEM rises northwards everywhere, sea included, so only the polygon can tell land from sea.
// North of SOFT_COAST the DEM reads below sea level on land too, as Terrarium does near coasts.
const EXTENT: UtmBox = { minX: 690_000, minY: 6_190_000, maxX: 710_000, maxY: 6_210_000 }
const CENTRE = fromUtm(700_000, 6_200_000)
const COAST_LON = CENTRE.lon
const SOFT_COAST = CENTRE.lat + 0.05
const SOUTH = fromUtm(700_000, EXTENT.minY).lat
const demHeight = (lat: number) => (lat > SOFT_COAST ? -3 : 5 + (lat - SOUTH) * 1_000)

const FILE: TerrainFileSpec = {
  name: 'overview',
  extent: EXTENT,
  spacing: 690,
  demZoom: 9,
  exaggeration: 12,
  maxExtra: 1,
}

let root: string
let cacheDir: string
const noNetwork = async (url: string) => {
  throw new Error(`no network in tests, asked for ${url}`)
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'bake-test-'))
  cacheDir = join(root, 'cache')
  writeDemTiles(cacheDir, 9, { south: 55.6, west: 11.6, north: 56.1, east: 12.2 }, demHeight)
  writeLandPolygons(cacheDir, [
    [
      [10, 54],
      [COAST_LON, 54],
      [COAST_LON, 57],
      [10, 57],
    ],
  ])
})

afterAll(() => rmSync(root, { recursive: true, force: true }))

async function bakeInto(dir: string, options: { limitBytes?: number; log?: string[] } = {}) {
  const outDir = join(root, dir)
  const result = await bake({
    files: [FILE],
    cacheDir,
    outDir,
    download: noNetwork,
    limitBytes: options.limitBytes,
    log: (line) => options.log?.push(line),
  })
  return { outDir, result }
}

describe('the bake', () => {
  it('writes a file whose header the web app’s decoder reads back', async () => {
    const { outDir } = await bakeInto('header')
    const cloud = await decodeTerrain(readFileSync(join(outDir, 'overview.bin')))
    expect(cloud.header.version).toBe(1)
    expect(cloud.header.extent).toEqual(EXTENT)
    expect(cloud.header.spacing).toBe(690)
    expect(cloud.header.origin).toEqual({ x: 656_000, y: 6_237_000 })
    expect(cloud.positions.length).toBe(cloud.header.count * 3)
  })

  it('puts every point inside the extent and none on the sea side of the polygon', async () => {
    const { outDir } = await bakeInto('land')
    const { header, positions } = await decodeTerrain(readFileSync(join(outDir, 'overview.bin')))
    // Half of a 20 km square at one point per 690 m cell, give or take the steep-face extras.
    expect(header.count).toBeGreaterThan((0.85 * (10_000 * 20_000)) / 690 ** 2)
    expect(header.count).toBeLessThan((1.3 * (10_000 * 20_000)) / 690 ** 2)
    for (let i = 0; i < header.count; i++) {
      const x = positions[i * 3]! + header.origin.x
      const y = positions[i * 3 + 1]! + header.origin.y
      expect(x).toBeGreaterThanOrEqual(EXTENT.minX - 1)
      expect(x).toBeLessThanOrEqual(EXTENT.maxX + 1)
      expect(y).toBeGreaterThanOrEqual(EXTENT.minY - 1)
      expect(y).toBeLessThanOrEqual(EXTENT.maxY + 1)
      // 16-bit positions over 20 km are good to a third of a metre: about 5e-6 degrees.
      expect(fromUtm(x, y).lon).toBeLessThan(COAST_LON + 1e-5)
    }
  })

  it('takes heights from the DEM, and keeps land the DEM puts under the sea just above it', async () => {
    const { outDir } = await bakeInto('heights')
    const { header, positions } = await decodeTerrain(readFileSync(join(outDir, 'overview.bin')))
    const dry: { height: number; dem: number }[] = []
    const soft: number[] = []
    for (let i = 0; i < header.count; i++) {
      const { lat } = fromUtm(
        positions[i * 3]! + header.origin.x,
        positions[i * 3 + 1]! + header.origin.y,
      )
      const height = positions[i * 3 + 2]!
      if (lat < SOFT_COAST - 0.01) dry.push({ height, dem: demHeight(lat) })
      else if (lat > SOFT_COAST + 0.01) soft.push(height)
    }
    expect(dry.length).toBeGreaterThan(100)
    for (const { height, dem } of dry) expect(height).toBeCloseTo(dem, 0)
    expect(soft.length).toBeGreaterThan(20)
    for (const height of soft) {
      expect(height).toBeGreaterThan(0)
      expect(height).toBeLessThan(2)
    }
  })

  it('writes byte-identical files when run again without changes', async () => {
    const first = await bakeInto('first')
    const second = await bakeInto('second')
    expect(readFileSync(join(second.outDir, 'overview.bin'))).toEqual(
      readFileSync(join(first.outDir, 'overview.bin')),
    )
  })

  it('prints the size of every file it writes', async () => {
    const log: string[] = []
    const { outDir, result } = await bakeInto('sizes', { log })
    const bytes = readFileSync(join(outDir, 'overview.bin')).length
    expect(result.files).toEqual([{ name: 'overview', path: join(outDir, 'overview.bin'), bytes }])
    expect(log.some((line) => line.includes('overview.bin') && line.includes('KB'))).toBe(true)
  })

  it('fails, writing nothing, when the files pass the size limit', async () => {
    const outDir = join(root, 'over')
    await expect(
      bake({
        files: [FILE],
        cacheDir,
        outDir,
        download: noNetwork,
        limitBytes: 1_000,
        log: () => {},
      }),
    ).rejects.toThrow(/limit/)
    expect(() => readdirSync(outDir)).toThrow('ENOENT')
  })
})

// A Close-up in miniature on 56°N, where osmdata splits its land polygons: the land is two pieces
// meeting along the parallel, the south piece's edge one long degree-wide line and the north
// piece's broken at every quarter degree, as osmdata's pieces are. Projected, a parallel curves
// about 100 m away from a straight chord of it. The DEM tiles meet inside the square too. The
// pieces either meet exactly or, as osmdata's real ones do, overlap by 0.0005° (about 55 m) each.
describe.each([
  { pieces: 'meeting exactly', overlap: 0 },
  { pieces: 'overlapping', overlap: 0.0005 },
])(
  'a Close-up across a split in the land polygons ($pieces) and a DEM tile edge',
  ({ overlap }) => {
    const ZOOM = 13
    // A zoom-13 tile edge: the square straddles it.
    const TILE_EDGE_LON = (4380 / 2 ** ZOOM) * 360 - 180
    const centre = toUtm(56, TILE_EDGE_LON)
    const SPACING = 21
    const extent: UtmBox = {
      minX: Math.round(centre.x) - 1_000,
      minY: Math.round(centre.y) - 1_000,
      maxX: Math.round(centre.x) + 1_000,
      maxY: Math.round(centre.y) + 1_000,
    }
    const height = (lon: number) => 10 + (lon - 12) * 100
    let splitRoot: string

    beforeAll(() => {
      splitRoot = mkdtempSync(join(tmpdir(), 'bake-split-'))
      writeDemTiles(
        join(splitRoot, 'cache'),
        ZOOM,
        { south: 55.9, west: 12.3, north: 56.1, east: 12.7 },
        (_lat, lon) => height(lon),
      )
      writeLandPolygons(join(splitRoot, 'cache'), [
        [
          [12, 55],
          [13, 55],
          [13, 56 + overlap],
          [12, 56 + overlap],
        ],
        [
          [12, 56 - overlap],
          [12.25, 56 - overlap],
          [12.5, 56 - overlap],
          [12.75, 56 - overlap],
          [13, 56 - overlap],
          [13, 57],
          [12, 57],
        ],
      ])
    })

    afterAll(() => rmSync(splitRoot, { recursive: true, force: true }))

    it('puts a bead on every grid node of all-land ground, with no seam where the pieces meet', async () => {
      const outDir = join(splitRoot, 'out')
      await bake({
        files: [
          {
            name: 'closeup-split',
            extent,
            spacing: SPACING,
            demZoom: ZOOM,
            exaggeration: 8,
            maxExtra: 4,
          },
        ],
        cacheDir: join(splitRoot, 'cache'),
        outDir,
        download: noNetwork,
        log: () => {},
      })
      const { header, positions } = await decodeTerrain(
        readFileSync(join(outDir, 'closeup-split.bin')),
      )
      const nodes = Math.floor(2_000 / SPACING) ** 2
      expect(header.count).toBe(nodes)
      // Heights carry on across the DEM tile edge.
      for (let i = 0; i < header.count; i++) {
        const { lon } = fromUtm(
          positions[i * 3]! + header.origin.x,
          positions[i * 3 + 1]! + header.origin.y,
        )
        expect(positions[i * 3 + 2]!).toBeCloseTo(height(lon), 0)
      }
    })
  },
)
