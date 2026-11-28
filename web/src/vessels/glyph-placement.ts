import { toScene, type Mmsi, type Vessel } from '@strait-watch/ais'
import { PerspectiveCamera, Vector3, type Camera } from 'three'
import { FOV } from '../scene/frame.ts'
import { seaLevelPoint } from '../scene/space.ts'
import { glyphScale } from './glyph-pose.ts'
import { GLYPH_BEAM } from './glyphs.ts'

/** Instances each Vessel layer's mesh holds; the whole Watch Area has under a thousand Vessels. */
export const VESSEL_CAPACITY = 4_096

/** How a frame sees the Vessels. */
export type VesselView = {
  camera: Camera
  /** The canvas height, CSS px. */
  viewportHeight: number
  /** The shortest a glyph may look on screen, CSS px. */
  minPixels: number
  /** The picked Vessel, drawn never shorter on screen than `PICKED_MIN_PIXELS`, so it shows in a
   * Close-up where the others are at true length. */
  picked?: Mmsi | null
}

/**
 * Where a Vessel's glyph goes this frame: its spot on the sea written into `position`, and the
 * scale of its one-metre glyph written into `scale` (`glyphScale`: x across, y up, z bow to
 * stern), as the view's camera sees it.
 */
export function placeGlyph(
  vessel: Pick<Vessel, 'x' | 'y' | 'length' | 'vesselClass'>,
  { camera, viewportHeight, minPixels }: VesselView,
  position: Vector3,
  scale: Vector3,
): void {
  const at = toScene(vessel.x, vessel.y)
  seaLevelPoint(at.x, at.y, 0, position)
  const fov = camera instanceof PerspectiveCamera ? camera.fov : FOV
  const { x, y, z } = glyphScale(
    vessel,
    { fov, viewportHeight, distance: camera.position.distanceTo(position), minPixels },
    GLYPH_BEAM,
  )
  scale.set(x, y, z)
}
