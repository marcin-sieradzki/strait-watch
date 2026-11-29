import { WATCH_AREA, boxCentre } from '@strait-watch/ais'
import { PerspectiveCamera } from 'three'
import { FOV, framingDistance, shiftForCover, standSouthOf } from './frame.ts'
import { scenePoint } from './space.ts'

export type CameraView = {
  position: [number, number, number]
  target: [number, number, number]
  fov: number
  near: number
  far: number
}

/** Design B's look: pitched 55° off straight down, north up the screen, so the flat map recedes. */
const TILT = (55 * Math.PI) / 180
/** How much of the screen the Watch Area may fill on its tighter axis. */
const FILL = 0.94

/**
 * Where the Overview camera stands for a viewport of this aspect (width / height): the closest
 * spot at that pitch from which the whole Watch Area is on screen. With `covered`, the share of the
 * width that a panel over the screen's right side hides (the Vessel table), the Watch Area is
 * framed in the part left free, so nothing on it sits under the panel.
 */
export function overviewCamera(aspect: number, covered = 0): CameraView {
  const centre = scenePoint(boxCentre(WATCH_AREA.utm))
  const distance = framingDistance(WATCH_AREA.utm, aspect, TILT, FILL, covered)
  const target = centre.clone()
  target.x += shiftForCover(distance, aspect, covered)
  const camera = new PerspectiveCamera(FOV, aspect)
  standSouthOf(camera, target, distance, TILT)
  return {
    position: camera.position.toArray(),
    target: target.toArray(),
    fov: FOV,
    near: distance / 100,
    far: distance * 12,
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
