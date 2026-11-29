import { WATCH_AREA } from '@strait-watch/ais'
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { centreInFree } from './frame.ts'
import { overviewCamera, placeCamera } from './overview-camera.ts'
import { scenePoint } from './space.ts'

/** The Watch Area's corners on the sea, in scene space. */
function watchAreaCorners(): Vector3[] {
  const { minX, minY, maxX, maxY } = WATCH_AREA.utm
  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: minX, y: maxY },
    { x: maxX, y: maxY },
  ].map((corner) => scenePoint(corner))
}

function cameraFor(aspect: number, covered = 0): PerspectiveCamera {
  const camera = new PerspectiveCamera(50, aspect)
  centreInFree(camera, covered)
  placeCamera(camera, overviewCamera(aspect, covered))
  return camera
}

describe('the Overview camera', () => {
  for (const [label, aspect] of [
    ['a laptop', 16 / 9],
    ['a phone held upright', 9 / 19.5],
  ] as const) {
    it(`frames the whole Watch Area on ${label}`, () => {
      const camera = cameraFor(aspect)
      const ndc = watchAreaCorners().map((corner) => corner.project(camera))
      for (const point of ndc) {
        expect(Math.abs(point.x)).toBeLessThanOrEqual(1)
        expect(Math.abs(point.y)).toBeLessThanOrEqual(1)
        expect(point.z).toBeLessThan(1)
      }
      // Framed, not lost in the distance: the Watch Area fills most of one screen axis.
      const spanX = Math.max(...ndc.map((p) => p.x)) - Math.min(...ndc.map((p) => p.x))
      const spanY = Math.max(...ndc.map((p) => p.y)) - Math.min(...ndc.map((p) => p.y))
      expect(Math.max(spanX, spanY)).toBeGreaterThan(1.6)
    })
  }

  it('pitches about 55° off straight down, so the flat map recedes to a horizon', () => {
    const { position, target } = overviewCamera(16 / 9)
    const [dx, dy, dz] = position.map((v, i) => v - target[i]!) as [number, number, number]
    const pitch = (Math.atan2(Math.hypot(dx, dz), dy) * 180) / Math.PI
    expect(pitch).toBeGreaterThan(53)
    expect(pitch).toBeLessThan(57)
  })

  it('looks down at the sea from above, tilted, with north up the screen', () => {
    const camera = cameraFor(16 / 9)
    expect(camera.position.y).toBeGreaterThan(0)
    const { minX, minY, maxY } = WATCH_AREA.utm
    const southOnScreen = scenePoint({ x: minX, y: minY }).project(camera)
    const northOnScreen = scenePoint({ x: minX, y: maxY }).project(camera)
    expect(northOnScreen.y).toBeGreaterThan(southOnScreen.y)
  })

  it('with the right of the screen covered and the lens shifted, frames the whole Watch Area in the part left free', () => {
    // A 1280×720 window with the Vessel table over its right 528 px.
    const aspect = 1280 / 720
    const covered = 528 / 1280
    const camera = cameraFor(aspect, covered)
    const freeRight = 1 - 2 * covered
    const ndc = watchAreaCorners().map((corner) => corner.project(camera))
    for (const point of ndc) {
      expect(point.x).toBeGreaterThanOrEqual(-1)
      expect(point.x).toBeLessThanOrEqual(freeRight)
      expect(Math.abs(point.y)).toBeLessThanOrEqual(1)
    }
    // Centred in the free part, and filling it.
    const { minX, minY, maxX, maxY } = WATCH_AREA.utm
    const centre = scenePoint({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }).project(camera)
    expect(centre.x).toBeCloseTo(-covered, 2)
    const spanX = Math.max(...ndc.map((p) => p.x)) - Math.min(...ndc.map((p) => p.x))
    const spanY = Math.max(...ndc.map((p) => p.y)) - Math.min(...ndc.map((p) => p.y))
    expect(Math.max(spanX / (2 - 2 * covered), spanY / 2)).toBeGreaterThan(0.8)
  })

  it('frames as before with nothing covered', () => {
    expect(overviewCamera(16 / 9, 0)).toEqual(overviewCamera(16 / 9))
  })
})
