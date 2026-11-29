import { boxCentre, type UtmBox } from '@strait-watch/ais'
import { PerspectiveCamera, Vector3 } from 'three'
import { scenePoint } from './space.ts'

/** The prototype's long lens, vertical field of view in degrees. */
export const FOV = 28

/**
 * The closest distance from which a camera looking at `box`'s centre on the sea, `polar` radians
 * off straight down from the south (north up the screen), has the whole box on screen, its
 * corners within `fill` of each screen edge (1 is the edge itself). With `covered`, the share of
 * the screen's width that something over its right side hides, the camera is also moved east
 * (`shiftForCover`) and the box fits in the part left free, centred there.
 */
export function framingDistance(
  box: UtmBox,
  aspect: number,
  polar: number,
  fill: number,
  covered = 0,
): number {
  const { minX, minY, maxX, maxY } = box
  const target = scenePoint(boxCentre(box))
  const corners = [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: minX, y: maxY },
    { x: maxX, y: maxY },
  ].map((corner) => scenePoint(corner))
  const camera = new PerspectiveCamera(FOV, aspect, 1, 1e9)
  const projected = new Vector3()
  const fits = (distance: number) => {
    standSouthOf(camera, target, distance, polar)
    camera.position.x += shiftForCover(distance, aspect, covered)
    camera.updateMatrixWorld()
    return corners.every((corner) => {
      projected.copy(corner).project(camera)
      return (
        Math.abs(projected.x + covered) <= fill * (1 - covered) &&
        Math.abs(projected.y) <= fill &&
        projected.z < 1
      )
    })
  }
  // The box fits from far enough away; halve the gap to the closest distance that fits.
  let near = 1
  let far = 1e8
  for (let i = 0; i < 50; i++) {
    const mid = Math.sqrt(near * far)
    if (fits(mid)) far = mid
    else near = mid
  }
  return far
}

/** Puts `camera` `distance` metres from `target`, `polar` off straight down, south of it, looking north. */
export function standSouthOf(
  camera: PerspectiveCamera,
  target: Vector3,
  distance: number,
  polar: number,
): void {
  camera.position.set(
    target.x,
    target.y + distance * Math.cos(polar),
    target.z + distance * Math.sin(polar),
  )
  camera.lookAt(target)
  camera.updateMatrixWorld()
}

/**
 * How far east (scene x, metres) a camera `distance` from what it looks at, north up the screen,
 * moves with what it looks at so that point shows centred in the part of the screen left of a
 * cover hiding the right `covered` share of its width.
 */
export function shiftForCover(distance: number, aspect: number, covered: number): number {
  return covered * distance * Math.tan(((FOV / 2) * Math.PI) / 180) * aspect
}
