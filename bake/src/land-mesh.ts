/**
 * Land polygons, projected to UTM 32N, to one flat triangle mesh of the land inside an extent:
 * clipped to the extent, the overlapping split pieces unioned so no ground is covered twice,
 * simplified to the file's tolerance, and triangulated. Clipping and union are polygon-clipping's
 * (Martinez–Rueda sweep line); triangulation is earcut's; the simplification is Douglas–Peucker.
 *
 * The extent is worked in square tiles, so no one union holds the whole coast (polygon-clipping
 * gives up past about a million sweep events). Simplifying keeps every vertex on a tile's edge, so
 * the land on either side of an edge meets it at the same points and the tiles join without a seam.
 */
import type { UtmBox } from '@strait-watch/ais'
import earcut from 'earcut'
import polygonClipping, { type MultiPolygon, type Pair, type Ring } from 'polygon-clipping'
import type { Polygon } from './sources.ts'

export type LandMesh = { vertices: Float64Array; triangles: Uint32Array }

/**
 * The share of the tolerance each piece is simplified to before the union: it cuts the pieces'
 * vertices, so the union stays quick, while keeping well inside the ~55 m the pieces overlap.
 */
const PRE_SIMPLIFY = 0.25
/** A tile's side, in tolerances: 60 km for the Overview, 2 km for a Close-up. */
const TILE_TOLERANCES = 400
/** How close to a tile's edge, in metres, a vertex counts as on it. */
const ON_EDGE = 1e-6

type Piece = { polygon: Ring[]; box: UtmBox }

/**
 * `polygons` holds rings of UTM x, y pairs, outer ring first. `tolerance` is how far, in metres,
 * the simplified coast may stray from the polygons; an island or hole smaller than a tolerance
 * square is dropped.
 */
export function landMesh(polygons: Polygon[], extent: UtmBox, tolerance: number): LandMesh {
  const pieces: Piece[] = []
  for (const [outer, ...holes] of polygons) {
    const shell = outer && simplifyRing(toPairs(outer), tolerance * PRE_SIMPLIFY)
    if (!shell) continue
    const kept = holes
      .map((hole) => simplifyRing(toPairs(hole), tolerance * PRE_SIMPLIFY))
      .filter((hole) => hole !== null)
    const box = boxOf(shell)
    if (meets(box, extent)) pieces.push({ polygon: [shell, ...kept], box })
  }

  const vertices: number[] = []
  const triangles: number[] = []
  const side = tolerance * TILE_TOLERANCES
  const columns = Math.max(1, Math.ceil((extent.maxX - extent.minX) / side))
  const rows = Math.max(1, Math.ceil((extent.maxY - extent.minY) / side))
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const tile: UtmBox = {
        minX: extent.minX + c * side,
        minY: extent.minY + r * side,
        maxX: Math.min(extent.maxX, extent.minX + (c + 1) * side),
        maxY: Math.min(extent.maxY, extent.minY + (r + 1) * side),
      }
      for (const polygon of tileLand(pieces, tile, tolerance)) {
        const flat: number[] = []
        const holeStarts: number[] = []
        polygon.forEach((ring, k) => {
          if (k > 0) holeStarts.push(flat.length / 2)
          // polygon-clipping closes each ring by repeating its first point.
          for (let i = 0; i < ring.length - 1; i++) flat.push(ring[i]![0], ring[i]![1])
        })
        const base = vertices.length / 2
        for (const index of earcut(flat, holeStarts)) triangles.push(base + index)
        for (const value of flat) vertices.push(value)
      }
    }
  }
  return { vertices: Float64Array.from(vertices), triangles: Uint32Array.from(triangles) }
}

