import type { Eta, Vessel, VesselClass } from '@strait-watch/ais'

/** What the Vessel Card shows for a field the transponder hasn't sent. */
export const UNKNOWN = 'Unknown'

/** Each Vessel Class in words. */
export const CLASS_NAME: Record<VesselClass, string> = {
  cargo: 'Cargo',
  tanker: 'Tanker',
  passenger: 'Passenger',
  other: 'Other',
}

/** The AIS navigational status codes in words; the reserved codes and 15 ("not defined") are unknown. */
const NAV_STATUS: Record<number, string> = {
  0: 'Under way using engine',
  1: 'At anchor',
  2: 'Not under command',
  3: 'Restricted manoeuvrability',
  4: 'Constrained by draught',
  5: 'Moored',
  6: 'Aground',
  7: 'Engaged in fishing',
  8: 'Under way sailing',
  14: 'AIS-SART active',
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const pad = (n: number) => String(n).padStart(2, '0')

function known<T>(value: T | null, format: (value: T) => string): string {
  return value === null ? UNKNOWN : format(value)
}

/** The ETA as the crew typed it, which carries no year: "28 Nov, 12:20 UTC". */
function eta({ month, day, hour, minute }: Eta): string {
  const name = MONTHS[month - 1]
  if (!name || day < 1 || day > 31) return UNKNOWN
  const time = hour < 24 && minute < 60 ? `, ${pad(hour)}:${pad(minute)} UTC` : ''
  return `${day} ${name}${time}`
}

/** How long ago, from milliseconds: "Just now", "12 s ago", "4 min ago", "2 h 5 min ago". */
export function reportAge(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000)
  if (seconds < 5) return 'Just now'
  if (seconds < 60) return `${seconds} s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  return minutes % 60 === 0 ? `${hours} h ago` : `${hours} h ${minutes % 60} min ago`
}

export type Fact = { label: string; value: string }

/** The Vessel's name as the Card's title: its broadcast name, or its MMSI when it sends none. */
export function vesselTitle(vessel: Pick<Vessel, 'name' | 'mmsi'>): string {
  return vessel.name ?? `Vessel ${vessel.mmsi}`
}

/** The Transponder Facts, in the Card's order. */
export function transponderFacts(vessel: Vessel): Fact[] {
  return [
    { label: 'Name', value: known(vessel.name, String) },
    { label: 'Vessel Class', value: CLASS_NAME[vessel.vesselClass] },
    { label: 'AIS ship type', value: known(vessel.shipType, String) },
    { label: 'Length', value: known(vessel.length, (m) => `${m} m`) },
    { label: 'Beam', value: known(vessel.beam, (m) => `${m} m`) },
    { label: 'Call sign', value: known(vessel.callSign, String) },
    { label: 'IMO', value: known(vessel.imo, String) },
    { label: 'MMSI', value: String(vessel.mmsi) },
  ]
}

/** What the Vessel is doing, and how long ago (`ageMs`, null before the clock is known) it reported. */
export function motionFacts(vessel: Vessel, ageMs: number | null): Fact[] {
  return [
    { label: 'Nav Status', value: known(vessel.navStatus, (code) => NAV_STATUS[code] ?? UNKNOWN) },
    { label: 'Speed', value: known(vessel.sog, (knots) => `${knots.toFixed(1)} kn`) },
    { label: 'Course', value: known(vessel.cog, (deg) => `${Math.round(deg) % 360}°`) },
    { label: 'Last report', value: known(ageMs, reportAge) },
  ]
}

/** The Crew-entered Voyage: the crew's claim, never a schedule. */
export function voyageFacts(vessel: Vessel): Fact[] {
  return [
    { label: 'Destination', value: known(vessel.destination, String) },
    { label: 'ETA', value: known(vessel.eta, eta) },
    { label: 'Draught', value: known(vessel.draught, (m) => `${m.toFixed(1)} m`) },
  ]
}
