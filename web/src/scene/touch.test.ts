// @vitest-environment jsdom
import { WATCH_AREA, toScene } from '@strait-watch/ais'
import { PerspectiveCamera, Spherical, Vector3 } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { describe, expect, it } from 'vitest'
import { limitOrbit, stepOrbit } from './orbit.ts'
import { overviewCamera, placeCamera } from './overview-camera.ts'

/** A phone held upright, 390 × 844 CSS pixels. */
const WIDTH = 390
const HEIGHT = 844
const ASPECT = WIDTH / HEIGHT

/** Orbit controls on the Overview camera, on an element the size of a phone's screen. */
function phoneOrbit() {
  const element = document.createElement('div')
  Object.defineProperty(element, 'clientWidth', { value: WIDTH })
  Object.defineProperty(element, 'clientHeight', { value: HEIGHT })
  element.getBoundingClientRect = () => new DOMRect(0, 0, WIDTH, HEIGHT)
  element.setPointerCapture = () => {}
  element.releasePointerCapture = () => {}
  document.body.append(element)
  const view = overviewCamera(ASPECT)
  const camera = new PerspectiveCamera(view.fov, ASPECT)
  placeCamera(camera, view)
  const controls = new OrbitControls(camera, element)
  controls.target.set(...view.target)
  limitOrbit(controls, ASPECT)
  stepOrbit(controls)
  return { element, camera, controls, overviewDistance: distance(camera, controls) }
}

type Orbit = ReturnType<typeof phoneOrbit>
type Point = [number, number]

function distance(camera: PerspectiveCamera, controls: OrbitControls) {
  return camera.position.distanceTo(controls.target)
}

function finger(orbit: Orbit, type: string, id: number, [x, y]: Point) {
  const target = type === 'pointerdown' ? orbit.element : document
  target.dispatchEvent(
    new PointerEvent(type, {
      pointerId: id,
      pointerType: 'touch',
      isPrimary: id === 1,
      clientX: x,
      clientY: y,
      bubbles: true,
    }),
  )
}

/** Puts fingers down at `from`, slides them to `to` over a few frames, lifts them, lets it settle. */
function gesture(orbit: Orbit, from: Point[], to: Point[]) {
  from.forEach((point, i) => finger(orbit, 'pointerdown', i + 1, point))
  const steps = 10
  for (let s = 1; s <= steps; s++) {
    from.forEach(([x0, y0], i) => {
      const [x1, y1] = to[i]!
      finger(orbit, 'pointermove', i + 1, [
        x0 + ((x1 - x0) * s) / steps,
        y0 + ((y1 - y0) * s) / steps,
      ])
    })
    stepOrbit(orbit.controls)
  }
  to.forEach((point, i) => finger(orbit, 'pointerup', i + 1, point))
  for (let frame = 0; frame < 120; frame++) stepOrbit(orbit.controls)
}

const MID: Point = [WIDTH / 2, HEIGHT / 2]

function pinch(orbit: Orbit, fromGap: number, toGap: number) {
  const [x, y] = MID
  gesture(
    orbit,
    [
      [x - fromGap / 2, y],
      [x + fromGap / 2, y],
    ],
    [
      [x - toGap / 2, y],
      [x + toGap / 2, y],
    ],
  )
}

function angles(orbit: Orbit) {
  const offset = orbit.camera.position.clone().sub(orbit.controls.target)
  return new Spherical().setFromVector3(offset)
}

describe('touch on the Overview', () => {
  it('pinches out to close in on the coast, no closer than a few kilometres', () => {
    const orbit = phoneOrbit()
    pinch(orbit, 60, 300)
    expect(distance(orbit.camera, orbit.controls)).toBeLessThan(0.5 * orbit.overviewDistance)
    for (let i = 0; i < 20; i++) pinch(orbit, 40, 360)
    expect(distance(orbit.camera, orbit.controls)).toBeGreaterThan(3_999)
    expect(distance(orbit.camera, orbit.controls)).toBeLessThan(5_000)
  })

  it('pinches in to pull back, never much further out than the Overview', () => {
    const orbit = phoneOrbit()
    for (let i = 0; i < 20; i++) pinch(orbit, 360, 40)
    expect(distance(orbit.camera, orbit.controls)).toBeGreaterThan(orbit.overviewDistance)
    expect(distance(orbit.camera, orbit.controls)).toBeLessThan(1.51 * orbit.overviewDistance)
  })

  it('orbits with one finger, never under the sea nor straight down', () => {
    const orbit = phoneOrbit()
    const before = angles(orbit)
    gesture(orbit, [[100, 400]], [[300, 400]])
    expect(Math.abs(angles(orbit).theta - before.theta)).toBeGreaterThan(0.1)

    // Dragging up tips the camera towards the horizon; dragging down, towards straight down.
    for (let i = 0; i < 10; i++) gesture(orbit, [[200, 800]], [[200, 100]])
    expect(orbit.camera.position.y).toBeGreaterThan(0)
    expect(angles(orbit).phi).toBeLessThan(Math.PI / 2)
    for (let i = 0; i < 10; i++) gesture(orbit, [[200, 100]], [[200, 800]])
    expect(angles(orbit).phi).toBeGreaterThan(0.04)
  })

  it('pans with two fingers, keeping what the camera looks at on the sea near the Watch Area', () => {
    const orbit = phoneOrbit()
    const start = orbit.controls.target.clone()
    gesture(
      orbit,
      [
        [150, 400],
        [250, 400],
      ],
      [
        [250, 400],
        [350, 400],
      ],
    )
    expect(orbit.controls.target.distanceTo(start)).toBeGreaterThan(1_000)

    for (let i = 0; i < 30; i++) {
      gesture(
        orbit,
        [
          [50, 100],
          [150, 100],
        ],
        [
          [250, 800],
          [350, 800],
        ],
      )
    }
    const { minX, minY, maxX, maxY } = WATCH_AREA.utm
    const sw = toScene(minX, minY)
    const ne = toScene(maxX, maxY)
    const { target } = orbit.controls
    expect(target.y).toBeCloseTo(0, 6)
    expect(target.x).toBeGreaterThanOrEqual(sw.x - 1)
    expect(target.x).toBeLessThanOrEqual(ne.x + 1)
    // Scene z is minus northing (space.ts).
    expect(-target.z).toBeGreaterThanOrEqual(sw.y - 1)
    expect(-target.z).toBeLessThanOrEqual(ne.y + 1)
    expect(new Vector3().copy(orbit.camera.position).y).toBeGreaterThan(0)
  })
})
