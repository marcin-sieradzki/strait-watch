/**
 * Tiny source fixtures for the bake's tests, written into a source cache the way the bake leaves
 * downloads there, so a test bakes with no network: Terrarium DEM tiles and a land-polygon
 * shapefile, in the formats AWS Terrain Tiles and osmdata.openstreetmap.de publish.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'

const TILE = 256

/**
 * Writes every Terrarium tile at `zoom` that covers the lat/lon box, with heights from
 * `heightAt(lat, lon)` at each pixel's centre. Terrarium: metres = R * 256 + G + B / 256 - 32768.
 */
export function writeDemTiles(
  cacheDir: string,
  zoom: number,
  box: { south: number; west: number; north: number; east: number },
  heightAt: (lat: number, lon: number) => number,
): void {
  const n = 2 ** zoom
  const tileX = (lon: number) => Math.floor(((lon + 180) / 360) * n)
  const tileY = (lat: number) =>
    Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n)
  for (let ty = tileY(box.north); ty <= tileY(box.south); ty++) {
    for (let tx = tileX(box.west); tx <= tileX(box.east); tx++) {
      const png = new PNG({ width: TILE, height: TILE })
      for (let py = 0; py < TILE; py++) {
        const mercY = (ty + (py + 0.5) / TILE) / n
        const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * mercY))) * 180) / Math.PI
        for (let px = 0; px < TILE; px++) {
          const lon = ((tx + (px + 0.5) / TILE) / n) * 360 - 180
          const v = heightAt(lat, lon) + 32768
          const i = (py * TILE + px) * 4
          png.data[i] = Math.floor(v / 256)
          png.data[i + 1] = Math.floor(v) % 256
          png.data[i + 2] = Math.floor((v - Math.floor(v)) * 256)
          png.data[i + 3] = 255
        }
      }
      const dir = join(cacheDir, 'terrarium', String(zoom), String(tx))
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, `${ty}.png`), PNG.sync.write(png))
    }
  }
}

/**
 * Writes a land-polygon shapefile (ESRI Shapefile, polygon records, lon/lat) holding one polygon
 * per ring, where osmdata's split land polygons unpack.
 */
export function writeLandPolygons(cacheDir: string, rings: [number, number][][]): void {
  const records = rings.map((ring, i) => {
    const closed = [...ring, ring[0]!]
    const content = Buffer.alloc(44 + 4 + closed.length * 16)
    content.writeInt32LE(5, 0)
    const lons = closed.map(([lon]) => lon)
    const lats = closed.map(([, lat]) => lat)
    content.writeDoubleLE(Math.min(...lons), 4)
    content.writeDoubleLE(Math.min(...lats), 12)
    content.writeDoubleLE(Math.max(...lons), 20)
    content.writeDoubleLE(Math.max(...lats), 28)
    content.writeInt32LE(1, 36)
    content.writeInt32LE(closed.length, 40)
    content.writeInt32LE(0, 44)
    closed.forEach(([lon, lat], k) => {
      content.writeDoubleLE(lon, 48 + k * 16)
      content.writeDoubleLE(lat, 56 + k * 16)
    })
    const header = Buffer.alloc(8)
    header.writeInt32BE(i + 1, 0)
    header.writeInt32BE(content.length / 2, 4)
    return Buffer.concat([header, content])
  })
  const body = Buffer.concat(records)
  const header = Buffer.alloc(100)
  header.writeInt32BE(9994, 0)
  header.writeInt32BE((100 + body.length) / 2, 24)
  header.writeInt32LE(1000, 28)
  header.writeInt32LE(5, 32)
  const dir = join(cacheDir, 'land-polygons-split-4326')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'land_polygons.shp'), Buffer.concat([header, body]))
}
