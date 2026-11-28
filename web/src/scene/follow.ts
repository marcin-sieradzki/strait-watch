import { Vector3 } from 'three'

/** Seconds for the camera to close half the gap to a picked Vessel. */
export const FOLLOW_HALF_LIFE = 0.6

/** The longest frame the follow steps by, seconds, so a stalled tab doesn't jump on its return. */
const MAX_STEP = 1

/**
 * How far to move the camera (its target and itself together) this frame to keep a picked Vessel
 * softly in view: an exponential ease of the target toward the Vessel along the sea, half the gap
 * every `FOLLOW_HALF_LIFE`. `delta` is the frame's seconds.
 */
export function followShift(
  target: Vector3,
  vessel: Vector3,
  delta: number,
  out = new Vector3(),
): Vector3 {
  const share = 1 - 0.5 ** (Math.min(delta, MAX_STEP) / FOLLOW_HALF_LIFE)
  return out.set((vessel.x - target.x) * share, 0, (vessel.z - target.z) * share)
}
