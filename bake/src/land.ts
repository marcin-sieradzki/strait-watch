/**
 * Land against sea, from the land polygons: an exact even-odd point-in-polygon test, fast enough
 * for millions of sample points against millions of coastline edges.
 *
 * The extent is cut into square cells. Each cell knows whether its centre is on land (a ray from
 * far west, counted once per row of cells) and which polygon edges cross it. A point then starts
 * from its cell centre's answer and flips it once for each edge that the short segment from the
 * centre to the point crosses, so it only ever looks at the edges in its own cell.
 */
import type { UtmBox } from '@strait-watch/ais'

export type Land = { isLand(x: number, y: number): boolean }

/**
 * Indexes rings of x, y pairs (UTM 32N metres; closed or not, holes and split pieces alike) for
 * points inside `extent`. Edges outside the extent still count towards the rays.
 */
export function indexLand(rings: Float64Array[], extent: UtmBox, cellSize: number): Land {
  const nx = Math.max(1, Math.ceil((extent.maxX - extent.minX) / cellSize))
  const ny = Math.max(1, Math.ceil((extent.maxY - extent.minY) / cellSize))

  // Every edge whose y-span meets the extent's: [ax, ay, bx, by].
  const edgeList: number[] = []
  for (const ring of rings) {
    const n = ring.length / 2
    for (let k = 0; k < n; k++) {
      const ax = ring[k * 2]!
      const ay = ring[k * 2 + 1]!
      const bx = ring[((k + 1) % n) * 2]!
      const by = ring[((k + 1) % n) * 2 + 1]!
      if (ax === bx && ay === by) continue
      if (Math.max(ay, by) < extent.minY || Math.min(ay, by) > extent.maxY) continue
      edgeList.push(ax, ay, bx, by)
    }
  }
  const edges = Float64Array.from(edgeList)
  const edgeCount = edges.length / 4

  const col = (x: number) => Math.floor((x - extent.minX) / cellSize)
  const row = (y: number) => Math.floor((y - extent.minY) / cellSize)
  const clampCol = (c: number) => Math.min(nx - 1, Math.max(0, c))
  const clampRow = (r: number) => Math.min(ny - 1, Math.max(0, r))

  // Which edges each row's centre line may cross, and which edges touch each cell (CSR lists).
  const rowCounts = new Uint32Array(ny + 1)
  const cellCounts = new Uint32Array(nx * ny + 1)
  const forEachSpan = (
    e: number,
    visit: (r0: number, r1: number, c0: number, c1: number) => void,
  ) => {
    const ax = edges[e * 4]!
    const ay = edges[e * 4 + 1]!
    const bx = edges[e * 4 + 2]!
    const by = edges[e * 4 + 3]!
    visit(
      clampRow(row(Math.min(ay, by))),
      clampRow(row(Math.max(ay, by))),
      col(Math.min(ax, bx)),
      col(Math.max(ax, bx)),
    )
  }
  for (let e = 0; e < edgeCount; e++) {
    forEachSpan(e, (r0, r1, c0, c1) => {
      for (let r = r0; r <= r1; r++) {
        rowCounts[r + 1]!++
        for (let c = clampCol(c0); c <= clampCol(c1); c++) {
          if (c < c0 || c > c1) continue
          cellCounts[r * nx + c + 1]!++
        }
      }
    })
  }
  for (let r = 0; r < ny; r++) rowCounts[r + 1]! += rowCounts[r]!
  for (let i = 0; i < nx * ny; i++) cellCounts[i + 1]! += cellCounts[i]!
  const rowEdges = new Uint32Array(rowCounts[ny]!)
  const cellEdges = new Uint32Array(cellCounts[nx * ny]!)
  const rowFill = rowCounts.slice(0, ny)
  const cellFill = cellCounts.slice(0, nx * ny)
  for (let e = 0; e < edgeCount; e++) {
    forEachSpan(e, (r0, r1, c0, c1) => {
      for (let r = r0; r <= r1; r++) {
        rowEdges[rowFill[r]!++] = e
        for (let c = clampCol(c0); c <= clampCol(c1); c++) {
          if (c < c0 || c > c1) continue
          cellEdges[cellFill[r * nx + c]!++] = e
        }
      }
    })
  }

  // Each cell centre's answer: the parity of edges crossing its row's centre line to its west.
  const centreIsLand = new Uint8Array(nx * ny)
  for (let r = 0; r < ny; r++) {
    const y = extent.minY + (r + 0.5) * cellSize
    const crossings: number[] = []
    for (let k = rowCounts[r]!; k < rowCounts[r + 1]!; k++) {
      const e = rowEdges[k]!
      const ax = edges[e * 4]!
      const ay = edges[e * 4 + 1]!
      const bx = edges[e * 4 + 2]!
      const by = edges[e * 4 + 3]!
      if (ay > y !== by > y) crossings.push(ax + ((y - ay) * (bx - ax)) / (by - ay))
    }
    crossings.sort((a, b) => a - b)
    let west = 0
    for (let c = 0; c < nx; c++) {
      const x = extent.minX + (c + 0.5) * cellSize
      while (west < crossings.length && crossings[west]! < x) west++
      centreIsLand[r * nx + c] = west % 2
    }
  }

  return {
    isLand(x, y) {
      const c = col(x)
      const r = row(y)
      if (c < 0 || c >= nx || r < 0 || r >= ny) return false
      const cx = extent.minX + (c + 0.5) * cellSize
      const cy = extent.minY + (r + 0.5) * cellSize
      let land = centreIsLand[r * nx + c] === 1
      for (let k = cellCounts[r * nx + c]!; k < cellCounts[r * nx + c + 1]!; k++) {
        const e = cellEdges[k]!
        const ax = edges[e * 4]!
        const ay = edges[e * 4 + 1]!
        const bx = edges[e * 4 + 2]!
        const by = edges[e * 4 + 3]!
        if (crosses(ax, ay, bx, by, cx, cy, x, y)) land = !land
      }
      return land
    },
  }
}

/** Whether segment a-b crosses segment c-p (a touch on one side counts consistently as that side). */
function crosses(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  px: number,
  py: number,
): boolean {
  const side = (ux: number, uy: number, vx: number, vy: number, wx: number, wy: number) =>
    (vx - ux) * (wy - uy) - (vy - uy) * (wx - ux) > 0
  return (
    side(ax, ay, bx, by, cx, cy) !== side(ax, ay, bx, by, px, py) &&
    side(cx, cy, px, py, ax, ay) !== side(cx, cy, px, py, bx, by)
  )
}
