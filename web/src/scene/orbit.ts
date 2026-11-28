import { WATCH_AREA, toScene } from '@strait-watch/ais'
import { MathUtils, Vector3 } from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { overviewCamera } from './overview-camera.ts'

/** The closest the camera comes to what it looks at: a few kilometres, coastline scale. */
const MIN_DISTANCE = 4_000
/** How much further out than the Overview the camera may pull back. */
const MAX_DISTANCE_FACTOR = 1.5
/** The prototype's polar limits: never straight down, never level with the sea. */
const MIN_POLAR = 0.05
const MAX_POLAR = Math.PI * 0.46

const { minX, minY, maxX, maxY } = WATCH_AREA.utm
const southWest = toScene(minX, minY)
const northEast = toScene(maxX, maxY)
const shift = new Vector3()

/**
 * Sets the Overview's orbit limits on three's OrbitControls for a viewport of this aspect: mouse,
 * trackpad and touch orbit, pan and zoom, with the prototype's damping and zoom speed.
 */
export function limitOrbit(controls: OrbitControls, aspect: number): void {
  const view = overviewCamera(aspect)
  const overviewDistance = new Vector3(...view.position).distanceTo(new Vector3(...view.target))
  controls.enableDamping = true
  controls.dampingFactor = 0.07
  controls.zoomSpeed = 1.2
  controls.screenSpacePanning = false
  controls.minDistance = MIN_DISTANCE
  controls.maxDistance = overviewDistance * MAX_DISTANCE_FACTOR
  controls.minPolarAngle = MIN_POLAR
  controls.maxPolarAngle = MAX_POLAR
}

/**
 * Advances the controls one frame, then keeps what the camera looks at inside the Watch Area,
 * on the sea, carrying the camera along so the view's angle and distance hold.
 */
export function stepOrbit(controls: OrbitControls): void {
  controls.update()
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
