/**
 * The baked terrain file (ADRs 0004 and 0010): the one contract between the bake, which writes it,
 * and the web app, which decodes it off the main thread. A small header, then each point's
 * position as three 16-bit integers relative to the file's extent, stored axis by axis (all
 * eastings, then all northings, then all heights), since that compresses best. Nothing else: the
 * shader gives the points their colour and size. On disk the whole file is gzip-compressed.
 *
 * Header, little-endian, 96 bytes in version 1:
 *
 * | offset | type   | field                                                   |
 * | ------ | ------ | ------------------------------------------------------- |
 * | 0      | 4 byte | magic "SWTF"                                            |
 * | 4      | u16    | format version                                          |
 * | 6      | u16    | header length in bytes                                  |
 * | 8      | u32    | point count                                             |
 * | 12     | f32    | sample spacing, metres                                  |
 * | 16     | 2 f64  | origin x, y (UTM 32N): decoded positions are relative to it |
 * | 32     | 4 f64  | extent minX, minY, maxX, maxY (UTM 32N)                 |
 * | 64     | 2 f32  | lowest and highest height, metres                       |
 * | 72     | 3 f64  | quantisation scale x, y, height: metres per step        |
 */
import type { StraitId, Utm, UtmBox } from './geo.ts'

export const TERRAIN_FORMAT_VERSION = 1

/** The name, without `.bin`, of the Close-up file the bake writes for a Strait and the web app fetches. */
export function closeUpFileName(strait: StraitId): string {
  return `closeup-${strait}`
}

/**
 * How many times taller than life the web app draws each kind of terrain file. The bake uses the
 * same figure to decide which faces are steep enough for extra beads, so both read it from here.
 */
export const OVERVIEW_EXAGGERATION = 12
export const CLOSE_UP_EXAGGERATION = 8

const MAGIC = [0x53, 0x57, 0x54, 0x46] // "SWTF"
const HEADER_BYTES = 96
const STEPS = 65_535

export type TerrainHeader = {
  version: number
  count: number
  spacing: number
  origin: Utm
  extent: UtmBox
  minHeight: number
  maxHeight: number
  scale: { x: number; y: number; height: number }
}

/** A decoded terrain file: `positions` holds east, north, height triplets, in metres, relative to `header.origin` (height is not). */
export type TerrainCloud = { header: TerrainHeader; positions: Float32Array }

/**
 * Encodes points into an uncompressed terrain file. `points` holds UTM x, y, height triplets,
 * each inside `extent`; the bake compresses the result.
 */
export function encodeTerrain(input: {
  origin: Utm
  extent: UtmBox
  spacing: number
  points: Float64Array
}): Uint8Array {
  const { origin, extent, spacing, points } = input
  const count = points.length / 3
  let minHeight = Infinity
  let maxHeight = -Infinity
  for (let i = 0; i < count; i++) {
    minHeight = Math.min(minHeight, points[i * 3 + 2]!)
    maxHeight = Math.max(maxHeight, points[i * 3 + 2]!)
  }
  if (count === 0) minHeight = maxHeight = 0
  // Heights are stored at f32 precision so the decoder's scale matches the encoder's.
  minHeight = Math.fround(minHeight)
  maxHeight = Math.fround(maxHeight)
  const scale = {
    x: (extent.maxX - extent.minX) / STEPS,
    y: (extent.maxY - extent.minY) / STEPS,
    height: maxHeight > minHeight ? (maxHeight - minHeight) / STEPS : 1,
  }

  const bytes = new Uint8Array(HEADER_BYTES + count * 6)
  const view = new DataView(bytes.buffer)
  MAGIC.forEach((b, i) => view.setUint8(i, b))
  view.setUint16(4, TERRAIN_FORMAT_VERSION, true)
  view.setUint16(6, HEADER_BYTES, true)
  view.setUint32(8, count, true)
  view.setFloat32(12, spacing, true)
  view.setFloat64(16, origin.x, true)
  view.setFloat64(24, origin.y, true)
  view.setFloat64(32, extent.minX, true)
  view.setFloat64(40, extent.minY, true)
  view.setFloat64(48, extent.maxX, true)
  view.setFloat64(56, extent.maxY, true)
  view.setFloat32(64, minHeight, true)
  view.setFloat32(68, maxHeight, true)
  view.setFloat64(72, scale.x, true)
  view.setFloat64(80, scale.y, true)
  view.setFloat64(88, scale.height, true)

  const quantise = (v: number, min: number, step: number) =>
    Math.min(STEPS, Math.max(0, Math.round((v - min) / step)))
  for (let i = 0; i < count; i++) {
    const at = HEADER_BYTES + i * 2
    view.setUint16(at, quantise(points[i * 3]!, extent.minX, scale.x), true)
    view.setUint16(at + count * 2, quantise(points[i * 3 + 1]!, extent.minY, scale.y), true)
    view.setUint16(at + count * 4, quantise(points[i * 3 + 2]!, minHeight, scale.height), true)
  }
  return bytes
}

/**
 * Decodes a terrain file, gzip-compressed as the bake writes it or already inflated (as when a
 * server sends it with a gzip content encoding). Runs in Node and in browsers, workers included.
 */
export async function decodeTerrain(file: Uint8Array | ArrayBuffer): Promise<TerrainCloud> {
  let bytes = file instanceof Uint8Array ? file : new Uint8Array(file)
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.byteLength < 8 || MAGIC.some((b, i) => view.getUint8(i) !== b)) {
    throw new Error('Not a Strait Watch terrain file')
  }
  const version = view.getUint16(4, true)
  if (version !== TERRAIN_FORMAT_VERSION) {
    throw new Error(
      `Terrain file format ${version} is not supported (expected ${TERRAIN_FORMAT_VERSION})`,
    )
  }
  const headerBytes = view.getUint16(6, true)
  if (headerBytes < HEADER_BYTES) throw new Error('Not a Strait Watch terrain file')
  if (bytes.byteLength < headerBytes) throw new Error('Terrain file is truncated')
  const header: TerrainHeader = {
    version,
    count: view.getUint32(8, true),
    spacing: view.getFloat32(12, true),
    origin: { x: view.getFloat64(16, true), y: view.getFloat64(24, true) },
    extent: {
      minX: view.getFloat64(32, true),
      minY: view.getFloat64(40, true),
      maxX: view.getFloat64(48, true),
      maxY: view.getFloat64(56, true),
    },
    minHeight: view.getFloat32(64, true),
    maxHeight: view.getFloat32(68, true),
    scale: {
      x: view.getFloat64(72, true),
      y: view.getFloat64(80, true),
      height: view.getFloat64(88, true),
    },
  }
  const { count, origin, extent, scale, minHeight } = header
  if (bytes.byteLength < headerBytes + count * 6) throw new Error('Terrain file is truncated')

  const positions = new Float32Array(count * 3)
  const x0 = extent.minX - origin.x
  const y0 = extent.minY - origin.y
  for (let i = 0; i < count; i++) {
    const at = headerBytes + i * 2
    positions[i * 3] = x0 + view.getUint16(at, true) * scale.x
    positions[i * 3 + 1] = y0 + view.getUint16(at + count * 2, true) * scale.y
    positions[i * 3 + 2] = minHeight + view.getUint16(at + count * 4, true) * scale.height
  }
  return { header, positions }
}