/** The land inside one tile: the pieces clipped to it, unioned, simplified and untangled. */
function tileLand(pieces: Piece[], tile: UtmBox, tolerance: number): MultiPolygon {
  const box: Ring = [
    [tile.minX, tile.minY],
    [tile.maxX, tile.minY],
    [tile.maxX, tile.maxY],
    [tile.minX, tile.maxY],
    [tile.minX, tile.minY],
  ]
  const clipped: MultiPolygon = []
  for (const piece of pieces) {
    if (meets(piece.box, tile)) clipped.push(...polygonClipping.intersection(piece.polygon, [box]))
  }
  if (clipped.length === 0) return []

  const onEdge = ([x, y]: Pair) =>
    Math.abs(x - tile.minX) < ON_EDGE ||
    Math.abs(x - tile.maxX) < ON_EDGE ||
    Math.abs(y - tile.minY) < ON_EDGE ||
    Math.abs(y - tile.maxY) < ON_EDGE
  // A ring cut by the tile's edge is kept whatever its size: its other part lies in the next tile.
  const big = (ring: Ring) => ring.some(onEdge) || Math.abs(ringArea(ring)) >= tolerance ** 2
  const simplified: MultiPolygon = []
  for (const [outer, ...holes] of polygonClipping.union(clipped[0]!, ...clipped.slice(1))) {
    const shell = simplifyRing(outer!, tolerance, onEdge)
    if (!shell || !big(shell)) continue
    const kept = holes
      .map((hole) => simplifyRing(hole, tolerance, onEdge))
      .filter((hole): hole is Ring => hole !== null && big(hole))
    simplified.push([shell, ...kept])
  }
  if (simplified.length === 0) return []
  // Simplifying can make a ring cross itself or a neighbour; a second union untangles them.
  return polygonClipping.union(simplified)
}

function boxOf(ring: Ring): UtmBox {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const [x, y] of ring) {
    box.minX = Math.min(box.minX, x)
    box.minY = Math.min(box.minY, y)
    box.maxX = Math.max(box.maxX, x)
    box.maxY = Math.max(box.maxY, y)
  }
  return box
}

function meets(a: UtmBox, b: UtmBox): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY
}

function toPairs(ring: Float64Array): Ring {
  const pairs: Ring = []
  for (let k = 0; k < ring.length; k += 2) pairs.push([ring[k]!, ring[k + 1]!])
  return pairs
}

/**
 * Douglas–Peucker on a ring (closed or not; returned closed). Every point `pinned` names is kept,
 * and the ring is simplified between them; with none pinned it is split at its first point and the
 * point farthest from it. Null when fewer than three corners survive.
 */
function simplifyRing(
  ring: Ring,
  tolerance: number,
  pinned: (point: Pair) => boolean = () => false,
): Ring | null {
  const points = samePoint(ring[0]!, ring.at(-1)!) ? ring.slice(0, -1) : ring
  const n = points.length
  if (n < 3) return null
  let anchors: number[] = []
  for (let k = 0; k < n; k++) if (pinned(points[k]!)) anchors.push(k)
  if (anchors.length === 0) {
    let far = 0
    let farthest = -1
    for (let k = 1; k < n; k++) {
      const d = (points[k]![0] - points[0]![0]) ** 2 + (points[k]![1] - points[0]![1]) ** 2
      if (d > farthest) {
        farthest = d
        far = k
      }
    }
    anchors = [0, far]
  }
  const keep = new Uint8Array(n)
  for (const k of anchors) keep[k] = 1
  const at = (k: number) => points[k % n]!
  // Each stretch from one anchor to the next, the last wrapping round to the first.
  const stack: [number, number][] = anchors.map((k, i) => [
    k,
    i + 1 < anchors.length ? anchors[i + 1]! : anchors[0]! + n,
  ])
  while (stack.length > 0) {
    const [first, last] = stack.pop()!
    let worst = 0
    let index = -1
    for (let k = first + 1; k < last; k++) {
      const d = distanceToSegment(at(k), at(first), at(last))
      if (d > worst) {
        worst = d
        index = k
      }
    }
    if (index !== -1 && worst > tolerance) {
      keep[index % n] = 1
      stack.push([first, index], [index, last])
    }
  }
  const out: Ring = []
  for (let k = 0; k < n; k++) if (keep[k]) out.push(points[k]!)
  if (out.length < 3) return null
  out.push(out[0]!)
  return out
}

function samePoint(a: Pair, b: Pair): boolean {
  return a[0] === b[0] && a[1] === b[1]
}

function distanceToSegment(p: Pair, a: Pair, b: Pair): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = dx * dx + dy * dy
  const t =
    length === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length))
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}

/** A closed ring's signed area. */
function ringArea(ring: Ring): number {
  let sum = 0
  for (let k = 0; k + 1 < ring.length; k++) {
    sum += ring[k]![0] * ring[k + 1]![1] - ring[k + 1]![0] * ring[k]![1]
  }
  return sum / 2
}
