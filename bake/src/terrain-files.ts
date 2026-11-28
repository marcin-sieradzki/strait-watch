import {
  CLOSE_UP_EXAGGERATION,
  OVERVIEW_EXAGGERATION,
  STRAITS,
  WATCH_AREA,
  closeUpFileName,
  type Strait,
} from '@strait-watch/ais'
import type { TerrainFileSpec } from './bake.ts'

/**
 * A Strait's Close-up: its extent from the registry at the prototype's ~21 m spacing from Terrarium
 * zoom 13, drawn ×8, with up to four extra beads on a steep face.
 */
export function closeUpFile(strait: Strait): TerrainFileSpec {
  return {
    name: closeUpFileName(strait.id),
    extent: strait.extent,
    spacing: 21,
    demZoom: 13,
    exaggeration: CLOSE_UP_EXAGGERATION,
    maxExtra: 4,
  }
}

const OVERVIEW: TerrainFileSpec = {
  name: 'overview',
  extent: WATCH_AREA.utm,
  spacing: 690,
  demZoom: 9,
  exaggeration: OVERVIEW_EXAGGERATION,
  maxExtra: 1,
}

/**
 * What `npm run bake` writes into `web/public/terrain`. The Overview covers the Watch Area at the
 * prototype's ~690 m spacing from Terrarium zoom 9, drawn ×12. The phone Overview covers the same
 * area at twice the spacing each way, about a quarter of the points, from the same DEM tiles (the
 * web app picks it: `web/src/terrain/overview-file.ts`). Then one Close-up per Strait in the
 * registry, so a new Strait needs only its registry entry and a re-bake.
 */
export const TERRAIN_FILES: TerrainFileSpec[] = [
  OVERVIEW,
  { ...OVERVIEW, name: 'overview-phone', spacing: OVERVIEW.spacing * 2 },
  ...STRAITS.map(closeUpFile),
]
