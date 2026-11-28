import { isInWatchArea } from '@strait-watch/ais'
import type { AisMessage, TransponderFacts } from './feed-source.ts'

/**
 * Parses one raw aisstream message (see the aisstream API notes) into the messages the worker
 * uses. Sentinel "not available" values become null or are left out. Anything that isn't one of
 * the five message types we subscribe to, or is marked invalid, or has no position inside the
 * Watch Area, yields nothing.
 */
export function parseAisstreamMessage(raw: unknown): AisMessage[] {
  if (!isRecord(raw) || typeof raw.MessageType !== 'string' || !isRecord(raw.Message)) return []
  const body = raw.Message[raw.MessageType]
  if (!isRecord(body) || body.Valid === false || typeof body.UserID !== 'number') return []
  const mmsi = body.UserID

  switch (raw.MessageType) {
    case 'PositionReport':
      return position(
        mmsi,
        body,
        num(body.NavigationalStatus, (v) => v !== 15),
      )
    case 'StandardClassBPositionReport':
      return position(mmsi, body, null)
    case 'ExtendedClassBPositionReport':
      return [
        ...position(mmsi, body, null),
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

function position(
  mmsi: number,
  body: Record<string, unknown>,
  navStatus: number | null,
): AisMessage[] {
  const lat = num(body.Latitude, (v) => v >= -90 && v <= 90)
  const lon = num(body.Longitude, (v) => v >= -180 && v <= 180)
  if (lat === null || lon === null || !isInWatchArea(lat, lon)) return []
  return [
    {
      kind: 'position',
      mmsi,
      lat,
      lon,
      cog: num(body.Cog, (v) => v >= 0 && v < 360),
      sog: num(body.Sog, (v) => v >= 0 && v < 102.3),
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

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}
