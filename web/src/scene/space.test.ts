import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { sceneBox, scenePoint } from './space.ts'

// The scene origin is UTM 32N (656 000, 6 237 000); north runs along -z and up along +y.
describe('scene space', () => {
  it('puts a UTM point on the sea, metres from the scene origin, north away along -z', () => {
    expect(scenePoint({ x: 656_000, y: 6_237_000 }).toArray()).toEqual([0, 0, -0])
    expect(scenePoint({ x: 728_031, y: 6_215_462 }).toArray()).toEqual([72_031, 0, 21_538])
    expect(scenePoint({ x: 600_000, y: 6_300_000 }).toArray()).toEqual([-56_000, 0, -63_000])
  })

  it('raises the point by `height`, and writes into `out` when given', () => {
    const out = new Vector3()
    expect(scenePoint({ x: 657_000, y: 6_238_000 }, 12, out)).toBe(out)
    expect(out.toArray()).toEqual([1_000, 12, -1_000])
  })

  it('turns a UTM box into scene minX, minZ, maxX, maxZ', () => {
    const box = sceneBox({ minX: 650_000, minY: 6_230_000, maxX: 660_000, maxY: 6_240_000 })
    expect(box.toArray()).toEqual([-6_000, -3_000, 4_000, 7_000])
  })
})
