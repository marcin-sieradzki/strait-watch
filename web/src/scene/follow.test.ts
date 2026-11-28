import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { FOLLOW_HALF_LIFE, followAim, followShift } from './follow.ts'
import { FOV, standSouthOf } from './frame.ts'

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

describe('where the follow aims', () => {
  const canvas = { width: 1_200, height: 800 }
  /** A Close-up's camera, 20 km out and tilted, looking at the target. */
  function closeUpCamera(target: Vector3) {
    const camera = new PerspectiveCamera(FOV, canvas.width / canvas.height, 10, 1e6)
    standSouthOf(camera, target, 20_000, 1.12)
    return camera
  }
  /** The Vessel's x on the canvas, CSS px from the left. */
  function screenX(camera: PerspectiveCamera, vessel: Vector3) {
    return ((vessel.clone().project(camera).x + 1) / 2) * canvas.width
  }

  it('is the Vessel itself when nothing covers the canvas', () => {
    const vessel = new Vector3(3_000, 0, -2_000)
    const aim = followAim(vessel, closeUpCamera(new Vector3()), 0, canvas)
    expect(aim.toArray()).toEqual(vessel.toArray())
  })

  it('centres the Vessel in the part of the canvas the Card on the right leaves uncovered', () => {
    const vessel = new Vector3(3_000, 0, -2_000)
    const aim = followAim(vessel, closeUpCamera(vessel), 364, canvas)
    expect(aim.y).toBe(0)
    // Once the camera has followed onto the aim, the Vessel is halfway across the uncovered 836 px.
    expect(screenX(closeUpCamera(aim), vessel)).toBeCloseTo((1_200 - 364) / 2, 0)
  })
})
