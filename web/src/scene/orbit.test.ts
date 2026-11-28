import { STRAITS, WATCH_AREA, toScene } from '@strait-watch/ais'
import { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { describe, expect, it } from 'vitest'
import { overviewCamera, placeCamera } from './overview-camera.ts'
import { LEAVE_ZOOM } from '../view/view.ts'
import { closeUpPose, positionOf } from './flight.ts'
import { limitCloseUpOrbit, limitOrbit, stepOrbit } from './orbit.ts'

const ASPECT = 16 / 9

/** Orbit controls on the Overview camera, limited as the app limits them. */
function overviewOrbit() {
  const view = overviewCamera(ASPECT)
  const camera = new PerspectiveCamera(view.fov, ASPECT)
  placeCamera(camera, view)
  const controls = new OrbitControls(camera)
  controls.target.set(...view.target)
  limitOrbit(controls, ASPECT)
  stepOrbit(controls)
  const overviewDistance = camera.position.distanceTo(controls.target)
  return { camera, controls, overviewDistance }
}

const { minX, minY, maxX, maxY } = WATCH_AREA.utm
const width = maxX - minX
const sw = toScene(minX, minY)
const ne = toScene(maxX, maxY)

describe('the Overview orbit', () => {
  it('starts where the Overview camera stands', () => {
    const view = overviewCamera(ASPECT)
    const { camera } = overviewOrbit()
    expect(camera.position.x).toBeCloseTo(view.position[0], 0)
    expect(camera.position.y).toBeCloseTo(view.position[1], 0)
    expect(camera.position.z).toBeCloseTo(view.position[2], 0)
  })

  it('never takes the camera under the sea', () => {
    const { camera, controls } = overviewOrbit()
    camera.position.set(controls.target.x, -50_000, controls.target.z + 10_000)
    stepOrbit(controls)
    expect(camera.position.y).toBeGreaterThan(0)
  })

  it('never takes the camera much further out than the Overview', () => {
    const { camera, controls, overviewDistance } = overviewOrbit()
    camera.position.multiplyScalar(20)
    stepOrbit(controls)
    expect(camera.position.distanceTo(controls.target)).toBeLessThan(2 * overviewDistance)
  })

  it('lets the camera close in on a coast', () => {
    const { camera, controls } = overviewOrbit()
    camera.position.lerp(controls.target, 0.999)
    stepOrbit(controls)
    expect(camera.position.distanceTo(controls.target)).toBeLessThan(10_000)
  })

  it('keeps what the camera looks at near the Watch Area when panned far out', () => {
    const { camera, controls } = overviewOrbit()
    const before = camera.position.clone().sub(controls.target)
    controls.target.x += 3 * width
    camera.position.x += 3 * width
    controls.target.z -= 3 * width
    camera.position.z -= 3 * width
    stepOrbit(controls)
    // Scene z is minus northing (space.ts).
    expect(controls.target.x).toBeLessThanOrEqual(ne.x + 0.05 * width)
    expect(-controls.target.z).toBeLessThanOrEqual(ne.y + 0.05 * width)
    expect(controls.target.x).toBeGreaterThan(sw.x)
    // The camera moves with what it looks at, so the view's angle and distance hold.
    const after = camera.position.clone().sub(controls.target)
    expect(after.distanceTo(before)).toBeLessThan(1)
  })
})

describe('the Close-up orbit', () => {
  const strait = STRAITS.find((s) => s.id === 'oresund')!

  function closeUpOrbit() {
    const pose = closeUpPose(strait, ASPECT)
    const camera = new PerspectiveCamera(28, ASPECT)
    camera.position.copy(positionOf(pose))
    const controls = new OrbitControls(camera)
    controls.target.copy(pose.target)
    limitCloseUpOrbit(controls, pose.distance)
    stepOrbit(controls, strait.extent)
    return { camera, controls, framed: pose.distance }
  }

  it('lets the camera come closer than the Overview allows', () => {
    const { camera, controls } = closeUpOrbit()
    camera.position.lerp(controls.target, 0.99)
    stepOrbit(controls, strait.extent)
    expect(camera.position.distanceTo(controls.target)).toBeLessThan(4_000)
  })

  it('lets the camera pull out past the distance that leaves the Close-up, and no further', () => {
    const { camera, controls, framed } = closeUpOrbit()
    const away = camera.position.clone().sub(controls.target).normalize()
    camera.position.copy(controls.target).addScaledVector(away, 10 * LEAVE_ZOOM * framed)
    stepOrbit(controls, strait.extent)
    const distance = camera.position.distanceTo(controls.target)
    expect(distance).toBeGreaterThan(LEAVE_ZOOM * framed)
    expect(distance).toBeLessThan(2 * LEAVE_ZOOM * framed)
  })

  it('keeps what the camera looks at inside the Strait', () => {
    const { camera, controls } = closeUpOrbit()
    controls.target.x += 50_000
    camera.position.x += 50_000
    stepOrbit(controls, strait.extent)
    expect(controls.target.x).toBeLessThanOrEqual(toScene(strait.extent.maxX, 0).x)
  })
})
