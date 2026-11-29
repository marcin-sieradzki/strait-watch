/**
 * Camera flights, ported from the prototype (home-repo PR 5): the target moves linearly, polar and
 * azimuth turn linearly (azimuth the short way round), and the distance follows a quadratic curve
 * in log space through a peak, so long hops rise and land. With reduced motion a flight is a short
 * fade instead: a veil covers the screen, the camera cuts, the veil lifts.
 */
import { boxCentre, type Strait, type UtmBox } from '@strait-watch/ais'
import { MathUtils, Vector3 } from 'three'
import { framingDistance } from './frame.ts'
import { overviewCamera } from './overview-camera.ts'
import { scenePoint } from './space.ts'

/**
 * Where an orbit camera stands, around what it looks at: `polar` from straight up, `azimuth` round
 * from the south (scene +z), both in radians, `distance` in metres.
 */
export type CameraPose = { target: Vector3; distance: number; polar: number; azimuth: number }

export type Flight = {
  from: CameraPose
  to: CameraPose
  /** The turn in azimuth, the short way round. */
  turn: number
  /** The farthest out the camera gets on the way. */
  peak: number
  /** Seconds. */
  duration: number
  reduced: boolean
}

/** Design B2's close shot: pitched 58° off straight down, a little steeper than the prototype's
 * low 64°, so the Strait reads as a map that recedes north. */
const CLOSE_UP_POLAR = (58 * Math.PI) / 180
/**
 * The share of a Close-up's extent, around its centre, that its framing fits on screen: the strait
 * and both shores, with the extent's own edges off to the sides.
 */
const CLOSE_UP_FRAMED_SHARE = 0.6
/** The prototype's flight: 2.6 s, plus a second for every 200 km travelled, up to 1.4 s more. */
const BASE_SECONDS = 2.6
const EXTRA_SECONDS = 1.4
const METRES_PER_EXTRA_SECOND = 200_000
/** A reduced-motion flight: fade out, cut, fade in. */
const FADE_SECONDS = 0.6

/** The pose of a camera at `position` looking at `target`. */
export function poseOf(position: Vector3, target: Vector3): CameraPose {
  const offset = position.clone().sub(target)
  const distance = offset.length()
  return {
    target: target.clone(),
    distance,
    polar: Math.acos(MathUtils.clamp(offset.y / distance, -1, 1)),
    azimuth: Math.atan2(offset.x, offset.z),
  }
}

/** Where a camera in this pose stands. */
export function positionOf(pose: CameraPose, out = new Vector3()): Vector3 {
  const { target, distance, polar, azimuth } = pose
  return out.set(
    target.x + distance * Math.sin(polar) * Math.sin(azimuth),
    target.y + distance * Math.cos(polar),
    target.z + distance * Math.sin(polar) * Math.cos(azimuth),
  )
}

/** The Overview's pose for a viewport of this aspect (width / height), framed left of a panel
 * covering the right `covered` share of its width (overviewCamera). */
export function overviewPose(aspect: number, covered = 0): CameraPose {
  const view = overviewCamera(aspect, covered)
  return poseOf(new Vector3(...view.position), new Vector3(...view.target))
}

/**
 * A Strait's Close-up pose for a viewport of this aspect: over its centre on the sea, pitched 58°
 * off straight down, looking north, from the closest spot that has the middle of its extent on screen
 * (`CLOSE_UP_FRAMED_SHARE`), so the strait and both its shores fill the view while the extent's
 * edges stay off to the sides.
 */
export function closeUpPose(strait: Strait, aspect: number): CameraPose {
  return {
    target: scenePoint(strait.centre),
    distance: framingDistance(middleOf(strait.extent), aspect, CLOSE_UP_POLAR, 1),
    polar: CLOSE_UP_POLAR,
    azimuth: 0,
  }
}

/** The middle `CLOSE_UP_FRAMED_SHARE` of a box, about its centre. */
function middleOf(box: UtmBox): UtmBox {
  const halfWidth = ((box.maxX - box.minX) * CLOSE_UP_FRAMED_SHARE) / 2
  const halfHeight = ((box.maxY - box.minY) * CLOSE_UP_FRAMED_SHARE) / 2
  const { x, y } = boxCentre(box)
  return { minX: x - halfWidth, minY: y - halfHeight, maxX: x + halfWidth, maxY: y + halfHeight }
}

export function planFlight(from: CameraPose, to: CameraPose, reducedMotion: boolean): Flight {
  const span = from.target.distanceTo(to.target)
  const turn = to.azimuth - from.azimuth
  return {
    from: { ...from, target: from.target.clone() },
    to: { ...to, target: to.target.clone() },
    turn: Math.atan2(Math.sin(turn), Math.cos(turn)),
    peak: Math.max(from.distance, to.distance, span * 1.1),
    duration: reducedMotion
      ? FADE_SECONDS
      : BASE_SECONDS + Math.min(EXTRA_SECONDS, span / METRES_PER_EXTRA_SECOND),
    reduced: reducedMotion,
  }
}

/**
 * The flight `elapsed` seconds in: the camera's pose, how much of the screen the veil covers
 * (0–1), and whether it has landed.
 */
export function flightAt(
  flight: Flight,
  elapsed: number,
): { pose: CameraPose; veil: number; done: boolean } {
  const t = MathUtils.clamp(elapsed / flight.duration, 0, 1)
  const done = t >= 1
  if (flight.reduced) {
    const pose = t < 0.5 ? flight.from : flight.to
    return { pose: { ...pose, target: pose.target.clone() }, veil: 1 - Math.abs(2 * t - 1), done }
  }
  const k = ease(t)
  const { from, to } = flight
  const l0 = Math.log(from.distance)
  const l1 = Math.log(to.distance)
  const lm = Math.log(flight.peak)
  return {
    pose: {
      target: from.target.clone().lerp(to.target, k),
      distance: Math.exp((1 - k) * (1 - k) * l0 + 2 * k * (1 - k) * lm + k * k * l1),
      polar: MathUtils.lerp(from.polar, to.polar, k),
      azimuth: from.azimuth + flight.turn * k,
    },
    veil: 0,
    done,
  }
}

/** The prototype's ease: cubic in, cubic out. */
function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}
