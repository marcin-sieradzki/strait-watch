import { STRAITS, toScene } from '@strait-watch/ais'
import { PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { FOV } from './frame.ts'
import { seaLevelPoint } from './space.ts'
import {
  closeUpPose,
  flightAt,
  overviewPose,
  planFlight,
  poseOf,
  positionOf,
  type CameraPose,
} from './flight.ts'

const oresund = STRAITS.find((s) => s.id === 'oresund')!

const high: CameraPose = {
  target: new Vector3(0, 0, 0),
  distance: 600_000,
  polar: (55 * Math.PI) / 180,
  azimuth: 0,
}
const low: CameraPose = {
  target: new Vector3(300_000, 0, -100_000),
  distance: 6_000,
  polar: 1.12,
  azimuth: 0.4,
}

describe('a camera pose', () => {
  it('round-trips through the camera position it stands at', () => {
    const pose = poseOf(positionOf(low), low.target)
    expect(pose.distance).toBeCloseTo(low.distance, 3)
    expect(pose.polar).toBeCloseTo(low.polar, 6)
    expect(pose.azimuth).toBeCloseTo(low.azimuth, 6)
  })

  it('stands above and south of the target at azimuth 0', () => {
    const position = positionOf({ ...high, azimuth: 0 })
    expect(position.y).toBeGreaterThan(0)
    expect(position.z).toBeGreaterThan(0)
    expect(position.x).toBeCloseTo(0, 6)
  })
})

describe('the Close-up camera', () => {
  /** A camera standing in a Close-up's pose, on a viewport of this aspect. */
  function cameraAt(pose: CameraPose, aspect: number): PerspectiveCamera {
    const camera = new PerspectiveCamera(FOV, aspect, 1, 1e9)
    camera.position.copy(positionOf(pose))
    camera.lookAt(pose.target)
    camera.updateMatrixWorld()
    return camera
  }

  it('pitches about 58° off straight down, as design B2, looking north', () => {
    for (const strait of STRAITS) {
      const pose = closeUpPose(strait, 16 / 9)
      expect((pose.polar * 180) / Math.PI).toBeCloseTo(58, 0)
      expect(pose.azimuth).toBe(0)
    }
  })

  it('looks at the Strait’s centre on the sea', () => {
    const pose = closeUpPose(oresund, 16 / 9)
    const centre = toScene(oresund.centre.x, oresund.centre.y)
    expect(pose.target.toArray()).toEqual([centre.x, 0, -centre.y])
  })

  for (const strait of STRAITS) {
    for (const [label, aspect] of [
      ['a laptop', 16 / 9],
      ['a phone held upright', 9 / 19.5],
    ] as const) {
      it(`frames the middle of ${strait.name}’s Close-up, its edges off screen, on ${label}`, () => {
        const camera = cameraAt(closeUpPose(strait, aspect), aspect)
        const { minX, minY, maxX, maxY } = strait.extent
        const onScreen = (x: number, y: number) => {
          const at = toScene(x, y)
          return seaLevelPoint(at.x, at.y).project(camera)
        }
        // The middle 60%, the strait and both its shores, is all on screen, filling one axis.
        const [x0, x1] = [minX + 0.2 * (maxX - minX), maxX - 0.2 * (maxX - minX)]
        const [y0, y1] = [minY + 0.2 * (maxY - minY), maxY - 0.2 * (maxY - minY)]
        const ndc = [onScreen(x0, y0), onScreen(x1, y0), onScreen(x0, y1), onScreen(x1, y1)]
        for (const point of ndc) {
          expect(Math.abs(point.x)).toBeLessThanOrEqual(1.001)
          expect(Math.abs(point.y)).toBeLessThanOrEqual(1.001)
          expect(point.z).toBeLessThan(1)
        }
        const spanX = Math.max(...ndc.map((p) => p.x)) - Math.min(...ndc.map((p) => p.x))
        const spanY = Math.max(...ndc.map((p) => p.y)) - Math.min(...ndc.map((p) => p.y))
        expect(Math.max(spanX, spanY)).toBeGreaterThan(1.9)
        // The extent's west and east edges, level with its centre, are off screen.
        const midY = (minY + maxY) / 2
        expect(onScreen(minX, midY).x).toBeLessThan(-1)
        expect(onScreen(maxX, midY).x).toBeGreaterThan(1)
      })
    }

    // Upright, the width sets the distance and the near edge shows; the Close-up's edge fade
    // dissolves it there.
    it(`keeps ${strait.name}’s near (south) edge off a wide screen`, () => {
      const camera = cameraAt(closeUpPose(strait, 16 / 9), 16 / 9)
      const at = toScene((strait.extent.minX + strait.extent.maxX) / 2, strait.extent.minY)
      expect(seaLevelPoint(at.x, at.y).project(camera).y).toBeLessThan(-1)
    })
  }
})

describe('a flight', () => {
  it('starts where the camera is and lands exactly on the goal', () => {
    const flight = planFlight(high, low, false)
    const start = flightAt(flight, 0)
    expect(start.done).toBe(false)
    expect(start.pose.distance).toBeCloseTo(high.distance, 3)
    const end = flightAt(flight, flight.duration)
    expect(end.done).toBe(true)
    expect(end.pose.target.distanceTo(low.target)).toBeLessThan(1e-6)
    expect(end.pose.distance).toBeCloseTo(low.distance, 3)
    expect(end.pose.polar).toBeCloseTo(low.polar, 6)
    expect(end.pose.azimuth).toBeCloseTo(low.azimuth, 6)
  })

  it('lands back on the Overview pitched about 55° off straight down', () => {
    const back = planFlight(low, overviewPose(16 / 9), false)
    const { pose } = flightAt(back, back.duration)
    expect((pose.polar * 180) / Math.PI).toBeCloseTo(55, 0)
  })

  it('rises above both ends on a long hop between two low shots', () => {
    const far: CameraPose = { ...low, target: new Vector3(-300_000, 0, 100_000) }
    const flight = planFlight(low, far, false)
    // Halfway, log-distance sits halfway between the ends' and the peak's (1.1 × 632 km):
    // sqrt(6 km × 696 km), about 65 km.
    expect(flightAt(flight, flight.duration / 2).pose.distance).toBeGreaterThan(60_000)
  })

  it('takes the prototype’s 2.6 s, and up to 1.4 s more for a long hop', () => {
    expect(planFlight(low, { ...low, azimuth: 1 }, false).duration).toBeCloseTo(2.6, 6)
    expect(planFlight(high, low, false).duration).toBeGreaterThan(3.5)
    expect(planFlight(high, low, false).duration).toBeLessThanOrEqual(4)
  })

  it('turns the short way round', () => {
    const from = { ...low, azimuth: 3 }
    const to = { ...low, azimuth: -3 }
    const flight = planFlight(from, to, false)
    // Through ±π, not back through 0.
    expect(Math.abs(flightAt(flight, flight.duration / 2).pose.azimuth)).toBeGreaterThan(3)
  })

  it('needs no veil with full motion', () => {
    const flight = planFlight(high, low, false)
    expect(flightAt(flight, flight.duration / 2).veil).toBe(0)
  })

  describe('with reduced motion', () => {
    const flight = planFlight(high, low, true)

    it('is a short fade', () => {
      expect(flight.duration).toBeLessThan(1)
      expect(flightAt(flight, 0).veil).toBe(0)
      expect(flightAt(flight, flight.duration / 2).veil).toBeCloseTo(1, 6)
      expect(flightAt(flight, flight.duration).veil).toBe(0)
    })

    it('cuts from start to goal behind the veil, never moving through the poses between', () => {
      for (const share of [0, 0.2, 0.45]) {
        expect(flightAt(flight, flight.duration * share).pose.distance).toBeCloseTo(
          high.distance,
          3,
        )
      }
      for (const share of [0.55, 0.8, 1]) {
        expect(flightAt(flight, flight.duration * share).pose.distance).toBeCloseTo(low.distance, 3)
      }
    })
  })
})
