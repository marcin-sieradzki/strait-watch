import { Vector3 } from 'three'

/**
 * Scene space: metres from `SCENE_ORIGIN` (ADR 0011), with three's y up. Easting runs along +x and
 * northing along -z, so north is away from a camera that looks north.
 */
export function seaLevelPoint(sceneX: number, sceneY: number, height = 0): Vector3 {
  return new Vector3(sceneX, height, -sceneY)
}
