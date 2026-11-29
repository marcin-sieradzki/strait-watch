import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { screenPoint } from './screen-anchor.ts'

// A camera at the origin looking down -z with a 90° vertical field of view on a 200 × 100 px
// canvas: 10 m ahead, the view spans 20 m up and down and 40 m across.
function lens() {
  const camera = new PerspectiveCamera(90, 2, 0.1, 1_000)
  camera.updateMatrixWorld()
  return camera
}
const SIZE = { width: 200, height: 100 }

describe('where a scene point lands on the canvas', () => {
  it('is in CSS px from the canvas’s top left, y down', () => {
    const camera = lens()
    const centre = screenPoint(new Vector3(0, 0, -10), camera, SIZE)!
    expect(centre.x).toBeCloseTo(100)
    expect(centre.y).toBeCloseTo(50)
    const upLeft = screenPoint(new Vector3(-10, 5, -10), camera, SIZE)!
    expect(upLeft.x).toBeCloseTo(50)
    expect(upLeft.y).toBeCloseTo(25)
  })

  it('still counts a point just past the canvas’s edge, so an anchor doesn’t pop off early', () => {
    const point = screenPoint(new Vector3(20.9, 0, -10), lens(), SIZE)!
    expect(point.x).toBeCloseTo(204.5)
    expect(screenPoint(new Vector3(0, -10.4, -10), lens(), SIZE)!.y).toBeCloseTo(102)
  })

  it('is none more than 5% past an edge', () => {
    expect(screenPoint(new Vector3(21.1, 0, -10), lens(), SIZE)).toBeNull()
    expect(screenPoint(new Vector3(-21.1, 0, -10), lens(), SIZE)).toBeNull()
    expect(screenPoint(new Vector3(0, 10.6, -10), lens(), SIZE)).toBeNull()
  })

  it('is none behind the camera', () => {
    expect(screenPoint(new Vector3(0, 0, 10), lens(), SIZE)).toBeNull()
  })

  it('writes into `out` when given, and leaves the scene point alone', () => {
    const out = { x: 0, y: 0 }
    const point = new Vector3(0, 0, -10)
    expect(screenPoint(point, lens(), SIZE, out)).toBe(out)
    expect(out.x).toBeCloseTo(100)
    expect(point.toArray()).toEqual([0, 0, -10])
  })
})
