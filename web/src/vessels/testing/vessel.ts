import { SCENE_ORIGIN, type Vessel } from '@strait-watch/ais'
import type { DrawnVessel } from '../drawn-vessels.ts'

/** A Vessel at the scene origin with nothing reported but `fields`, for tests. */
export function testVessel(mmsi: number, fields: Partial<Vessel> = {}): Vessel {
  return {
    mmsi,
    x: SCENE_ORIGIN.x,
    y: SCENE_ORIGIN.y,
    cog: null,
    sog: null,
    heading: null,
    navStatus: null,
    lastReportAt: 0,
    stale: false,
    vesselClass: 'other',
    name: null,
    callSign: null,
    imo: null,
    shipType: null,
    length: null,
    beam: null,
    destination: null,
    eta: null,
    draught: null,
    ...fields,
  }
}

/** `testVessel` as the Vessel Layer draws it, at `opacity`. */
export function drawnVessel(mmsi: number, fields: Partial<Vessel> = {}, opacity = 1): DrawnVessel {
  return { ...testVessel(mmsi, fields), opacity }
}
