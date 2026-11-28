import { boxCentre, toScene, type UtmBox } from '@strait-watch/ais'
import { PerspectiveCamera, Vector3 } from 'three'
import { seaLevelPoint } from './space.ts'

/** The prototype's long lens, vertical field of view in degrees. */
export const FOV = 28

/**
 * The closest distance from which a camera looking at `box`'s centre on the sea, `polar` radians
 * off straight down from the south (north up the screen), has the whole box on screen, its
 * corners within `fill` of each screen edge (1 is the edge itself).
 */
export function framingDistance(box: UtmBox, aspect: number, polar: number, fill: number): number {
  const { minX, minY, maxX, maxY } = box
  const middle = boxCentre(box)
  const centre = toScene(middle.x, middle.y)
  const target = seaLevelPoint(centre.x, centre.y)
  const corners = [
    [minX, minY],
    [maxX, minY],
    [minX, maxY],
    [maxX, maxY],
  ].map(([x, y]) => {
    const scene = toScene(x!, y!)
    return seaLevelPoint(scene.x, scene.y)
  })
  const camera = new PerspectiveCamera(FOV, aspect, 1, 1e9)
  const projected = new Vector3()
  const fits = (distance: number) => {
    standSouthOf(camera, target, distance, polar)
    return corners.every((corner) => {
      projected.copy(corner).project(camera)
      return Math.abs(projected.x) <= fill && Math.abs(projected.y) <= fill && projected.z < 1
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
