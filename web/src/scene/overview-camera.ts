import { WATCH_AREA, toScene } from '@strait-watch/ais'
import { PerspectiveCamera, Vector3 } from 'three'
import { seaLevelPoint } from './space.ts'

export type CameraView = {
  position: [number, number, number]
  target: [number, number, number]
  fov: number
  near: number
  far: number
}

/** The prototype's look: a long lens, tilted 0.55 rad off straight down, north up the screen. */
const FOV = 28
const TILT = 0.55
/** How much of the screen the Watch Area may fill on its tighter axis. */
const FILL = 0.94

/**
 * Where the Overview camera stands for a viewport of this aspect (width / height): the closest
 * spot at the prototype's tilt from which the whole Watch Area is on screen.
 */
export function overviewCamera(aspect: number): CameraView {
  const { minX, minY, maxX, maxY } = WATCH_AREA.utm
  const centre = toScene((minX + maxX) / 2, (minY + maxY) / 2)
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

  const camera = new PerspectiveCamera(FOV, aspect, 1, 1e8)
  const fits = (distance: number) => {
    standAt(camera, target, distance)
    return corners.every((corner) => {
      const p = corner.clone().project(camera)
      return Math.abs(p.x) <= FILL && Math.abs(p.y) <= FILL && p.z < 1
    })
  }
  // The Watch Area fits from far enough away; halve the gap to the closest distance that fits.
  let near = 1_000
  let far = 1e7
  for (let i = 0; i < 40; i++) {
    const mid = (near + far) / 2
    if (fits(mid)) far = mid
    else near = mid
  }
  standAt(camera, target, far)
  return {
    position: camera.position.toArray(),
    target: target.toArray(),
    fov: FOV,
    near: far / 100,
    far: far * 12,
  }
}

/** Puts a three camera (R3F's own, which lives outside React) where a view says. */
export function placeCamera(camera: PerspectiveCamera, view: CameraView): void {
  camera.fov = view.fov
  camera.near = view.near
  camera.far = view.far
  camera.position.set(...view.position)
  camera.lookAt(...view.target)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}

function standAt(camera: PerspectiveCamera, target: Vector3, distance: number) {
  // South of the target and above it, looking north and down.
  camera.position.set(
    target.x,
    target.y + distance * Math.cos(TILT),
    target.z + distance * Math.sin(TILT),
  )
  camera.lookAt(target)
  camera.updateMatrixWorld()
}
