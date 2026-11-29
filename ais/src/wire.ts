/**
 * The worker's wire format (spec #2), defined once so the worker and the web app can't disagree.
 * The worker streams Server-Sent Events (ADR 0006): one `snapshot` per connection, then a `batch`
 * each second when something changed, and a comment-only heartbeat every 15 seconds. Positions are
 * UTM 32N metres (ADR 0011). Times are epoch milliseconds on the worker's clock.
 */

/** A Vessel's identity: its 9-digit MMSI. */
export type Mmsi = number

/** The display group a Vessel's AIS ship type falls into. */
export type VesselClass = 'cargo' | 'tanker' | 'passenger' | 'other'

/** The Crew-entered Voyage ETA as the transponder sends it: no year, UTC. */
export type Eta = { month: number; day: number; hour: number; minute: number }

/**
 * One Vessel as browsers receive it: the latest Position Report merged with the Transponder Facts
 * and Crew-entered Voyage. `null` means the transponder hasn't said, or sent "not available".
 */
export type Vessel = {
  mmsi: Mmsi
  /** UTM 32N easting, metres. */
  x: number
  /** UTM 32N northing, metres. */
  y: number
  /** Course over ground, degrees true. */
  cog: number | null
  /** Speed over ground, knots. */
  sog: number | null
  /** True heading, degrees. */
  heading: number | null
  /** The AIS navigational status code (0 under way using engine, 1 at anchor, 5 moored, ...). */
  navStatus: number | null
  /** When the worker received the latest Position Report, epoch ms. */
  lastReportAt: number
  /** No Position Report for 10 minutes. */
  stale: boolean
  vesselClass: VesselClass
  name: string | null
  callSign: string | null
  imo: number | null
  /** The raw AIS ship type code that `vesselClass` is derived from. */
  shipType: number | null
  /** Metres. */
  length: number | null
  /** Metres. */
  beam: number | null
  destination: string | null
  eta: Eta | null
  /** Metres. */
  draught: number | null
}

/** The SSE event names. */
export const SSE_EVENT = { snapshot: 'snapshot', batch: 'batch' } as const

/** Sent once per connection: every visible Vessel. */
export type SnapshotEvent = { serverTime: number; vessels: Vessel[] }

/** Sent once a second when something changed: the changed Vessels and the removed MMSIs. */
export type BatchEvent = { serverTime: number; changed: Vessel[]; removed: Mmsi[] }

/** How often the worker sends a `batch`, at most. */
export const BATCH_INTERVAL_MS = 1_000

/** How often the worker sends a heartbeat comment (`: ping`). */
export const HEARTBEAT_INTERVAL_MS = 15_000

/** What each named event carries. */
type FeedEvents = { snapshot: SnapshotEvent; batch: BatchEvent }

/** A decoded `snapshot` or `batch`. */
export type FeedEvent =
  { kind: 'snapshot'; event: SnapshotEvent } | { kind: 'batch'; event: BatchEvent }

/** What opens every stream, before the snapshot: browsers retry a dropped stream after 3 s. */
export const STREAM_PREAMBLE = 'retry: 3000\n\n'

/** The heartbeat: a comment-only frame. */
export const HEARTBEAT_FRAME = ': ping\n\n'

/** One named SSE event. JSON.stringify output has no raw newlines, so one data line is enough. */
export function encodeEvent<K extends keyof FeedEvents>(name: K, data: FeedEvents[K]): string {
  return `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`
}

/**
 * Reads one event's name and data back: null for a name the feed doesn't send, or data that isn't
 * JSON. The JSON is trusted to have the event's shape, as the worker wrote it.
 */
export function decodeFeedEvent(name: string, data: string): FeedEvent | null {
  if (name !== SSE_EVENT.snapshot && name !== SSE_EVENT.batch) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(data)
  } catch {
    return null
  }
  return name === SSE_EVENT.snapshot
    ? { kind: 'snapshot', event: parsed as SnapshotEvent }
    : { kind: 'batch', event: parsed as BatchEvent }
}

/**
 * What `GET /health` answers, always with status 200 so a quiet feed doesn't fail Fly's checks:
 * how long since the last feed message (null before the first), and how many Vessels and
 * browsers the worker holds.
 */
export type HealthReport = { lastMessageAgeMs: number | null; vessels: number; clients: number }
