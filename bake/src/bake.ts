/**
 * The terrain bake (ADR 0004): DEM heights and OSM land polygons in, one compact point-cloud file
 * per terrain file spec out. Deterministic: the same sources and specs give the same bytes.
 */
import { SCENE_ORIGIN, encodeTerrain, fromUtm, toUtm, type UtmBox } from '@strait-watch/ais'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { indexLand } from './land.ts'
import { loadDem, loadLandPolygons, type Download, type LatLonBox } from './sources.ts'

/** One file the bake writes. */
export type TerrainFileSpec = {
  /** Written as `<name>.bin`. */
  name: string
  /** The square of UTM 32N metres the file covers. */
  extent: UtmBox
  /** Metres between sample points. */
  spacing: number
  /** The Terrarium zoom level its heights come from. */
  demZoom: number
  /** The vertical exaggeration the web app draws it with, which decides where faces are steep. */
  exaggeration: number
  /** At most this many extra points on a steep face, to close the gaps between beads there. */
  maxExtra: number
}

/** About 25 MB in all, the most ADR 0010 lets the repo carry before terrain moves to R2. */
export const SIZE_LIMIT_BYTES = 25 * 1024 * 1024

/** The lowest a land point is drawn: land the DEM puts at or under the sea sits just above it. */
const LAND_FLOOR = 0.5
/** How far a point strays from its grid node, as a share of the spacing (the prototype's). */
const JITTER = 0.28

export type BakeResult = { files: { name: string; path: string; bytes: number }[] }

export async function bake(options: {
  files: TerrainFileSpec[]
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
    const dem = await loadDem(cacheDir, spec.demZoom, box, download)
    const rings = (await loadLandPolygons(cacheDir, box, download)).map(projectRing)
    const land = indexLand(rings, spec.extent, spec.spacing * 3)
    const points = samplePoints(spec, dem, land)
    const raw = encodeTerrain({
      origin: SCENE_ORIGIN,
      extent: spec.extent,
      spacing: spec.spacing,
      points,
    })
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
      `Terrain files total ${formatSize(total)}, over the ${formatSize(limitBytes)} limit (ADR 0010): nothing written. Time to move terrain to R2.`,
    )
  }
  mkdirSync(outDir, { recursive: true })
  for (const { path, bytes } of outputs) writeFileSync(path, bytes)
  return { files: outputs.map(({ name, path, bytes }) => ({ name, path, bytes: bytes.length })) }
}

/**
 * Samples a file's points: one per grid node, jittered, where the land polygons say land, plus up
 * to `maxExtra` more on steep faces (the prototype's density rules). UTM x, y, height triplets.
 */
function samplePoints(
  spec: TerrainFileSpec,
  dem: { heightAt(lat: number, lon: number): number },
  land: { isLand(x: number, y: number): boolean },
): Float64Array {
  const { extent, spacing, exaggeration, maxExtra } = spec
  const random = seededRandom(spec.name)
  const heightAt = (x: number, y: number) => {
    const { lat, lon } = fromUtm(x, y)
    return Math.max(LAND_FLOOR, dem.heightAt(lat, lon))
  }
  const clampX = (x: number) => Math.min(extent.maxX, Math.max(extent.minX, x))
  const clampY = (y: number) => Math.min(extent.maxY, Math.max(extent.minY, y))
  const nx = Math.floor((extent.maxX - extent.minX) / spacing)
  const ny = Math.floor((extent.maxY - extent.minY) / spacing)
  const out: number[] = []
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      // Draw the randoms whether or not the node is land, so a node's points never depend on
      // whether its neighbours were land.
      const jx = random() - 0.5
      const jy = random() - 0.5
      const extras = [random(), random(), random(), random()]
      const cx = extent.minX + (i + 0.5) * spacing
      const cy = extent.minY + (j + 0.5) * spacing
      const x = clampX(cx + jx * JITTER * spacing)
      const y = clampY(cy + jy * JITTER * spacing)
      if (!land.isLand(x, y)) continue
      const h = heightAt(x, y)
      out.push(x, y, h)
      if (maxExtra === 0) continue
      // The rise across one spacing, exaggerated as drawn, against the bead's own width.
      const half = spacing / 2
      const gx = (heightAt(x + half, y) - heightAt(x - half, y)) / spacing
      const gy = (heightAt(x, y + half) - heightAt(x, y - half)) / spacing
      const extra = Math.min(maxExtra, Math.floor((Math.hypot(gx, gy) * exaggeration) / 0.84))
      for (let k = 0; k < extra; k++) {
        const ex = clampX(cx + (extras[(k * 2) % 4]! - 0.5) * spacing)
        const ey = clampY(cy + (extras[(k * 2 + 1) % 4]! - 0.5) * spacing)
        if (land.isLand(ex, ey)) out.push(ex, ey, heightAt(ex, ey))
      }
    }
  }
  return Float64Array.from(out)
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

/** mulberry32, seeded from the file's name: the same jitter on every run. */
function seededRandom(seed: string): () => number {
  let a = 2166136261
  for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`
}
