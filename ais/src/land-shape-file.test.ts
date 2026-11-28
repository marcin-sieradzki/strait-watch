import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { LAND_SHAPE_FORMAT_VERSION, decodeLandShape, encodeLandShape } from './land-shape-file.ts'

// Two triangles making a 400 m by 300 m rectangle, 100 m north-east of the origin, in a 1 km extent.
const FILE = encodeLandShape({
  origin: { x: 1_000, y: 2_000 },
  extent: { minX: 1_000, minY: 2_000, maxX: 2_000, maxY: 3_000 },
  vertices: Float64Array.from([1_100, 2_100, 1_500, 2_100, 1_500, 2_400, 1_100, 2_400]),
  triangles: Uint32Array.from([0, 1, 2, 0, 2, 3]),
})

describe('a Land Shape file', () => {
  it('reads back its vertices, relative to the origin, to within a quantisation step', async () => {
    const { header, positions, triangles } = await decodeLandShape(FILE)
    expect(header.version).toBe(1)
    expect(header.origin).toEqual({ x: 1_000, y: 2_000 })
    expect(header.extent).toEqual({ minX: 1_000, minY: 2_000, maxX: 2_000, maxY: 3_000 })
    // 1 km over 16 bits: a step is about 1.5 cm.
    const expected = [100, 100, 500, 100, 500, 400, 100, 400]
    expect(positions).toHaveLength(8)
    positions.forEach((v, i) => expect(Math.abs(v - expected[i]!)).toBeLessThan(0.02))
    expect(Array.from(triangles)).toEqual([0, 1, 2, 0, 2, 3])
  })

  it('reads a gzip-compressed file as the bake writes it', async () => {
    const { triangles } = await decodeLandShape(gzipSync(FILE))
    expect(Array.from(triangles)).toEqual([0, 1, 2, 0, 2, 3])
  })

  it('reads a file with no land as an empty mesh', async () => {
    const empty = encodeLandShape({
      origin: { x: 0, y: 0 },
      extent: { minX: 0, minY: 0, maxX: 10, maxY: 10 },
      vertices: new Float64Array(0),
      triangles: new Uint32Array(0),
    })
    const { positions, triangles } = await decodeLandShape(empty)
    expect(positions).toHaveLength(0)
    expect(triangles).toHaveLength(0)
  })

  it('rejects a file that is not a Land Shape file', async () => {
    const bad = FILE.slice()
    bad[0] = 0x58
    await expect(decodeLandShape(bad)).rejects.toThrow('Not a Strait Watch Land Shape file')
  })

  it('rejects a format version it does not know', async () => {
    const newer = FILE.slice()
    new DataView(newer.buffer).setUint16(4, LAND_SHAPE_FORMAT_VERSION + 1, true)
    await expect(decodeLandShape(newer)).rejects.toThrow('format 2 is not supported')
  })

  it('says a file cut off inside its mesh is truncated', async () => {
    await expect(decodeLandShape(FILE.slice(0, FILE.length - 4))).rejects.toThrow('truncated')
  })

  it('rejects a triangle that names a vertex the file lacks', async () => {
    const bad = FILE.slice()
    new DataView(bad.buffer).setUint32(bad.length - 4, 4, true)
    await expect(decodeLandShape(bad)).rejects.toThrow('vertex')
  })
})
