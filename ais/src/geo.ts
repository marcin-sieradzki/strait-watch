/**
 * The one projection the bake, the worker and the web scene share (ADR 0011): ETRS89 / UTM zone
 * 32N, in metres. x is easting and y is northing. Bornholm lies in zone 33 and is projected in
 * zone 32 on purpose.
 */

/** ETRS89 / UTM zone 32N. */
export const EPSG = 25832

/** A point in UTM 32N metres: x is easting, y is northing. */
export type Utm = { x: number; y: number }

export type LatLon = { lat: number; lon: number }

/** An axis-aligned box in UTM 32N metres. */
export type UtmBox = { minX: number; minY: number; maxX: number; maxY: number }

/** A box of latitudes and longitudes, in degrees. */
export type LatLonBox = { south: number; west: number; north: number; east: number }

// Boxes: every test counts the edges as inside, so boxes that only touch meet.

/** Whether `p` lies inside `box`, edges included. */
export function boxContains(box: UtmBox, p: Utm): boolean {
  return p.x >= box.minX && p.x <= box.maxX && p.y >= box.minY && p.y <= box.maxY
}

/** Whether two boxes overlap or touch. */
export function boxesMeet(a: UtmBox, b: UtmBox): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY
}

/** The point halfway along each axis of `box`. */
export function boxCentre(box: UtmBox): Utm {
  return { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }
}

/** The smallest box holding every point (an inside-out, infinite box when there are none). */
export function boxAround(points: Iterable<Utm>): UtmBox {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const { x, y } of points) {
    box.minX = Math.min(box.minX, x)
    box.minY = Math.min(box.minY, y)
    box.maxX = Math.max(box.maxX, x)
    box.maxY = Math.max(box.maxY, y)
  }
  return box
}

/** Whether two lat/lon boxes overlap or touch. */
export function latLonBoxesMeet(a: LatLonBox, b: LatLonBox): boolean {
  return a.west <= b.east && a.east >= b.west && a.south <= b.north && a.north >= b.south
}

// GRS80, the ETRS89 ellipsoid, and the UTM zone 32 constants.
const A_AXIS = 6_378_137
const FLATTENING = 1 / 298.257222101
const K0 = 0.9996
const LON0 = (9 * Math.PI) / 180
const FALSE_EASTING = 500_000

// Krüger's series in the third flattening n, to third order: about a millimetre within 3000 km of
// the central meridian, far wider than the Watch Area.
const N = FLATTENING / (2 - FLATTENING)
const RECTIFYING_RADIUS = (A_AXIS / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64)
const ECCENTRICITY = (2 * Math.sqrt(N)) / (1 + N)
const ALPHA = [
  N / 2 - (2 * N ** 2) / 3 + (5 * N ** 3) / 16,
  (13 * N ** 2) / 48 - (3 * N ** 3) / 5,
  (61 * N ** 3) / 240,
]
const BETA = [
  N / 2 - (2 * N ** 2) / 3 + (37 * N ** 3) / 96,
  N ** 2 / 48 + N ** 3 / 15,
  (17 * N ** 3) / 480,
]
const DELTA = [
  2 * N - (2 * N ** 2) / 3 - 2 * N ** 3,
  (7 * N ** 2) / 3 - (8 * N ** 3) / 5,
  (56 * N ** 3) / 15,
]

const toRad = (deg: number) => (deg * Math.PI) / 180
const toDeg = (rad: number) => (rad * 180) / Math.PI

/** Projects a WGS84/ETRS89 lat/lon (degrees) to UTM 32N metres. */
export function toUtm(lat: number, lon: number): Utm {
  const phi = toRad(lat)
  const dLon = toRad(lon) - LON0
  const sinPhi = Math.sin(phi)
  const t = Math.sinh(Math.atanh(sinPhi) - ECCENTRICITY * Math.atanh(ECCENTRICITY * sinPhi))
  const xi = Math.atan(t / Math.cos(dLon))
  const eta = Math.atanh(Math.sin(dLon) / Math.sqrt(1 + t * t))
  let x = eta
  let y = xi
  ALPHA.forEach((alpha, i) => {
    const j = 2 * (i + 1)
    x += alpha * Math.cos(j * xi) * Math.sinh(j * eta)
    y += alpha * Math.sin(j * xi) * Math.cosh(j * eta)
  })
  return { x: FALSE_EASTING + K0 * RECTIFYING_RADIUS * x, y: K0 * RECTIFYING_RADIUS * y }
}

