import {
  straitAt,
  type Mmsi,
  type StraitId,
  type Vessel,
  type VesselClass,
} from '@strait-watch/ais'

/** One Vessel as a row of the Vessel table. */
export type VesselRow = {
  mmsi: Mmsi
  /** The broadcast name, or "MMSI 219000001" when it sends none. */
  name: string
  vesselClass: VesselClass
  /** Speed over ground, knots; null until reported. */
  sog: number | null
  /** The Strait it is in, or null outside every Strait. */
  strait: StraitId | null
  lastReportAt: number
}

export function vesselRow(vessel: Vessel): VesselRow {
  return {
    mmsi: vessel.mmsi,
    name: vessel.name ?? `MMSI ${vessel.mmsi}`,
    vesselClass: vessel.vesselClass,
    sog: vessel.sog,
    strait: straitAt(vessel),
    lastReportAt: vessel.lastReportAt,
  }
}

/**
 * The rows the table lists: every Vessel in the Overview, and only those in the Strait in a
 * Close-up (`strait`), so the list follows what the scene shows.
 */
export function vesselRows(vessels: readonly Vessel[], strait: StraitId | null): VesselRow[] {
  const rows = vessels.map(vesselRow)
  return strait === null ? rows : rows.filter((row) => row.strait === strait)
}
