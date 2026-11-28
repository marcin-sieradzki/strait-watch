import { SCENE_ORIGIN, type Vessel } from '@strait-watch/ais'

/** A Vessel for tests: every optional field unknown, at the scene origin, unless `fields` say. */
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
