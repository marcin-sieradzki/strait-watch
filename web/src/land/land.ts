import {
  WATCH_AREA,
  closeUpFileName,
  decodeLandShape,
  type LandShape,
  type StraitId,
  type UtmBox,
  toScene,
} from '@strait-watch/ais'
import { writeSeaLevel } from '../scene/space.ts'

/** The Overview's Land Shape file, as the bake writes it (`bake/src/land-files.ts`). */
export const OVERVIEW_LAND_URL = '/land/overview.bin'

/** The shortest fade the Overview's land gets towards its file's edge, as in the prototype. */
const MIN_OVERVIEW_EDGE_FADE = 22_000
/** The share of the margin past the Watch Area the Overview's land fades out over. */
const OVERVIEW_FADE_SHARE = 0.9

/**
 * How many metres the Overview's land fades out over towards the edge of its file (`extent`): most
 * of the margin the bake leaves past the Watch Area, so the land stays whole over the Watch Area
 * and melts into the sea well before the file's straight cut. Never under 22 km, for a file that
 * reaches no further than the Watch Area.
 */
export function overviewEdgeFade(extent: UtmBox): number {
  const area = WATCH_AREA.utm
  const margin = Math.min(
    area.minX - extent.minX,
    area.minY - extent.minY,
    extent.maxX - area.maxX,
    extent.maxY - area.maxY,
  )
  return Math.max(MIN_OVERVIEW_EDGE_FADE, margin * OVERVIEW_FADE_SHARE)
}

/** A Strait's Close-up Land Shape file, as the bake names it. */
export function closeUpLandUrl(strait: StraitId): string {
  return `/land/${closeUpFileName(strait)}.bin`
}

/**
 * Downloads and decodes a Land Shape file. Null when the server has no such file, as before the
 * land is first baked: the scene then draws the sea alone. Any other failure throws.
 */
export async function loadLand(
  url: string,
  options: {
    fetch?: (url: string, init?: RequestInit) => Promise<Response>
    signal?: AbortSignal
  } = {},
): Promise<LandShape | null> {
  const { fetch: get = fetch, signal } = options
  const response = await get(url, { signal })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return decodeLandShape(await response.arrayBuffer())
}

/**
 * The land's vertices in scene space (scene/space.ts): x, y, z per vertex, x east and z south of
 * the scene origin, all on the sea (y 0). The file's own origin need not be the scene's.
 */
export function landPositions(land: LandShape): Float32Array {
  const { positions: p, header } = land
  const shift = toScene(header.origin.x, header.origin.y)
  const out = new Float32Array((p.length / 2) * 3)
  for (let i = 0; i < p.length / 2; i++) {
    writeSeaLevel(out, i * 3, p[i * 2]! + shift.x, p[i * 2 + 1]! + shift.y)
  }
  return out
}

/** The coast glow's ribbons, as `coastGlow` lays them out. */
export type CoastGlow = {
  /** Scene-space x, y, z per vertex (scene/space.ts), two triangles per coast edge. */
  positions: Float32Array
  /** 1 on the coast, fading to 0 at the ribbon's seaward edge. */
  strength: Float32Array
}

/**
 * A ribbon `width` metres wide along every coast edge of the land, running out to sea, for the
 * soft glow that parts land from sea. A coast edge is a triangle edge no other triangle shares.
 * Edges that run exactly east-west or north-south are the straight cuts where the land meets the
 * file's extent (or where the bake joined its tiles), not coast, and get no glow.
 */
export function coastGlow(land: LandShape, width: number): CoastGlow {
  const { positions: p, triangles, header } = land
  const shift = toScene(header.origin.x, header.origin.y)
  // Each edge by its two vertices, lower index first: how many triangles use it, and the vertex
  // opposite it in the last one that did (the side the land lies on).
  const uses = new Map<number, { count: number; a: number; b: number; opposite: number }>()
  const count = p.length / 2
  for (let t = 0; t < triangles.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = triangles[t + k]!
      const b = triangles[t + ((k + 1) % 3)]!
      const opposite = triangles[t + ((k + 2) % 3)]!
      const key = Math.min(a, b) * count + Math.max(a, b)
      const edge = uses.get(key)
      if (edge) edge.count++
      else uses.set(key, { count: 1, a, b, opposite })
    }
  }

  const positions: number[] = []
  const strength: number[] = []
  for (const { count: used, a, b, opposite } of uses.values()) {
    if (used !== 1) continue
    const ax = p[a * 2]!
    const ay = p[a * 2 + 1]!
    const bx = p[b * 2]!
    const by = p[b * 2 + 1]!
    if (ax === bx || ay === by) continue
    const length = Math.hypot(bx - ax, by - ay)
    let nx = (by - ay) / length
    let ny = -(bx - ax) / length
    // Point the normal away from the land.
    if ((p[opposite * 2]! - ax) * nx + (p[opposite * 2 + 1]! - ay) * ny > 0) {
      nx = -nx
      ny = -ny
    }
    const ox = nx * width
    const oy = ny * width
    // East and north from the file's origin.
    const corners: [number, number, number][] = [
      [ax, ay, 1],
      [bx, by, 1],
      [bx + ox, by + oy, 0],
      [ax, ay, 1],
      [bx + ox, by + oy, 0],
      [ax + ox, ay + oy, 0],
    ]
    for (const [x, y, s] of corners) {
      writeSeaLevel(positions, positions.length, x + shift.x, y + shift.y)
      strength.push(s)
    }
  }
  return { positions: Float32Array.from(positions), strength: Float32Array.from(strength) }
}
