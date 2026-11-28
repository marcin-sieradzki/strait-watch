/**
 * The bake's one source, kept in a local cache between runs and never committed:
 * osmdata.openstreetmap.de's split land polygons.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { join } from 'node:path'

/** Fetches `url` into the file at `dest`. The bake's only way to the network. */
export type Download = (url: string, dest: string) => Promise<void>

const LAND_POLYGONS_URL = 'https://osmdata.openstreetmap.de/download/land-polygons-split-4326.zip'
const LAND_POLYGONS_SHP = join('land-polygons-split-4326', 'land_polygons.shp')

export type LatLonBox = { south: number; west: number; north: number; east: number }

/**
 * A polygon as rings of lon/lat (or, once projected, x, y) pairs: its outer ring, then its holes.
 * A ring's first point is not repeated at its end.
 */
export type Polygon = Float64Array[]

/**
 * The land polygons whose bounding boxes meet `box`. Downloads and
 * unpacks osmdata's split land polygons (about 1 GB unpacked) into the cache the first time.
 */
export async function loadLandPolygons(
  cacheDir: string,
  box: LatLonBox,
  download: Download,
): Promise<Polygon[]> {
  const shp = join(cacheDir, LAND_POLYGONS_SHP)
  if (!existsSync(shp)) {
    const zip = join(cacheDir, 'land-polygons-split-4326.zip')
    mkdirSync(cacheDir, { recursive: true })
    if (!existsSync(zip)) await download(LAND_POLYGONS_URL, zip)
    const unzip = spawnSync('unzip', ['-o', '-q', zip, '-d', cacheDir], { stdio: 'inherit' })
    if (unzip.status !== 0) throw new Error(`Could not unpack ${zip} (is unzip installed?)`)
  }
  return readPolygonShapefile(shp, box)
}

/**
 * Reads the polygons of every polygon record in an ESRI shapefile whose bounding box meets `box`,
 * streaming the file so a gigabyte of polygons never sits in memory at once. A shapefile winds
 * outer rings clockwise and holes anticlockwise: each clockwise ring starts a polygon, and each
 * hole joins the polygon before it.
 */
async function readPolygonShapefile(path: string, box: LatLonBox): Promise<Polygon[]> {
  const file = await open(path, 'r')
  const polygons: Polygon[] = []
  try {
    const { size } = await file.stat()
    const CHUNK = 32 * 1024 * 1024
    let buffer = Buffer.alloc(0)
    let fileOffset = 100 // past the file header
    let readOffset = 100
    while (fileOffset < size) {
      // Make sure the next record header, and then the whole record, are in the buffer.
      const need = async (bytes: number) => {
        while (buffer.length < bytes && readOffset < size) {
          const chunk = Buffer.alloc(Math.min(Math.max(CHUNK, bytes), size - readOffset))
          const { bytesRead } = await file.read(chunk, 0, chunk.length, readOffset)
          readOffset += bytesRead
          buffer = Buffer.concat([buffer, chunk.subarray(0, bytesRead)])
        }
        if (buffer.length < bytes) throw new Error(`${path} ends inside a record`)
      }
      await need(8)
      const length = buffer.readInt32BE(4) * 2
      await need(8 + length)
      const record = buffer.subarray(8, 8 + length)
      if (record.readInt32LE(0) === 5) {
        const west = record.readDoubleLE(4)
        const south = record.readDoubleLE(12)
        const east = record.readDoubleLE(20)
        const north = record.readDoubleLE(28)
        if (east >= box.west && west <= box.east && north >= box.south && south <= box.north) {
          const parts = record.readInt32LE(36)
          const points = record.readInt32LE(40)
          const pointsAt = 44 + parts * 4
          for (let p = 0; p < parts; p++) {
            const start = record.readInt32LE(44 + p * 4)
            const end = p + 1 < parts ? record.readInt32LE(44 + (p + 1) * 4) : points
            // Shapefiles close each ring by repeating its first point; drop the repeat.
            const last = end - 1
            const closed =
              last > start &&
              record.readDoubleLE(pointsAt + last * 16) ===
                record.readDoubleLE(pointsAt + start * 16) &&
              record.readDoubleLE(pointsAt + last * 16 + 8) ===
                record.readDoubleLE(pointsAt + start * 16 + 8)
            const stop = closed ? last : end
            if (stop - start < 3) continue
            const ring = new Float64Array((stop - start) * 2)
            for (let k = start; k < stop; k++) {
              ring[(k - start) * 2] = record.readDoubleLE(pointsAt + k * 16)
              ring[(k - start) * 2 + 1] = record.readDoubleLE(pointsAt + k * 16 + 8)
            }
            const current = polygons.at(-1)
            if (p > 0 && current && !clockwise(ring)) current.push(ring)
            else polygons.push([ring])
          }
        }
      }
      buffer = buffer.subarray(8 + length)
      fileOffset += 8 + length
    }
  } finally {
    await file.close()
  }
  return polygons
}

/** Whether a ring of x, y pairs (y up) winds clockwise. */
function clockwise(ring: Float64Array): boolean {
  let sum = 0
  const n = ring.length / 2
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n
    sum += ring[k * 2]! * ring[j * 2 + 1]! - ring[j * 2]! * ring[k * 2 + 1]!
  }
  return sum < 0
}
