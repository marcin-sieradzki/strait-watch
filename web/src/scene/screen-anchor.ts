import { Vector3, type Camera } from 'three'

/** A point on the canvas in CSS px from its top left, y down. */
export type ScreenPoint = { x: number; y: number }

/**
 * How far past the canvas's edge, in normalised device units (1 is the edge), a point still counts
 * as on screen, so a DOM anchor (a Strait marker, a place label) slides off instead of popping.
 */
const ON_SCREEN = 1.05

const projected = new Vector3()

/**
 * Where scene `point` lands on a canvas of `size` seen through `camera`, or null when it is behind
 * the camera or more than 5% past an edge. The camera's matrices must be current, as they are
 * inside a frame. Written into `out` when given, for per-frame loops that should not allocate.
 */
export function screenPoint(
  point: Vector3,
  camera: Camera,
  size: { width: number; height: number },
  out: ScreenPoint = { x: 0, y: 0 },
): ScreenPoint | null {
  projected.copy(point).project(camera)
  const onScreen =
    projected.z < 1 && Math.abs(projected.x) <= ON_SCREEN && Math.abs(projected.y) <= ON_SCREEN
  if (!onScreen) return null
  out.x = (projected.x * 0.5 + 0.5) * size.width
  out.y = (-projected.y * 0.5 + 0.5) * size.height
  return out
}
