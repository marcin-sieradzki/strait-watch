import { isInWatchArea } from '@strait-watch/ais'
import type { AisMessage, TransponderFacts } from './feed-source.ts'
import type { Log } from './log.ts'

/** Why parseAisstreamMessage dropped a message, or part of one. */
export type DropReason =
  /** Not one of the five message types we subscribe to, or not shaped like one. */
  | 'unsupported'
  /** aisstream marked it `Valid: false`. */
  | 'invalid'
  /** The MMSI is not a ship station's (see isShipMmsi). */
  | 'bad-mmsi'
  /** A Position Report whose latitude or longitude is "not available" or out of range. */
  | 'no-position'
  | 'outside-watch-area'
  /** A Position Report faster than MAX_SOG_KNOTS. */
  | 'impossible-speed'

/** No Vessel in the Watch Area goes faster; the fastest ferries make about 40 knots. */
export const MAX_SOG_KNOTS = 60

/**
 * Whether an MMSI belongs to a ship station: 9 digits starting with a ship MID (2xx to 7xx).
 * Coast stations (00 + MID), group calls (0 + MID), SAR aircraft (111), aids to navigation (99),
 * craft associated with a parent ship (98) and AIS-SART/MOB/EPIRB devices (970/972/974) are not
 * Vessels, and nor is anything that isn't 9 digits.
 */
export function isShipMmsi(mmsi: number): boolean {
  return Number.isInteger(mmsi) && mmsi >= 200_000_000 && mmsi <= 799_999_999
}

/**
 * Parses one raw aisstream message (see the aisstream API notes) into the messages the worker
 * uses. Sentinel "not available" values become null or are left out. Junk yields nothing and is
 * reported to `onDrop`: anything that isn't one of the five message types we subscribe to, is
 * marked invalid or comes from a non-ship MMSI, and Position Reports with no position, a position
 * outside the Watch Area or an impossible speed.
 */
export function parseAisstreamMessage(
  raw: unknown,
  onDrop: (reason: DropReason) => void = () => {},
): AisMessage[] {
  if (!isRecord(raw) || typeof raw.MessageType !== 'string' || !isRecord(raw.Message)) {
    onDrop('unsupported')
    return []
  }
  const body = raw.Message[raw.MessageType]
  if (!isRecord(body) || typeof body.UserID !== 'number' || !TYPES.has(raw.MessageType)) {
    onDrop('unsupported')
    return []
  }
  if (body.Valid === false) {
    onDrop('invalid')
    return []
  }
  const mmsi = body.UserID
  if (!isShipMmsi(mmsi)) {
    onDrop('bad-mmsi')
    return []
  }

  switch (raw.MessageType) {
    case 'PositionReport':
      return position(
        mmsi,
        body,
        num(body.NavigationalStatus, (v) => v !== 15),
        onDrop,
      )
    case 'StandardClassBPositionReport':
      return position(mmsi, body, null, onDrop)
    case 'ExtendedClassBPositionReport':
      return [
        ...position(mmsi, body, null, onDrop),
        factsMessage(mmsi, {
          name: text(body.Name),
          shipType: num(body.Type, (v) => v > 0),
          ...dimensions(body.Dimension),
        }),
      ]
    case 'ShipStaticData':
      return [
        factsMessage(mmsi, {
          name: text(body.Name),
          callSign: text(body.CallSign),
          imo: num(body.ImoNumber, (v) => v > 0),
          shipType: num(body.Type, (v) => v > 0),
          ...dimensions(body.Dimension),
          destination: text(body.Destination),
          eta: eta(body.Eta),
          draught: num(body.MaximumStaticDraught, (v) => v > 0),
        }),
      ]
    case 'StaticDataReport': {
      const a = isRecord(body.ReportA) && body.ReportA.Valid === true ? body.ReportA : null
      const b = isRecord(body.ReportB) && body.ReportB.Valid === true ? body.ReportB : null
      return [
        factsMessage(mmsi, {
          ...(a ? { name: text(a.Name) } : {}),
          ...(b
            ? {
                shipType: num(b.ShipType, (v) => v > 0),
                callSign: text(b.CallSign),
                ...dimensions(b.Dimension),
              }
            : {}),
        }),
      ]
    }
    default:
      return []
  }
}

