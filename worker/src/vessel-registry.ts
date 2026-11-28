import { toUtm, type Mmsi, type Vessel, type VesselClass } from '@strait-watch/ais'
import type { Clock } from './clock.ts'
import type { AisMessage, TransponderFacts } from './feed-source.ts'

/** The changes since the last batch was taken. */
export type Changes = { changed: Vessel[]; removed: Mmsi[] }

/**
 * Every Vessel's latest state, built from the messages a Feed Source yields. A Vessel is visible
 * only once it has sent a Position Report; Transponder Facts that arrive earlier wait for it.
 * Pure apart from the injected clock, which stamps each Position Report as it lands.
 */
export type VesselRegistry = {
  apply(message: AisMessage): void
  /** Every visible Vessel. */
  snapshot(): Vessel[]
  /** The Vessels that changed since the last call, or null when nothing did. */
  takeChanges(): Changes | null
  /** Puts back Vessels saved earlier (warm start), replacing any with the same MMSI. */
  restore(vessels: Vessel[]): void
}

export function createVesselRegistry({ clock }: { clock: Pick<Clock, 'now'> }): VesselRegistry {
  const facts = new Map<Mmsi, TransponderFacts>()
  const vessels = new Map<Mmsi, Vessel>()
  const changed = new Set<Mmsi>()

  return {
    apply(message) {
      const { mmsi } = message
      if (message.kind === 'facts') {
        const merged = { ...facts.get(mmsi), ...message.facts }
        facts.set(mmsi, merged)
        const vessel = vessels.get(mmsi)
        if (vessel) {
          vessels.set(mmsi, withFacts(vessel, merged))
          changed.add(mmsi)
        }
        return
      }
      const { x, y } = toUtm(message.lat, message.lon)
      const base: Vessel = vessels.get(mmsi) ?? withFacts(blankVessel(mmsi), facts.get(mmsi) ?? {})
      vessels.set(mmsi, {
        ...base,
        x,
        y,
        cog: message.cog,
        sog: message.sog,
        heading: message.heading,
        navStatus: message.navStatus,
        lastReportAt: clock.now(),
        stale: false,
      })
      changed.add(mmsi)
    },
    snapshot: () => [...vessels.values()],
    takeChanges() {
      if (changed.size === 0) return null
      const batch = { changed: [...changed].map((mmsi) => vessels.get(mmsi)!), removed: [] }
      changed.clear()
      return batch
    },
    restore(saved) {
      // A restored Vessel already carries its Transponder Facts; later ones merge over it.
      for (const vessel of saved) vessels.set(vessel.mmsi, vessel)
    },
  }
}

/** The display group for an AIS ship type: 6x passenger, 7x cargo, 8x tanker. */
export function vesselClassOf(shipType: number | null): VesselClass {
  if (shipType === null) return 'other'
  const decade = Math.floor(shipType / 10)
  if (decade === 6) return 'passenger'
  if (decade === 7) return 'cargo'
  if (decade === 8) return 'tanker'
  return 'other'
}

function withFacts(vessel: Vessel, facts: TransponderFacts): Vessel {
  const next = { ...vessel, ...facts }
  return { ...next, vesselClass: vesselClassOf(next.shipType) }
}

function blankVessel(mmsi: Mmsi): Vessel {
  return {
    mmsi,
    x: 0,
    y: 0,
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
  }
}
