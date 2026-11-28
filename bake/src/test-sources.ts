/**
 * A tiny source fixture for the bake's tests, written into a source cache the way the bake leaves
 * its download there, so a test bakes with no network: a land-polygon shapefile, in the format
 * osmdata.openstreetmap.de publishes.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** A closed ring of lon/lat pairs, its first point not repeated at the end. */
export type Ring = [number, number][]

/**
 * Writes a land-polygon shapefile (ESRI Shapefile, polygon records, lon/lat), where osmdata's split
 * land polygons unpack: one record per polygon, its outer ring first and then its holes, wound as
 * shapefiles wind them (outer rings clockwise, holes anticlockwise), whatever order they are given in.
 */
export function writeLandPolygons(cacheDir: string, polygons: Ring[][]): void {
  const records = polygons.map((rings, i) => {
    const parts = rings.map((ring, k) => {
      const clockwise = signedArea(ring) < 0
      const wound = clockwise === (k === 0) ? ring : [...ring].reverse()
      return [...wound, wound[0]!]
    })
    const points = parts.flat()
    const content = Buffer.alloc(44 + parts.length * 4 + points.length * 16)
    content.writeInt32LE(5, 0)
    const lons = points.map(([lon]) => lon)
    const lats = points.map(([, lat]) => lat)
    content.writeDoubleLE(Math.min(...lons), 4)
    content.writeDoubleLE(Math.min(...lats), 12)
    content.writeDoubleLE(Math.max(...lons), 20)
    content.writeDoubleLE(Math.max(...lats), 28)
    content.writeInt32LE(parts.length, 36)
    content.writeInt32LE(points.length, 40)
    let start = 0
    parts.forEach((part, p) => {
      content.writeInt32LE(start, 44 + p * 4)
      start += part.length
    })
    const pointsAt = 44 + parts.length * 4
    points.forEach(([lon, lat], k) => {
      content.writeDoubleLE(lon, pointsAt + k * 16)
      content.writeDoubleLE(lat, pointsAt + k * 16 + 8)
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

/** Twice a ring's signed area: positive when it winds anticlockwise. */
function signedArea(ring: Ring): number {
  let sum = 0
  for (let k = 0; k < ring.length; k++) {
    const [ax, ay] = ring[k]!
    const [bx, by] = ring[(k + 1) % ring.length]!
    sum += ax * by - bx * ay
  }
  return sum
}
