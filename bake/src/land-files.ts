import { STRAITS, WATCH_AREA, closeUpFileName } from '@strait-watch/ais'
import type { LandFileSpec } from './bake.ts'

/**
 * How far past the Watch Area, on every side, the Overview's land reaches: about 150 km, so the
 * straight cut through Sweden, Norway and Germany falls far out in the mist (the scene fades the
 * Overview's land out over most of this margin) and never shows as a hard edge. The Watch Area
 * itself, which governs the Vessels and the camera, stays as it is.
 */
export const OVERVIEW_MARGIN = 150_000

const { minX, minY, maxX, maxY } = WATCH_AREA.utm

/**
 * What `npm run bake` writes into `web/public/land`: the Overview over the whole Watch Area and
 * `OVERVIEW_MARGIN` beyond, simplified to about 150 m, then one Close-up per Strait in the registry over its extent,
 * simplified to about 5 m (harbours, piers and small islands), so a new Strait needs only its
 * registry entry and a re-bake.
 */
export const LAND_FILES: LandFileSpec[] = [
  {
    name: 'overview',
    extent: {
      minX: minX - OVERVIEW_MARGIN,
      minY: minY - OVERVIEW_MARGIN,
      maxX: maxX + OVERVIEW_MARGIN,
      maxY: maxY + OVERVIEW_MARGIN,
    },
    tolerance: 150,
  },
  ...STRAITS.map((strait) => ({
    name: closeUpFileName(strait.id),
    extent: strait.extent,
    tolerance: 5,
  })),
]
