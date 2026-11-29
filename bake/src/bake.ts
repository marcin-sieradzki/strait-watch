/**
 * The land bake (ADR 0012): OSM land polygons in, one Land Shape file per land file spec out: the
 * land inside the spec's extent, projected to UTM 32N, clipped, unioned, simplified and
 * triangulated (land-mesh.ts). Deterministic: the same sources and specs give the same bytes.
 */
import {
  SCENE_ORIGIN,
  encodeLandShape,
  fromUtm,
  toUtm,
  type LatLonBox,
  type UtmBox,
} from '@strait-watch/ais'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { landMesh } from './land-mesh.ts'
import { loadLandPolygons, type Download, type Polygon } from './sources.ts'

/** One file the bake writes. */
export type LandFileSpec = {
  /** Written as `<name>.bin`. */
  name: string
  /** The square of UTM 32N metres the file covers. */
  extent: UtmBox
  /** How far, in metres, the simplified coast may stray from the land polygons. */
  tolerance: number
}

/** About 25 MB in all, the most ADR 0010 lets the repo carry before land files move to R2. */
export const SIZE_LIMIT_BYTES = 25 * 1024 * 1024

export type BakeResult = { files: { name: string; path: string; bytes: number }[] }

export async function bake(options: {
  files: LandFileSpec[]
  cacheDir: string
  outDir: string
  download: Download
  log: (line: string) => void
  limitBytes?: number
}): Promise<BakeResult> {
  const { files, cacheDir, outDir, download, log, limitBytes = SIZE_LIMIT_BYTES } = options
  const outputs: { name: string; path: string; bytes: Uint8Array }[] = []
  for (const spec of files) {
    const box = latLonBoxOf(spec.extent)
    const polygons = (await loadLandPolygons(cacheDir, box, download)).map(projectPolygon)
    const { vertices, triangles } = landMesh(polygons, spec.extent, spec.tolerance)
    const raw = encodeLandShape({ origin: SCENE_ORIGIN, extent: spec.extent, vertices, triangles })
    outputs.push({ name: spec.name, path: join(outDir, `${spec.name}.bin`), bytes: gzip(raw) })
  }

  let total = 0
  for (const { path, bytes } of outputs) {
    total += bytes.length
    log(`${path}  ${formatSize(bytes.length)}`)
  }
  log(`total  ${formatSize(total)} of ${formatSize(limitBytes)}`)
  if (total > limitBytes) {
    throw new Error(
      `Land files total ${formatSize(total)}, over the ${formatSize(limitBytes)} limit (ADR 0010): nothing written. Time to move them to R2.`,
    )
  }
  mkdirSync(outDir, { recursive: true })
  for (const { path, bytes } of outputs) writeFileSync(path, bytes)
  return { files: outputs.map(({ name, path, bytes }) => ({ name, path, bytes: bytes.length })) }
}

/** The lat/lon box holding a UTM box, sampled along its edges, with a little margin. */
function latLonBoxOf(extent: UtmBox): LatLonBox {
  const box = { south: Infinity, west: Infinity, north: -Infinity, east: -Infinity }
  for (let i = 0; i <= 64; i++) {
    const f = i / 64
    const x = extent.minX + f * (extent.maxX - extent.minX)
    const y = extent.minY + f * (extent.maxY - extent.minY)
    for (const [px, py] of [
      [x, extent.minY],
      [x, extent.maxY],
      [extent.minX, y],
      [extent.maxX, y],
    ] as const) {
      const { lat, lon } = fromUtm(px, py)
      box.south = Math.min(box.south, lat)
      box.north = Math.max(box.north, lat)
      box.west = Math.min(box.west, lon)
      box.east = Math.max(box.east, lon)
    }
  }
  const margin = 0.01
  return {
    south: box.south - margin,
    west: box.west - margin,
    north: box.north + margin,
    east: box.east + margin,
  }
}

/**
 * The longest a ring's edge may be, in degrees, before it is broken up to be projected. A straight
 * edge in lon/lat is curved in UTM: osmdata splits its land polygons along whole parallels and
 * meridians, and one piece's long straight edge along a parallel would otherwise project to a
 * chord about 100 m off its neighbour's, leaving a seam of sea between them.
 */
const MAX_EDGE_DEGREES = 0.001

function projectPolygon(polygon: Polygon): Polygon {
  return polygon.map(projectRing)
}

/** Projects a closed ring of lon/lat pairs to UTM, breaking up long edges so they follow the curve. */
function projectRing(ring: Float64Array): Float64Array {
  const n = ring.length / 2
  const out: number[] = []
  for (let k = 0; k < n; k++) {
    const lon = ring[k * 2]!
    const lat = ring[k * 2 + 1]!
    const nextLon = ring[((k + 1) % n) * 2]!
    const nextLat = ring[((k + 1) % n) * 2 + 1]!
    const steps = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(nextLon - lon), Math.abs(nextLat - lat)) / MAX_EDGE_DEGREES),
    )
    for (let s = 0; s < steps; s++) {
      const f = s / steps
      const { x, y } = toUtm(lat + f * (nextLat - lat), lon + f * (nextLon - lon))
      out.push(x, y)
    }
  }
  return Float64Array.from(out)
}

/** gzip at its best, with the header's OS byte fixed so every platform writes the same bytes. */
function gzip(raw: Uint8Array): Uint8Array {
  const out = gzipSync(raw, { level: 9 })
  out[9] = 3
  return out
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`
}
