import type { Vessel } from '@strait-watch/ais'
import { glyphYaw } from './glyph-pose.ts'

/** How long a Vessel glides past its last Position Report before it stops, ms. */
export const GLIDE_CAP_MS = 60_000

/** How long a Vessel takes to ease from where it was drawn to a new Position Report, ms. */
export const EASE_MS = 1_000

const METRES_PER_SECOND_PER_KNOT = 1_852 / 3_600

/**
 * Where and which way a Vessel is drawn: UTM 32N metres (ADR 0011) and the glyph's yaw
 * (`glyphYaw`), null when the Vessel sends neither heading nor course. `reportAt` and `ease` are
 * what the next frame needs to carry on: the report this pose was drawn from, and the gap still
 * being eased away since a new one landed.
 */
export type Pose = {
  x: number
  y: number
  yaw: number | null
  reportAt: number
  ease: { dx: number; dy: number; since: number } | null
}

/**
 * Motion: the Vessel's drawn pose at server time `serverNow` (epoch ms), given the pose it was
 * drawn at last frame (null for a Vessel not drawn before). Between Position Reports it glides
 * along course and speed for at most `GLIDE_CAP_MS`. When a new report lands it eases from where
 * it was drawn to where that report puts it over `EASE_MS`, so a correction never jumps. Times
 * are all server time, so the browser's clock doesn't matter.
 */
export function drawnPose(vessel: Vessel, serverNow: number, previous: Pose | null): Pose {
  const target = glide(vessel, serverNow)
  const yaw = glyphYaw(vessel)
  let ease = previous?.ease ?? null
  if (previous && previous.reportAt !== vessel.lastReportAt) {
    // A new report: start easing away the gap between the old drawn pose and the new one.
    ease = { dx: previous.x - target.x, dy: previous.y - target.y, since: serverNow }
  }
  const elapsed = ease ? (serverNow - ease.since) / EASE_MS : 1
  if (!ease || elapsed >= 1) {
    return { ...target, yaw, reportAt: vessel.lastReportAt, ease: null }
  }
  const remaining = 1 - smoothstep(Math.max(0, elapsed))
  return {
    x: target.x + ease.dx * remaining,
    y: target.y + ease.dy * remaining,
    yaw,
    reportAt: vessel.lastReportAt,
    ease,
  }
}

/** Dead reckoning: along course (or heading) at speed over ground, for at most `GLIDE_CAP_MS`. */
function glide(vessel: Vessel, serverNow: number): { x: number; y: number } {
  const degrees = vessel.cog ?? vessel.heading
  if (degrees === null || !vessel.sog) return { x: vessel.x, y: vessel.y }
  const seconds = Math.min(Math.max(0, serverNow - vessel.lastReportAt), GLIDE_CAP_MS) / 1_000
  const speed = vessel.sog * METRES_PER_SECOND_PER_KNOT
  const course = (degrees * Math.PI) / 180
  return {
    x: vessel.x + Math.sin(course) * speed * seconds,
    y: vessel.y + Math.cos(course) * speed * seconds,
  }
}

const smoothstep = (t: number) => t * t * (3 - 2 * t)