/** The inverse of `toUtm`: UTM 32N metres back to lat/lon in degrees. */
export function fromUtm(x: number, y: number): LatLon {
  const xi = y / (K0 * RECTIFYING_RADIUS)
  const eta = (x - FALSE_EASTING) / (K0 * RECTIFYING_RADIUS)
  let xiP = xi
  let etaP = eta
  BETA.forEach((beta, i) => {
    const j = 2 * (i + 1)
    xiP -= beta * Math.sin(j * xi) * Math.cosh(j * eta)
    etaP -= beta * Math.cos(j * xi) * Math.sinh(j * eta)
  })
  const chi = Math.asin(Math.sin(xiP) / Math.cosh(etaP))
  let phi = chi
  DELTA.forEach((delta, i) => {
    phi += delta * Math.sin(2 * (i + 1) * chi)
  })
  return { lat: toDeg(phi), lon: toDeg(LON0 + Math.atan(Math.sinh(etaP) / Math.cos(xiP))) }
}

/**
 * The Watch Area: Skagerrak, Kattegat, the Belts, Øresund and the western Baltic with Bornholm.
 * `utm` is the smallest metre box that holds the whole lat/lon box.
 */
export const WATCH_AREA: { latLon: LatLonBox; utm: UtmBox } = (() => {
  const latLon = { south: 54.4, west: 7.5, north: 58.0, east: 15.3 }
  return { latLon, utm: boundsOfLatLonBox(latLon) }
})()

/** Whether a lat/lon lies inside the Watch Area, edges included. */
export function isInWatchArea(lat: number, lon: number): boolean {
  return latLonBoxesMeet(WATCH_AREA.latLon, { south: lat, west: lon, north: lat, east: lon })
}

/**
 * The fixed origin the scene subtracts so float32 GPU buffers keep their precision: a round point
 * near the middle of the Watch Area.
 */
export const SCENE_ORIGIN: Utm = { x: 656_000, y: 6_237_000 }

/** UTM 32N metres to scene metres, relative to `SCENE_ORIGIN`. */
export function toScene(x: number, y: number): Utm {
  return { x: x - SCENE_ORIGIN.x, y: y - SCENE_ORIGIN.y }
}

export type StraitId = 'oresund' | 'storebaelt' | 'lillebaelt' | 'skagen'

/**
 * A Strait: one of the fixed narrow waters with its own Close-up (ADR 0005). The web app frames
 * the Close-up's camera on `extent`.
 */
export type Strait = {
  id: StraitId
  name: string
  centre: Utm
  extent: UtmBox
}

/** Half the side of a Close-up's square extent, in metres. */
const CLOSE_UP_HALF_SIDE = 10_000

function strait(id: StraitId, name: string, centre: Utm): Strait {
  return {
    id,
    name,
    centre,
    extent: {
      minX: centre.x - CLOSE_UP_HALF_SIDE,
      minY: centre.y - CLOSE_UP_HALF_SIDE,
      maxX: centre.x + CLOSE_UP_HALF_SIDE,
      maxY: centre.y + CLOSE_UP_HALF_SIDE,
    },
  }
}

/**
 * The Strait registry, the one place each Strait is defined. Centres are the prototype's close-up
 * centres (home-repo PR 5) in metres. Adding a Strait is one entry plus a re-bake.
 */
export const STRAITS: readonly Strait[] = [
  strait('oresund', 'Øresund', { x: 728_031, y: 6_215_462 }),
  strait('storebaelt', 'Storebælt', { x: 628_779, y: 6_133_391 }),
  strait('lillebaelt', 'Lillebælt', { x: 546_746, y: 6_150_682 }),
  strait('skagen', 'Skagen', { x: 596_471, y: 6_399_804 }),
]

/** The registry's entry for a Strait. */
export function straitById(id: StraitId): Strait {
  const found = STRAITS.find((s) => s.id === id)
  if (!found) throw new Error(`No Strait ${id} in the registry`)
  return found
}

/**
 * The Strait a position is in: the one whose Close-up extent holds it, edges included, or null
 * outside every Strait. The extents don't overlap, so there is at most one. Picking a Vessel flies
 * into this Strait's Close-up, or centres the Overview on the Vessel when it is null.
 */
export function straitAt(p: Utm): StraitId | null {
  return STRAITS.find(({ extent }) => boxContains(extent, p))?.id ?? null
}

/** The metre box holding a lat/lon box, found by sampling its edges (they curve in UTM). */
function boundsOfLatLonBox(box: LatLonBox): UtmBox {
  const { south, west, north, east } = box
  const edgePoints: Utm[] = []
  const steps = 200
  for (let i = 0; i <= steps; i++) {
    const f = i / steps
    const lon = west + f * (east - west)
    const lat = south + f * (north - south)
    edgePoints.push(toUtm(south, lon), toUtm(north, lon), toUtm(lat, west), toUtm(lat, east))
  }
  const { minX, minY, maxX, maxY } = boxAround(edgePoints)
  return {
    minX: Math.floor(minX),
    minY: Math.floor(minY),
    maxX: Math.ceil(maxX),
    maxY: Math.ceil(maxY),
  }
}
