import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { FOLLOW_HALF_LIFE, followShift } from './follow.ts'

describe('following a picked Vessel', () => {
  it('closes half the gap between the camera’s target and the Vessel each half-life', () => {
    const shift = followShift(new Vector3(0, 0, 0), new Vector3(1_000, 0, -400), FOLLOW_HALF_LIFE)
    expect(shift.x).toBeCloseTo(500)
    expect(shift.z).toBeCloseTo(-200)
  })

  it('moves along the sea only, never up or down', () => {
    expect(followShift(new Vector3(0, 5, 0), new Vector3(100, 0, 0), 1).y).toBe(0)
  })

  it('settles on a Vessel that has stopped, and stays put once there', () => {
    const target = new Vector3(0, 0, 0)
    const vessel = new Vector3(2_000, 0, 1_000)
    for (let frame = 0; frame < 600; frame++) target.add(followShift(target, vessel, 1 / 60))
    expect(target.distanceTo(vessel)).toBeLessThan(1)
    expect(followShift(vessel, vessel, 1 / 60).length()).toBe(0)
  })

  it('is soft: a slow frame never jumps straight onto the Vessel', () => {
    const shift = followShift(new Vector3(0, 0, 0), new Vector3(1_000, 0, 0), 5)
    expect(shift.x).toBeLessThan(1_000)
  })

  it('takes about a second to close half the gap', () => {
    expect(FOLLOW_HALF_LIFE).toBeGreaterThan(0.3)
    expect(FOLLOW_HALF_LIFE).toBeLessThan(2)
  })
})
