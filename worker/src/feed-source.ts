import type { Mmsi, Vessel } from '@strait-watch/ais'

/** A Position Report, parsed: lat/lon in degrees, "not available" values as null. */
export type PositionReport = {
  kind: 'position'
  mmsi: Mmsi
  lat: number
  lon: number
  cog: number | null
  sog: number | null
  heading: number | null
  navStatus: number | null
}

/** Transponder Facts and Crew-entered Voyage fields. A field is present only when the message
 * carries a value for it. */
export type TransponderFacts = Partial<
  Pick<
    Vessel,
    'name' | 'callSign' | 'imo' | 'shipType' | 'length' | 'beam' | 'destination' | 'eta' | 'draught'
  >
>

export type TransponderFactsMessage = { kind: 'facts'; mmsi: Mmsi; facts: TransponderFacts }

/** What a Feed Source yields. */
export type AisMessage = PositionReport | TransponderFactsMessage

/**
 * Where AIS messages come from: a Capture replay or the live aisstream socket. The rest of the
 * worker can't tell which one runs.
 */
export type FeedSource = {
  /** Calls `onMessage` with each parsed message, and `onReceived` once per raw aisstream message,
   * junk that yields nothing included. */
  start(onMessage: (message: AisMessage) => void, onReceived?: () => void): void
  stop(): void
}
