import { decodeLandShape, fromUtm, toUtm, type LandShape, type UtmBox } from '@strait-watch/ais'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bake, type LandFileSpec } from './bake.ts'
import { writeLandPolygons, type Ring } from './test-sources.ts'

const noNetwork = async (url: string) => {
  throw new Error(`no network in tests, asked for ${url}`)
}

/** The lon/lat ring of a UTM box's corners. */
function lonLatBox(box: UtmBox): Ring {
  return [
    [box.minX, box.minY],
    [box.maxX, box.minY],
    [box.maxX, box.maxY],
    [box.minX, box.maxY],
  ].map(([x, y]) => {
    const { lat, lon } = fromUtm(x!, y!)
    return [lon, lat]
  })
}

/** The land a decoded file covers, in square metres. */
function areaOf({ positions, triangles }: LandShape): number {
  let area = 0
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t]! * 2, triangles[t + 1]! * 2, triangles[t + 2]! * 2]
    area += Math.abs(
      (positions[b]! - positions[a]!) * (positions[c + 1]! - positions[a + 1]!) -
        (positions[c]! - positions[a]!) * (positions[b + 1]! - positions[a + 1]!),
    )
  }
  return area / 2
}

/** Whether a UTM point lies inside one of a decoded file's triangles. */
function covers({ header, positions, triangles }: LandShape, x: number, y: number): boolean {
  const px = x - header.origin.x
  const py = y - header.origin.y
  const side = (a: number, b: number) =>
    (positions[b]! - positions[a]!) * (py - positions[a + 1]!) -
    (positions[b + 1]! - positions[a + 1]!) * (px - positions[a]!)
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t]! * 2, triangles[t + 1]! * 2, triangles[t + 2]! * 2]
    const s = [side(a, b), side(b, c), side(c, a)]
    if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) return true
  }
  return false
}

// A 20 km square on Zealand's latitude. Land is everything west of the square's centre meridian,
// but for a 2 km lake (a hole in the land polygon) 5 km west of it.
const EXTENT: UtmBox = { minX: 690_000, minY: 6_190_000, maxX: 710_000, maxY: 6_210_000 }
const COAST_LON = fromUtm(700_000, 6_200_000).lon
const LAKE: UtmBox = { minX: 694_000, minY: 6_199_000, maxX: 696_000, maxY: 6_201_000 }
const FILE: LandFileSpec = { name: 'overview', extent: EXTENT, tolerance: 150 }

let root: string
let cacheDir: string

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'bake-test-'))
  cacheDir = join(root, 'cache')
  writeLandPolygons(cacheDir, [
    [
      [
        [10, 54],
        [COAST_LON, 54],
        [COAST_LON, 57],
        [10, 57],
      ],
      lonLatBox(LAKE),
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
  const shape = await decodeLandShape(readFileSync(join(outDir, 'overview.bin')))
  return { outDir, result, shape }
}

describe('the bake', () => {
  it('writes a Land Shape file over the spec’s extent, around the scene origin', async () => {
    const { shape } = await bakeInto('header')
    expect(shape.header.extent).toEqual(EXTENT)
    expect(shape.header.origin).toEqual({ x: 656_000, y: 6_237_000 })
    expect(shape.triangles.length).toBeGreaterThan(0)
  })

  it('covers the land inside the extent, less the lake, and no more', async () => {
    const { shape } = await bakeInto('area')
    // Half the 20 km square, less the 2 km lake; the straight coast simplifies to almost nothing.
    expect(Math.abs(areaOf(shape) - (10_000 * 20_000 - 2_000 * 2_000))).toBeLessThan(1_000_000)
    const { origin } = shape.header
    for (let i = 0; i < shape.positions.length; i += 2) {
      const x = shape.positions[i]! + origin.x
      const y = shape.positions[i + 1]! + origin.y
      expect(x).toBeGreaterThanOrEqual(EXTENT.minX - 1)
      expect(x).toBeLessThanOrEqual(EXTENT.maxX + 1)
      expect(y).toBeGreaterThanOrEqual(EXTENT.minY - 1)
      expect(y).toBeLessThanOrEqual(EXTENT.maxY + 1)
    }
    expect(covers(shape, 692_000, 6_195_000)).toBe(true)
    expect(covers(shape, 705_000, 6_195_000)).toBe(false)
  })

  it('keeps a lake inside the land as water', async () => {
    const { shape } = await bakeInto('lake')
    expect(covers(shape, 695_000, 6_200_000)).toBe(false)
    expect(covers(shape, 695_000, 6_202_000)).toBe(true)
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
        limitBytes: 100,
        log: () => {},
      }),
    ).rejects.toThrow(/limit/)
    expect(() => readdirSync(outDir)).toThrow('ENOENT')
  })
})

// A Close-up in miniature on 56°N, where osmdata splits its land polygons: the land is two pieces
// meeting along the parallel, the south piece's edge one long degree-wide line and the north
// piece's broken at every quarter degree, as osmdata's pieces are. Projected, a parallel curves
// about 100 m away from a straight chord of it. The pieces either meet exactly or, as osmdata's
// real ones do, overlap by 0.0005° (about 55 m) each way. The square is 5 km, wide enough that
// the bake works it in more than one piece.
describe.each([
  { pieces: 'meeting exactly', overlap: 0 },
  { pieces: 'overlapping', overlap: 0.0005 },
])('a Close-up across a split in the land polygons ($pieces)', ({ overlap }) => {
  const centre = toUtm(56, 12.5)
  const extent: UtmBox = {
    minX: Math.round(centre.x) - 2_500,
    minY: Math.round(centre.y) - 2_500,
    maxX: Math.round(centre.x) + 2_500,
    maxY: Math.round(centre.y) + 2_500,
  }
  let splitRoot: string

  beforeAll(() => {
    splitRoot = mkdtempSync(join(tmpdir(), 'bake-split-'))
    writeLandPolygons(join(splitRoot, 'cache'), [
      [
        [
          [12, 55],
          [13, 55],
          [13, 56 + overlap],
          [12, 56 + overlap],
        ],
      ],
      [
        [
          [12, 56 - overlap],
          [12.25, 56 - overlap],
          [12.5, 56 - overlap],
          [12.75, 56 - overlap],
          [13, 56 - overlap],
          [13, 57],
          [12, 57],
        ],
      ],
    ])
  })

  afterAll(() => rmSync(splitRoot, { recursive: true, force: true }))

  it('covers the all-land square once, with no seam and nothing counted twice', async () => {
    const outDir = join(splitRoot, 'out')
    await bake({
      files: [{ name: 'closeup-split', extent, tolerance: 5 }],
      cacheDir: join(splitRoot, 'cache'),
      outDir,
      download: noNetwork,
      log: () => {},
    })
    const shape = await decodeLandShape(readFileSync(join(outDir, 'closeup-split.bin')))
    expect(Math.abs(areaOf(shape) - 5_000 * 5_000)).toBeLessThan(5_000)
    // Along the split, every 20 m.
    for (let x = extent.minX + 10; x < extent.maxX; x += 20) {
      const { y } = toUtm(56, fromUtm(x, centre.y).lon)
      expect(covers(shape, x, y), `${x}`).toBe(true)
    }
    // Everywhere else, every 50 m: no seam anywhere.
    const sea: string[] = []
    for (let y = extent.minY + 25; y < extent.maxY; y += 50) {
      for (let x = extent.minX + 25; x < extent.maxX; x += 50) {
        if (!covers(shape, x, y)) sea.push(`${x}, ${y}`)
      }
    }
    expect(sea).toEqual([])
  })
})
