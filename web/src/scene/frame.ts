import { boxCentre, type UtmBox } from '@strait-watch/ais'
import { PerspectiveCamera, Vector3 } from 'three'
import { scenePoint } from './space.ts'

/** The prototype's long lens, vertical field of view in degrees. */
export const FOV = 28

/**
 * The closest distance from which a camera looking at `box`'s centre on the sea, `polar` radians
 * off straight down from the south (north up the screen), has the whole box on screen, its
 * corners within `fill` of each screen edge (1 is the edge itself). With `covered`, the share of
 * the screen's width that something over its right side hides, the lens is shifted
 * (`centreInFree`) and the box fits in the part left free, centred there.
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
  centreInFree(camera, covered)
  const projected = new Vector3()
  const fits = (distance: number) => {
    standSouthOf(camera, target, distance, polar)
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
 * Shifts `camera`'s lens so what it looks at shows centred in the part of the screen left of a
 * cover hiding the right `covered` share of its width (0 clears the shift). The camera itself
 * doesn't move, so orbiting and zooming still turn about, and close in on, that centre.
 */
export function centreInFree(camera: PerspectiveCamera, covered: number): void {
  if (covered <= 0) camera.clearViewOffset()
  else camera.setViewOffset(1, 1, covered / 2, 0, 1, 1)
}
