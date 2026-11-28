import { STRAITS, WATCH_AREA, closeUpFileName } from '@strait-watch/ais'
import type { LandFileSpec } from './bake.ts'

/**
 * What `npm run bake` writes into `web/public/land`: the Overview over the whole Watch Area,
 * simplified to about 150 m, then one Close-up per Strait in the registry over its extent,
 * simplified to about 5 m (harbours, piers and small islands), so a new Strait needs only its
 * registry entry and a re-bake.
 */
export const LAND_FILES: LandFileSpec[] = [
  { name: 'overview', extent: WATCH_AREA.utm, tolerance: 150 },
  ...STRAITS.map((strait) => ({
    name: closeUpFileName(strait.id),
    extent: strait.extent,
    tolerance: 5,
  })),
]
