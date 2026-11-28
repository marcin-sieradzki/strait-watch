import type { Utm, UtmBox } from '@strait-watch/ais'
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

/** A UTM box as scene space minX, minZ, maxX, maxZ, for points relative to `origin`. */
export function sceneBox(extent: UtmBox, origin: Utm): Vector4 {
  return new Vector4(
    extent.minX - origin.x,
    -(extent.maxY - origin.y),
    extent.maxX - origin.x,
    -(extent.minY - origin.y),
  )
}
