import { PerspectiveCamera, Vector3, type Camera } from 'three'
import { metresPerPixel } from '../vessels/glyph-pose.ts'
import { FOV } from './frame.ts'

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

const right = new Vector3()

/**
 * Where the camera's target should settle to keep a Vessel at `vessel` (on the sea) centred in the
 * part of the canvas not covered by `coveredRight` CSS px on its right (the Vessel Card beside the
 * scene): the Vessel itself, moved along the sea toward the screen's right by half the covered
 * width, as the camera sees it from where it stands. `canvas` is the canvas's size in CSS px.
 */
export function followAim(
  vessel: Vector3,
  camera: Camera,
  coveredRight: number,
  canvas: { width: number; height: number },
  out = new Vector3(),
): Vector3 {
  out.copy(vessel)
  if (coveredRight <= 0) return out
  right.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0)
  if (right.lengthSq() === 0) return out
  const fov = camera instanceof PerspectiveCamera ? camera.fov : FOV
  const pixel = metresPerPixel({
    fov,
    viewportHeight: canvas.height,
    distance: camera.position.distanceTo(vessel),
  })
  return out.addScaledVector(right.normalize(), (coveredRight / 2) * pixel)
}
