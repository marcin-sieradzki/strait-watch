/**
 * The Land Shape file (ADR 0012): the one contract between the bake, which writes it, and the web
 * app, which draws it. A small header, then the land inside the file's extent as a triangle mesh:
 * each vertex as two 16-bit integers relative to the extent (all eastings, then all northings,
 * since that compresses best), then three 32-bit vertex indices per triangle. The bake
 * triangulates, so the browser does no polygon work. On disk the whole file is gzip-compressed.
 *
 * Header, little-endian, 80 bytes in version 1:
 *
 * | offset | type   | field                                                       |
 * | ------ | ------ | ----------------------------------------------------------- |
 * | 0      | 4 byte | magic "SWLS"                                                |
 * | 4      | u16    | format version                                              |
 * | 6      | u16    | header length in bytes                                      |
 * | 8      | u32    | vertex count                                                |
 * | 12     | u32    | triangle count                                              |
 * | 16     | 2 f64  | origin x, y (UTM 32N): decoded positions are relative to it |
 * | 32     | 4 f64  | extent minX, minY, maxX, maxY (UTM 32N)                     |
 * | 64     | 2 f64  | quantisation scale x, y: metres per step                    |
 */
import type { StraitId, Utm, UtmBox } from './geo.ts'

export const LAND_SHAPE_FORMAT_VERSION = 1

/** The name, without `.bin`, of the Close-up file the bake writes for a Strait and the web app fetches. */
export function closeUpFileName(strait: StraitId): string {
  return `closeup-${strait}`
}

const MAGIC = [0x53, 0x57, 0x4c, 0x53] // "SWLS"
const HEADER_BYTES = 80
const STEPS = 65_535

export type LandShapeHeader = {
  version: number
  vertexCount: number
  triangleCount: number
  origin: Utm
  extent: UtmBox
  scale: { x: number; y: number }
}

/**
 * A decoded Land Shape file: `positions` holds east, north pairs in metres relative to
 * `header.origin`, and `triangles` three indices into them per triangle.
 */
export type LandShape = { header: LandShapeHeader; positions: Float32Array; triangles: Uint32Array }

/**
 * Encodes a triangle mesh into an uncompressed Land Shape file. `vertices` holds UTM x, y pairs,
 * each inside `extent`; the bake compresses the result.
 */
export function encodeLandShape(input: {
  origin: Utm
  extent: UtmBox
  vertices: Float64Array
  triangles: Uint32Array
}): Uint8Array {
  const { origin, extent, vertices, triangles } = input
  const vertexCount = vertices.length / 2
  const triangleCount = triangles.length / 3
  const scale = { x: (extent.maxX - extent.minX) / STEPS, y: (extent.maxY - extent.minY) / STEPS }

  const bytes = new Uint8Array(HEADER_BYTES + vertexCount * 4 + triangleCount * 12)
  const view = new DataView(bytes.buffer)
  MAGIC.forEach((b, i) => view.setUint8(i, b))
  view.setUint16(4, LAND_SHAPE_FORMAT_VERSION, true)
  view.setUint16(6, HEADER_BYTES, true)
  view.setUint32(8, vertexCount, true)
  view.setUint32(12, triangleCount, true)
  view.setFloat64(16, origin.x, true)
  view.setFloat64(24, origin.y, true)
  view.setFloat64(32, extent.minX, true)
  view.setFloat64(40, extent.minY, true)
  view.setFloat64(48, extent.maxX, true)
  view.setFloat64(56, extent.maxY, true)
  view.setFloat64(64, scale.x, true)
  view.setFloat64(72, scale.y, true)

  const quantise = (v: number, min: number, step: number) =>
    Math.min(STEPS, Math.max(0, Math.round((v - min) / step)))
  for (let i = 0; i < vertexCount; i++) {
    const at = HEADER_BYTES + i * 2
    view.setUint16(at, quantise(vertices[i * 2]!, extent.minX, scale.x), true)
    view.setUint16(at + vertexCount * 2, quantise(vertices[i * 2 + 1]!, extent.minY, scale.y), true)
  }
  const indicesAt = HEADER_BYTES + vertexCount * 4
  for (let i = 0; i < triangles.length; i++) view.setUint32(indicesAt + i * 4, triangles[i]!, true)
  return bytes
}

/**
 * Decodes a Land Shape file, gzip-compressed as the bake writes it or already inflated (as when a
 * server sends it with a gzip content encoding). Runs in Node and in browsers.
 */
export async function decodeLandShape(file: Uint8Array | ArrayBuffer): Promise<LandShape> {
  let bytes = file instanceof Uint8Array ? file : new Uint8Array(file)
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'))
    bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.byteLength < 8 || MAGIC.some((b, i) => view.getUint8(i) !== b)) {
    throw new Error('Not a Strait Watch Land Shape file')
  }
  const version = view.getUint16(4, true)
  if (version !== LAND_SHAPE_FORMAT_VERSION) {
    throw new Error(
      `Land Shape file format ${version} is not supported (expected ${LAND_SHAPE_FORMAT_VERSION})`,
    )
  }
  const headerBytes = view.getUint16(6, true)
  if (headerBytes < HEADER_BYTES) throw new Error('Not a Strait Watch Land Shape file')
  if (bytes.byteLength < headerBytes) throw new Error('Land Shape file is truncated')
  const header: LandShapeHeader = {
    version,
    vertexCount: view.getUint32(8, true),
    triangleCount: view.getUint32(12, true),
    origin: { x: view.getFloat64(16, true), y: view.getFloat64(24, true) },
    extent: {
      minX: view.getFloat64(32, true),
      minY: view.getFloat64(40, true),
      maxX: view.getFloat64(48, true),
      maxY: view.getFloat64(56, true),
    },
    scale: { x: view.getFloat64(64, true), y: view.getFloat64(72, true) },
  }
  const { vertexCount, triangleCount, origin, extent, scale } = header
  if (bytes.byteLength < headerBytes + vertexCount * 4 + triangleCount * 12) {
    throw new Error('Land Shape file is truncated')
  }

  const positions = new Float32Array(vertexCount * 2)
  const x0 = extent.minX - origin.x
  const y0 = extent.minY - origin.y
  for (let i = 0; i < vertexCount; i++) {
    const at = headerBytes + i * 2
    positions[i * 2] = x0 + view.getUint16(at, true) * scale.x
    positions[i * 2 + 1] = y0 + view.getUint16(at + vertexCount * 2, true) * scale.y
  }
  const triangles = new Uint32Array(triangleCount * 3)
  const indicesAt = headerBytes + vertexCount * 4
  for (let i = 0; i < triangles.length; i++) {
    const index = view.getUint32(indicesAt + i * 4, true)
    if (index >= vertexCount)
      throw new Error(`Land Shape triangle names vertex ${index} of ${vertexCount}`)
    triangles[i] = index
  }
  return { header, positions, triangles }
}
