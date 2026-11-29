import { SCENE_ORIGIN, type Utm, type UtmBox } from '@strait-watch/ais'
import { Vector3, Vector4 } from 'three'

/**
 * Scene space: metres from `SCENE_ORIGIN` (ADR 0011), with three's y up. Easting runs along +x and
 * northing along -z, so north is away from a camera that looks north.
 * Written into `out` when given, for per-frame loops that should not allocate.
 */
export function seaLevelPoint(
  sceneX: number,
  sceneY: number,
  height = 0,
  out = new Vector3(),
): Vector3 {
  return out.set(sceneX, height, -sceneY)
}

/**
 * A UTM 32N point in scene space, `height` metres above the sea: `seaLevelPoint` of its offset
 * from `SCENE_ORIGIN`. Written into `out` when given.
 */
export function scenePoint(p: Utm, height = 0, out = new Vector3()): Vector3 {
  return seaLevelPoint(p.x - SCENE_ORIGIN.x, p.y - SCENE_ORIGIN.y, height, out)
}

/**
 * The same point on the sea as `seaLevelPoint`, written as x, y, z into `out` from `at`, for
 * vertex buffers built a vertex at a time.
 */
export function writeSeaLevel(
  out: Float32Array | number[],
  at: number,
  sceneX: number,
  sceneY: number,
): void {
  out[at] = sceneX
  out[at + 1] = 0
  out[at + 2] = -sceneY
}

/** A UTM box as scene space minX, minZ, maxX, maxZ. */
export function sceneBox(extent: UtmBox): Vector4 {
  return new Vector4(
    extent.minX - SCENE_ORIGIN.x,
    -(extent.maxY - SCENE_ORIGIN.y),
    extent.maxX - SCENE_ORIGIN.x,
    -(extent.minY - SCENE_ORIGIN.y),
  )
}
