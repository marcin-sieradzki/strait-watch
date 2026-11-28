import { describe, expect, it } from 'vitest'
import { decodeTerrain, encodeTerrain } from './terrain-file.ts'

const FILE = encodeTerrain({
  origin: { x: 0, y: 0 },
  extent: { minX: 0, minY: 0, maxX: 100, maxY: 100 },
  spacing: 10,
  points: Float64Array.from([10, 20, 5, 90, 80, 30]),
})

describe('decoding a terrain file', () => {
  it('reads back the points it was given, to within a quantisation step', async () => {
    const { header, positions } = await decodeTerrain(FILE)
    expect(header.count).toBe(2)
    expect(Array.from(positions).map((v) => Math.round(v))).toEqual([10, 20, 5, 90, 80, 30])
  })

  it('says a file cut off inside its header is truncated', async () => {
    await expect(decodeTerrain(FILE.slice(0, 40))).rejects.toThrow('Terrain file is truncated')
  })

  it('says a file whose header claims to be shorter than version 1’s is not a terrain file', async () => {
    const bad = FILE.slice()
    new DataView(bad.buffer).setUint16(6, 16, true)
    await expect(decodeTerrain(bad)).rejects.toThrow('Not a Strait Watch terrain file')
  })
})
