import { WATCH_AREA } from '@strait-watch/ais'
import type { TerrainFileSpec } from './bake.ts'

/**
 * What `npm run bake` writes into `web/public/terrain`. The Overview covers the Watch Area at the
 * prototype's ~690 m spacing from Terrarium zoom 9, drawn ×12. The phone Overview and the Close-ups
 * (one per Strait in the registry) join this list as their own entries.
 */
export const TERRAIN_FILES: TerrainFileSpec[] = [
  {
    name: 'overview',
    extent: WATCH_AREA.utm,
    spacing: 690,
    demZoom: 9,
    exaggeration: 12,
    maxExtra: 1,
  },
]
