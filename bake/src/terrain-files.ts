import { STRAITS, WATCH_AREA, closeUpFileName, type Strait } from '@strait-watch/ais'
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
    exaggeration: 8,
    maxExtra: 4,
  }
}

/**
 * What `npm run bake` writes into `web/public/terrain`. The Overview covers the Watch Area at the
 * prototype's ~690 m spacing from Terrarium zoom 9, drawn ×12. Then one Close-up per Strait in the
 * registry, so a new Strait needs only its registry entry and a re-bake. The phone Overview joins
 * this list as its own entry.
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
  ...STRAITS.map(closeUpFile),
]
