import {
  SCENE_ORIGIN,
  WATCH_AREA,
  decodeLandShape,
  encodeLandShape,
  type LandShape,
} from '@strait-watch/ais'
import { describe, expect, it } from 'vitest'
import { closeUpLandUrl, coastGlow, landPositions, loadLand, overviewEdgeFade } from './land.ts'

const EXTENT = {
  minX: SCENE_ORIGIN.x,
  minY: SCENE_ORIGIN.y,
  maxX: SCENE_ORIGIN.x + 10_000,
  maxY: SCENE_ORIGIN.y + 10_000,
}

/** A Land Shape file of the given triangles, vertices in metres north-east of the scene origin. */
function file(vertices: number[], triangles: number[]): Uint8Array {
  return encodeLandShape({
    origin: SCENE_ORIGIN,
    extent: EXTENT,
    vertices: Float64Array.from(vertices, (v, i) => v + (i % 2 ? SCENE_ORIGIN.y : SCENE_ORIGIN.x)),
    triangles: Uint32Array.from(triangles),
  })
}

// An island shaped like a diamond, its corners 2 km from its centre at (5 km, 5 km): two triangles
// sharing the north-south diagonal.
const DIAMOND = file([5_000, 3_000, 7_000, 5_000, 5_000, 7_000, 3_000, 5_000], [0, 1, 2, 0, 2, 3])

const fetchOf = (response: Response) => async () => response

describe('the land files', () => {
  it('fetches a Strait’s Close-up from the file the bake names after it', () => {
    expect(closeUpLandUrl('oresund')).toBe('/land/closeup-oresund.bin')
  })
})

describe('loading the land', () => {
  it('decodes the file the bake wrote', async () => {
    const land = await loadLand('/land/overview.bin', {
      fetch: fetchOf(new Response(DIAMOND as Uint8Array<ArrayBuffer>)),
    })
    expect(land?.triangles).toHaveLength(6)
    expect(land?.header.extent).toEqual(EXTENT)
  })

  it('gives no land, so the scene draws sea only, while the file is not baked yet', async () => {
    const land = await loadLand('/land/overview.bin', {
      fetch: fetchOf(new Response('Not found', { status: 404 })),
    })
    expect(land).toBeNull()
  })

  it('fails on any other answer', async () => {
    await expect(
      loadLand('/land/overview.bin', { fetch: fetchOf(new Response('', { status: 500 })) }),
    ).rejects.toThrow('500')
  })
})

describe('the land in scene space', () => {
  it('lays each vertex on the sea, x east and z south of the scene origin', async () => {
    const positions = landPositions(await decodeLandShape(DIAMOND))
    expect(Array.from(positions).map((v) => Math.round(v) + 0)).toEqual([
      5_000, 0, -3_000, 7_000, 0, -5_000, 5_000, 0, -7_000, 3_000, 0, -5_000,
    ])
  })
})

describe('the coast glow', () => {
  async function glowOf(shape: Uint8Array, width: number) {
    const land: LandShape = await decodeLandShape(shape)
    return coastGlow(land, width)
  }

  it('runs a ribbon out to sea along every coast edge, and none along an edge inside the land', async () => {
    const glow = await glowOf(DIAMOND, 100)
    // Four coast edges, two triangles each; the shared diagonal is inside the land.
    expect(glow.positions).toHaveLength(4 * 6 * 3)
    expect(glow.strength).toHaveLength(4 * 6)
    // Scene space: x east, z south, both from the scene origin. Measured as this diamond is, the
    // coast lies 2 km from its centre, and 100 m out from an edge at 45° is 100·√2 further.
    const corners = new Set<string>()
    for (let v = 0; v < glow.strength.length; v++) {
      const x = glow.positions[v * 3]!
      const z = glow.positions[v * 3 + 2]!
      const fromCentre = Math.abs(x - 5_000) + Math.abs(-z - 5_000)
      corners.add(`${glow.strength[v]} at ${Math.round(fromCentre)}`)
    }
    expect([...corners].sort()).toEqual(['0 at 2141', '1 at 2000'])
  })

  it('lies on the sea, under nothing but the land', async () => {
    const glow = await glowOf(DIAMOND, 100)
    for (let v = 0; v < glow.strength.length; v++) expect(glow.positions[v * 3 + 1]).toBe(0)
  })

  it('leaves out the straight cuts where the land meets the file’s edge', async () => {
    // Land filling the south-west corner up to a diagonal coast: its west and south edges are cuts.
    const corner = file([0, 0, 4_000, 0, 0, 4_000], [0, 1, 2])
    const glow = await glowOf(corner, 100)
    expect(glow.strength).toHaveLength(6)
  })
})

describe('the Overview land’s edge fade', () => {
  const grown = (by: number) => {
    const { minX, minY, maxX, maxY } = WATCH_AREA.utm
    return { minX: minX - by, minY: minY - by, maxX: maxX + by, maxY: maxY + by }
  }

  it('fades a file reaching 150 km past the Watch Area out across most of that margin', () => {
    const fade = overviewEdgeFade(grown(150_000))
    expect(fade).toBeGreaterThanOrEqual(120_000)
    // The land stays whole up to the Watch Area itself.
    expect(fade).toBeLessThanOrEqual(150_000)
  })

  it('goes by the narrowest side of the margin', () => {
    const extent = { ...grown(150_000), maxY: WATCH_AREA.utm.maxY + 60_000 }
    expect(overviewEdgeFade(extent)).toBeLessThanOrEqual(60_000)
  })

  it('keeps a short fade for a file no larger than the Watch Area', () => {
    expect(overviewEdgeFade(WATCH_AREA.utm)).toBe(22_000)
  })
})
