/**
 * The bake's two sources, both kept in a local cache between runs and never committed:
 * AWS Terrain Tiles (Terrarium PNG DEM tiles) for heights, and osmdata.openstreetmap.de's split
 * land polygons for land against sea.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { PNG } from 'pngjs'

/** Fetches `url` into the file at `dest`. The bake's only way to the network. */
export type Download = (url: string, dest: string) => Promise<void>

const TILE = 256
const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium'
const LAND_POLYGONS_URL = 'https://osmdata.openstreetmap.de/download/land-polygons-split-4326.zip'
const LAND_POLYGONS_SHP = join('land-polygons-split-4326', 'land_polygons.shp')

export type LatLonBox = { south: number; west: number; north: number; east: number }

/** A DEM over a lat/lon box: heights in metres, bilinear between Terrarium pixel centres. */
export type Dem = { heightAt(lat: number, lon: number): number }

/** Loads the Terrarium tiles at `zoom` covering `box`, downloading any the cache lacks. */
export async function loadDem(
  cacheDir: string,
  zoom: number,
  box: LatLonBox,
  download: Download,
): Promise<Dem> {
  const n = 2 ** zoom
  const pixelX = (lon: number) => ((lon + 180) / 360) * n * TILE
  const pixelY = (lat: number) =>
    ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n * TILE
  // One pixel of margin all round, so bilinear sampling at the box's edge stays inside.
  const tx0 = Math.floor((pixelX(box.west) - 1) / TILE)
  const tx1 = Math.floor((pixelX(box.east) + 1) / TILE)
  const ty0 = Math.floor((pixelY(box.north) - 1) / TILE)
  const ty1 = Math.floor((pixelY(box.south) + 1) / TILE)
  const width = (tx1 - tx0 + 1) * TILE
  const height = (ty1 - ty0 + 1) * TILE
  const heights = new Float32Array(width * height)

  const tiles: [number, number][] = []
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) tiles.push([tx, ty])
  // A few downloads at a time; tiles already cached cost nothing.
  for (let i = 0; i < tiles.length; i += 16) {
    await Promise.all(
      tiles.slice(i, i + 16).map(async ([tx, ty]) => {
        const file = join(cacheDir, 'terrarium', String(zoom), String(tx), `${ty}.png`)
        if (!existsSync(file)) {
          mkdirSync(dirname(file), { recursive: true })
          await download(`${TERRARIUM_URL}/${zoom}/${tx}/${ty}.png`, file)
        }
        const png = PNG.sync.read(readFileSync(file))
        if (png.width !== TILE || png.height !== TILE) throw new Error(`${file} is not 256 px`)
        const ox = (tx - tx0) * TILE
        const oy = (ty - ty0) * TILE
        for (let py = 0; py < TILE; py++) {
          for (let px = 0; px < TILE; px++) {
            const k = (py * TILE + px) * 4
            heights[(oy + py) * width + ox + px] =
              png.data[k]! * 256 + png.data[k + 1]! + png.data[k + 2]! / 256 - 32768
          }
        }
      }),
    )
  }

  const at = (c: number, r: number) =>
    heights[Math.min(height - 1, Math.max(0, r)) * width + Math.min(width - 1, Math.max(0, c))]!
  return {
    heightAt(lat, lon) {
      const u = pixelX(lon) - tx0 * TILE - 0.5
      const v = pixelY(lat) - ty0 * TILE - 0.5
      const c = Math.floor(u)
      const r = Math.floor(v)
      const fu = u - c
      const fv = v - r
      return (
        (at(c, r) * (1 - fu) + at(c + 1, r) * fu) * (1 - fv) +
        (at(c, r + 1) * (1 - fu) + at(c + 1, r + 1) * fu) * fv
      )
    },
  }
}

/**
 * The land polygons whose bounding boxes meet `box`, as rings of lon/lat pairs. Downloads and
 * unpacks osmdata's split land polygons (about 1 GB unpacked) into the cache the first time.
 */
export async function loadLandPolygons(
  cacheDir: string,
  box: LatLonBox,
  download: Download,
): Promise<Float64Array[]> {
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
 * Reads the rings of every polygon record in an ESRI shapefile whose bounding box meets `box`,
 * streaming the file so a gigabyte of polygons never sits in memory at once.
 */
async function readPolygonShapefile(path: string, box: LatLonBox): Promise<Float64Array[]> {
  const file = await open(path, 'r')
  const rings: Float64Array[] = []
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
            const ring = new Float64Array((end - start) * 2)
            for (let k = start; k < end; k++) {
              ring[(k - start) * 2] = record.readDoubleLE(pointsAt + k * 16)
              ring[(k - start) * 2 + 1] = record.readDoubleLE(pointsAt + k * 16 + 8)
            }
            rings.push(ring)
          }
        }
      }
      buffer = buffer.subarray(8 + length)
      fileOffset += 8 + length
    }
  } finally {
    await file.close()
  }
  return rings
}
