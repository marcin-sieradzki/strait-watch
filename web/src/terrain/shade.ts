/**
 * Each bead's grey, ported from the prototype (home-repo PR 5): Lambert from a low raking light
 * off the north-west, a cavity term that brightens ridges and darkens hollows, and a little
 * noise. The file holds positions only, so the terrain's slope is read back from the points
 * themselves, binned on the file's sampling grid; sea cells count as sea level.
 */

/** The prototype's light, in scene axes (x east, y up, z south). */
const LIGHT = (() => {
  const [x, y, z] = [-0.72, 0.5, 0.18]
  const length = Math.hypot(x, y, z)
  return [x / length, y / length, z / length] as const
})()
const CAVITY_REACH = 3

/**
 * `points` holds east, north, height triplets in metres; returns one grey per point, lit as if
 * the land were `lightExaggeration` times taller, so relief reads (the prototype lit the Overview
 * ×60 and the Close-ups ×22, far steeper than it drew them).
 */
export function shadeTerrain(
  spacing: number,
  points: Float32Array,
  lightExaggeration: number,
): Float32Array {
  const count = points.length / 3
  const shade = new Float32Array(count)
  if (count === 0) return shade
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < count; i++) {
    minX = Math.min(minX, points[i * 3]!)
    maxX = Math.max(maxX, points[i * 3]!)
    minY = Math.min(minY, points[i * 3 + 1]!)
    maxY = Math.max(maxY, points[i * 3 + 1]!)
  }
  const cols = Math.floor((maxX - minX) / spacing) + 1
  const rows = Math.floor((maxY - minY) / spacing) + 1
  const grid = new Float32Array(cols * rows)
  const cellOf = (i: number) => {
    const c = Math.floor((points[i * 3]! - minX) / spacing)
    const r = Math.floor((points[i * 3 + 1]! - minY) / spacing)
    return [c, r] as const
  }
  for (let i = 0; i < count; i++) {
    const [c, r] = cellOf(i)
    grid[r * cols + c] = Math.max(grid[r * cols + c]!, points[i * 3 + 2]!)
  }
  const at = (c: number, r: number) =>
    c < 0 || c >= cols || r < 0 || r >= rows ? 0 : grid[r * cols + c]!

  const k = lightExaggeration / (2 * spacing)
  for (let i = 0; i < count; i++) {
    const [c, r] = cellOf(i)
    const h = points[i * 3 + 2]!
    // Rows run north, scene z runs south.
    const dx = (at(c + 1, r) - at(c - 1, r)) * k
    const dz = (at(c, r - 1) - at(c, r + 1)) * k
    const length = Math.hypot(dx, 1, dz)
    const lit = Math.max(0, (-dx * LIGHT[0] + LIGHT[1] - dz * LIGHT[2]) / length)
    const around =
      (at(c - CAVITY_REACH, r) +
        at(c + CAVITY_REACH, r) +
        at(c, r - CAVITY_REACH) +
        at(c, r + CAVITY_REACH)) /
      4
    const cavity = Math.min(1, Math.max(-1, (h - around) * lightExaggeration * 0.06))
    const value = 0.38 + 0.66 * lit ** 1.3 + 0.1 * cavity + (noise(i) - 0.5) * 0.05
    shade[i] = Math.min(1, Math.max(0.22, value))
  }
  return shade
}

/** A repeatable 0–1 hash of a point's index, so the noise is the same on every load. */
function noise(i: number): number {
  let t = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b)
  t ^= t >>> 13
  t = Math.imul(t, 0xc2b2ae35)
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296
}
