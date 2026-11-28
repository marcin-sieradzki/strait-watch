import type { VesselClass } from '@strait-watch/ais'
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  SRGBColorSpace,
  Shape,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * The low-poly Vessel glyphs, after design A's 3D ships: a pointed hull with what sets each
 * Vessel Class apart on deck (container bays, tanks, passenger decks, a small wheelhouse) and a
 * bridge. Each glyph is one metre bow to stern, bow toward scene north (-z), keel at y = 0, so
 * the Vessel Layer scales it by the length to draw and turns it by `glyphYaw`.
 *
 * The scene has no lights, so each face carries its final colour in its vertex colours, shaded by
 * which way it faces, lit from above and the north-west as in design B: decks in the Vessel
 * Class's own colour, the north and west sides a darker shade of it, the south and east sides
 * darker still. The material stays white, so nothing washes the colour out.
 */

/** Each Vessel Class's glyph colour, design B's (GLOSSARY.md), as the decks show it on screen. */
export const GLYPH_COLOUR: Record<VesselClass, string> = {
  cargo: '#5b8cf0',
  tanker: '#e59a2e',
  passenger: '#ee6a3e',
  other: '#9aa6ae',
}

/** The glyph's beam, as a share of its one-metre length. */
export const GLYPH_BEAM = 0.16
const BEAM = GLYPH_BEAM
const FREEBOARD = 0.04

export function glyphGeometry(vesselClass: VesselClass): BufferGeometry {
  const parts = [hull(), ...DECK[vesselClass]()]
  const merged = mergeGeometries(parts.map((part) => part.toNonIndexed()))
  for (const part of parts) part.dispose()
  if (!merged) throw new Error(`No glyph for ${vesselClass}`)
  shadeFaces(merged, GLYPH_COLOUR[vesselClass])
  merged.computeBoundingSphere()
  return merged
}

/** A flat-bottomed hull: square stern, straight sides, a pointed bow. */
function hull(): BufferGeometry {
  const half = BEAM / 2
  const outline = new Shape()
  outline.moveTo(-half, -0.5)
  outline.lineTo(half, -0.5)
  outline.lineTo(half, 0.22)
  outline.lineTo(0, 0.5)
  outline.lineTo(-half, 0.22)
  outline.closePath()
  const shape = new ExtrudeGeometry(outline, { depth: FREEBOARD, bevelEnabled: false })
  // The outline's +y becomes the bow (-z), the extrusion becomes up (+y).
  shape.rotateX(-Math.PI / 2)
  return shape
}

/** A box `w` wide, `h` tall and `l` long, standing on the deck with its centre `z` aft of midships. */
function block(w: number, h: number, l: number, z: number): BufferGeometry {
  const box = new BoxGeometry(w, h, l)
  box.translate(0, FREEBOARD + h / 2, z)
  return box
}

/** A tank lying fore and aft on the deck. */
function tank(radius: number, l: number, z: number): BufferGeometry {
  const cylinder = new CylinderGeometry(radius, radius, l, 6)
  cylinder.rotateX(Math.PI / 2)
  cylinder.translate(0, FREEBOARD + radius * 0.8, z)
  return cylinder
}

const bridge = (h: number) => block(BEAM * 0.9, h, 0.08, 0.38)

const DECK: Record<VesselClass, () => BufferGeometry[]> = {
  // Four container bays forward of a bridge aft.
  cargo: () => [
    ...[-0.24, -0.08, 0.08, 0.24].map((z) => block(BEAM * 0.86, 0.045, 0.14, z)),
    bridge(0.1),
  ],
  // A trunk deck with three tanks along it, bridge aft.
  tanker: () => [
    block(BEAM * 0.5, 0.012, 0.66, -0.02),
    ...[-0.24, 0, 0.24].map((z) => tank(BEAM * 0.3, 0.2, z)),
    bridge(0.09),
  ],
  // Two tiers of passenger decks along most of the hull, a funnel on top.
  passenger: () => [
    block(BEAM * 0.92, 0.05, 0.7, 0.05),
    (() => {
      const upper = block(BEAM * 0.76, 0.04, 0.5, 0.08)
      upper.translate(0, 0.05, 0)
      return upper
    })(),
    (() => {
      const funnel = block(BEAM * 0.3, 0.05, 0.08, 0.2)
      funnel.translate(0, 0.09, 0)
      return funnel
    })(),
  ],
  // A small wheelhouse amidships.
  other: () => [block(BEAM * 0.6, 0.07, 0.18, 0.05)],
}

/**
 * Writes each face's colour into its vertex colours: `colour` (sRGB) scaled by how much light the
 * face catches, from above and the north-west (scene west is -x, north is -z). Scaling the sRGB
 * channels keeps the hue; three reads vertex colours as linear, so they are stored converted.
 */
function shadeFaces(geometry: BufferGeometry, colour: string): void {
  geometry.computeVertexNormals()
  const normals = geometry.getAttribute('normal')
  const base = new Color(colour).convertLinearToSRGB()
  const shaded = new Color()
  const colours = new Float32Array(normals.count * 3)
  for (let i = 0; i < normals.count; i++) {
    const up = normals.getY(i)
    const side = -0.5 * normals.getX(i) - 0.5 * normals.getZ(i)
    const light = Math.min(1, Math.max(0.42, 0.62 + 0.38 * up + 0.16 * side))
    shaded.setRGB(base.r * light, base.g * light, base.b * light, SRGBColorSpace)
    colours.set([shaded.r, shaded.g, shaded.b], i * 3)
  }
  geometry.setAttribute('color', new BufferAttribute(colours, 3))
}
