import { WATCH_AREA, toScene, type UtmBox } from '@strait-watch/ais'
import { MathUtils, TOUCH, Vector3 } from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { LEAVE_ZOOM } from '../view/view.ts'
import { overviewCamera } from './overview-camera.ts'

/** The closest the camera comes to what it looks at: a few kilometres, coastline scale. */
const MIN_DISTANCE = 4_000
/** How much further out than the Overview the camera may pull back. */
const MAX_DISTANCE_FACTOR = 1.5
/** The prototype's polar limits: never straight down, never level with the sea. */
const MIN_POLAR = 0.05
const MAX_POLAR = Math.PI * 0.46

/** The closest the Close-up camera comes: a few hundred metres, harbour scale. */
const CLOSE_UP_MIN_DISTANCE = 500
/** The Close-up camera may pull out a little past where zooming out leaves the Close-up. */
const CLOSE_UP_MAX_DISTANCE_FACTOR = 1.25

const shift = new Vector3()

/**
 * Sets the Overview's orbit limits on three's OrbitControls for a viewport of this aspect: mouse,
 * trackpad and touch orbit, pan and zoom, with the prototype's damping and zoom speed.
 */
export function limitOrbit(controls: OrbitControls, aspect: number): void {
  const view = overviewCamera(aspect)
  const overviewDistance = new Vector3(...view.position).distanceTo(new Vector3(...view.target))
  limit(controls, MIN_DISTANCE, overviewDistance * MAX_DISTANCE_FACTOR)
}

/**
 * Sets a Close-up's orbit limits, for a Close-up framed from `framed` metres (`closeUpPose`):
 * closer in than the Overview, and out a little past where zooming out leaves the Close-up
 * (`LEAVE_ZOOM`), so that zooming out can leave it.
 */
export function limitCloseUpOrbit(controls: OrbitControls, framed: number): void {
  limit(controls, CLOSE_UP_MIN_DISTANCE, framed * LEAVE_ZOOM * CLOSE_UP_MAX_DISTANCE_FACTOR)
}

function limit(controls: OrbitControls, minDistance: number, maxDistance: number) {
  controls.enableDamping = true
  controls.dampingFactor = 0.07
  controls.zoomSpeed = 1.2
  controls.screenSpacePanning = false
  // One finger orbits; two pinch to zoom and drag to pan (touch.test.ts).
  controls.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }
  controls.minDistance = minDistance
  controls.maxDistance = maxDistance
  controls.minPolarAngle = MIN_POLAR
  controls.maxPolarAngle = MAX_POLAR
}

/**
 * Advances the controls one frame, then keeps what the camera looks at inside `bounds` (the Watch
 * Area, or a Close-up's extent), on the sea, carrying the camera along so the view's angle and
 * distance hold.
 */
export function stepOrbit(controls: OrbitControls, bounds: UtmBox = WATCH_AREA.utm): void {
  controls.update()
  const southWest = toScene(bounds.minX, bounds.minY)
  const northEast = toScene(bounds.maxX, bounds.maxY)
  const { target } = controls
  shift.set(
    MathUtils.clamp(target.x, southWest.x, northEast.x) - target.x,
    -target.y,
    MathUtils.clamp(target.z, -northEast.y, -southWest.y) - target.z,
  )
  if (shift.lengthSq() === 0) return
  target.add(shift)
  controls.object.position.add(shift)
  controls.object.updateMatrixWorld()
}
