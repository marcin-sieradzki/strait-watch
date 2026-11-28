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
export const WATCH_AREA: {
  latLon: { south: number; west: number; north: number; east: number }
  utm: UtmBox
} = (() => {
  const latLon = { south: 54.4, west: 7.5, north: 58.0, east: 15.3 }
  return { latLon, utm: boundsOfLatLonBox(latLon) }
})()

/** Whether a lat/lon lies inside the Watch Area. */
export function isInWatchArea(lat: number, lon: number): boolean {
  const { south, west, north, east } = WATCH_AREA.latLon
  return lat >= south && lat <= north && lon >= west && lon <= east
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
 * A Strait: one of the fixed narrow waters with its own Close-up (ADR 0005). `closeUpDistance` is
 * how far, in metres, the Close-up camera stands from the centre: wide Straits need a wider shot to
 * show both shores.
 */
export type Strait = {
  id: StraitId
  name: string
  centre: Utm
  extent: UtmBox
  closeUpDistance: number
}

/** Half the side of a Close-up's square extent, in metres. */
const CLOSE_UP_HALF_SIDE = 10_000

function strait(id: StraitId, name: string, centre: Utm, closeUpDistance: number): Strait {
  return {
    id,
    name,
    centre,
    closeUpDistance,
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
 * centres (home-repo PR 5) in metres, and their camera distances are the prototype's close shots.
 * Adding a Strait is one entry plus a re-bake.
 */
export const STRAITS: readonly Strait[] = [
  strait('oresund', 'Øresund', { x: 728_031, y: 6_215_462 }, 6_000),
  strait('storebaelt', 'Storebælt', { x: 628_779, y: 6_133_391 }, 8_000),
  strait('lillebaelt', 'Lillebælt', { x: 546_746, y: 6_150_682 }, 3_800),
  strait('skagen', 'Skagen', { x: 596_471, y: 6_399_804 }, 5_500),
]

/** The registry's entry for a Strait. */
export function straitById(id: StraitId): Strait {
  const found = STRAITS.find((s) => s.id === id)
  if (!found) throw new Error(`No Strait ${id} in the registry`)
  return found
}

/** The metre box holding a lat/lon box, found by sampling its edges (they curve in UTM). */
function boundsOfLatLonBox(box: {
  south: number
  west: number
  north: number
  east: number
}): UtmBox {
  const { south, west, north, east } = box
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const steps = 200
  for (let i = 0; i <= steps; i++) {
    const f = i / steps
    const lon = west + f * (east - west)
    const lat = south + f * (north - south)
    const edgePoints: [number, number][] = [
      [south, lon],
      [north, lon],
      [lat, west],
      [lat, east],
    ]
    for (const [la, lo] of edgePoints) {
      const { x, y } = toUtm(la, lo)
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
  return {
    minX: Math.floor(minX),
    minY: Math.floor(minY),
    maxX: Math.ceil(maxX),
    maxY: Math.ceil(maxY),
  }
}