/**
 * parseAisstreamMessage for a Feed Source: a raw message that yields nothing is logged as
 * `message-dropped` with its reason. Every drop, including part of a message, goes to `onDrop`.
 */
export function parseOrLogDrop(
  raw: unknown,
  log: Log,
  onDrop: (reason: DropReason) => void = () => {},
): AisMessage[] {
  let reason: DropReason | null = null
  const messages = parseAisstreamMessage(raw, (why) => {
    reason = why
    onDrop(why)
  })
  if (messages.length === 0) log(droppedEntry(raw, reason))
  return messages
}

/** The log entry for a raw aisstream message that yielded nothing: its type, MMSI and why. */
export function droppedEntry(raw: unknown, reason: DropReason | null) {
  const r = isRecord(raw) ? raw : {}
  const meta = isRecord(r.MetaData) ? r.MetaData : {}
  return {
    event: 'message-dropped',
    messageType: typeof r.MessageType === 'string' ? r.MessageType : null,
    mmsi: typeof meta.MMSI === 'number' ? meta.MMSI : null,
    reason,
  }
}

/** The message types the live subscription asks for, and the only ones parsed. */
export const AIS_MESSAGE_TYPES = [
  'PositionReport',
  'StandardClassBPositionReport',
  'ExtendedClassBPositionReport',
  'ShipStaticData',
  'StaticDataReport',
] as const
const TYPES: ReadonlySet<string> = new Set(AIS_MESSAGE_TYPES)

function position(
  mmsi: number,
  body: Record<string, unknown>,
  navStatus: number | null,
  onDrop: (reason: DropReason) => void,
): AisMessage[] {
  const lat = num(body.Latitude, (v) => v >= -90 && v <= 90)
  const lon = num(body.Longitude, (v) => v >= -180 && v <= 180)
  const sog = num(body.Sog, (v) => v >= 0 && v < 102.3)
  const drop = (reason: DropReason) => {
    onDrop(reason)
    return []
  }
  if (lat === null || lon === null) return drop('no-position')
  if (!isInWatchArea(lat, lon)) return drop('outside-watch-area')
  if (sog !== null && sog > MAX_SOG_KNOTS) return drop('impossible-speed')
  return [
    {
      kind: 'position',
      mmsi,
      lat,
      lon,
      cog: num(body.Cog, (v) => v >= 0 && v < 360),
      sog,
      heading: num(body.TrueHeading, (v) => v >= 0 && v < 360),
      navStatus,
    },
  ]
}

/** Drops the fields the message carried as "not available". */
function factsMessage(
  mmsi: number,
  facts: { [K in keyof TransponderFacts]: TransponderFacts[K] | null },
): AisMessage {
  const known = Object.fromEntries(Object.entries(facts).filter(([, v]) => v !== null))
  return { kind: 'facts', mmsi, facts: known as TransponderFacts }
}

function dimensions(raw: unknown): { length: number | null; beam: number | null } {
  if (!isRecord(raw)) return { length: null, beam: null }
  const sum = (p: unknown, q: unknown) => {
    const total = (num(p) ?? 0) + (num(q) ?? 0)
    return total > 0 ? total : null
  }
  return { length: sum(raw.A, raw.B), beam: sum(raw.C, raw.D) }
}

function eta(raw: unknown): TransponderFacts['eta'] | null {
  if (!isRecord(raw)) return null
  const month = num(raw.Month, (v) => v >= 1 && v <= 12)
  const day = num(raw.Day, (v) => v >= 1 && v <= 31)
  const hour = num(raw.Hour, (v) => v >= 0 && v <= 23)
  const minute = num(raw.Minute, (v) => v >= 0 && v <= 59)
  if (month === null || day === null || hour === null || minute === null) return null
  return { month, day, hour, minute }
}

/** AIS strings are padded with `@` and spaces; empty means "not available". */
function text(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const s = raw.replace(/@+$/, '').trim()
  return s === '' ? null : s
}

function num(raw: unknown, available: (v: number) => boolean = () => true): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) && available(raw) ? raw : null
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}
