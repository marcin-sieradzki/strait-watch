import { WATCH_AREA, toScene } from '@strait-watch/ais'
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { overviewCamera, placeCamera } from './overview-camera.ts'
import { seaLevelPoint } from './space.ts'

/** The Watch Area's corners on the sea, in scene space. */
function watchAreaCorners(): Vector3[] {
  const { minX, minY, maxX, maxY } = WATCH_AREA.utm
  return [
    [minX, minY],
    [maxX, minY],
    [minX, maxY],
    [maxX, maxY],
  ].map(([x, y]) => {
    const scene = toScene(x!, y!)
    return seaLevelPoint(scene.x, scene.y)
  })
}

function cameraFor(aspect: number): PerspectiveCamera {
  const camera = new PerspectiveCamera(50, aspect)
  placeCamera(camera, overviewCamera(aspect))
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
    const south = toScene(WATCH_AREA.utm.minX, WATCH_AREA.utm.minY)
    const north = toScene(WATCH_AREA.utm.minX, WATCH_AREA.utm.maxY)
    const southOnScreen = seaLevelPoint(south.x, south.y).project(camera)
    const northOnScreen = seaLevelPoint(north.x, north.y).project(camera)
    expect(northOnScreen.y).toBeGreaterThan(southOnScreen.y)
  })
})
