import { toUtm, type Mmsi, type Vessel, type VesselClass } from '@strait-watch/ais'
import type { Clock } from './clock.ts'
import type { AisMessage, TransponderFacts } from './feed-source.ts'

/** A Vessel with no Position Report for this long is Stale. */
export const STALE_AFTER_MS = 10 * 60_000

/** A Vessel with no Position Report for this long is removed. */
export const REMOVE_AFTER_MS = 30 * 60_000

/** The changes since the last batch was taken. */
export type Changes = { changed: Vessel[]; removed: Mmsi[] }

/**
 * Every Vessel's latest state, built from the messages a Feed Source yields. A Vessel is visible
 * only once it has sent a Position Report; Transponder Facts that arrive earlier wait for it.
 * A Vessel goes Stale 10 minutes after its last Position Report and is removed after 30, along
 * with its Transponder Facts; both show up in the next `takeChanges`. Facts for an MMSI with no
 * Position Report are forgotten 30 minutes after they last arrived.
 * Pure apart from the injected clock, which stamps each Position Report and ages the Vessels.
 */
export type VesselRegistry = {
  apply(message: AisMessage): void
  /** Every visible Vessel. */
  snapshot(): Vessel[]
  /** How many Vessels are visible. */
  size(): number
  /** The Vessels that changed (Stale ones included) and the MMSIs removed since the last call,
   * or null when nothing did. */
  takeChanges(): Changes | null
  /** Puts back Vessels saved earlier (warm start), replacing any with the same MMSI. */
  restore(vessels: Vessel[]): void
}

export function createVesselRegistry({ clock }: { clock: Pick<Clock, 'now'> }): VesselRegistry {
  const facts = new Map<Mmsi, TransponderFacts>()
  /** When facts last arrived for each MMSI that has no visible Vessel yet. */
  const factsAt = new Map<Mmsi, number>()
  const vessels = new Map<Mmsi, Vessel>()
  const changed = new Set<Mmsi>()
  const removed = new Set<Mmsi>()

  /** Marks Stale and removes Vessels by the age of their last Position Report, and forgets
   * waiting Transponder Facts that no Position Report followed. */
  const age = () => {
    const now = clock.now()
    for (const [mmsi, at] of factsAt) {
      if (now - at < REMOVE_AFTER_MS) continue
      factsAt.delete(mmsi)
      facts.delete(mmsi)
    }
    for (const [mmsi, vessel] of vessels) {
      const silentFor = now - vessel.lastReportAt
      if (silentFor >= REMOVE_AFTER_MS) {
        vessels.delete(mmsi)
        facts.delete(mmsi)
        changed.delete(mmsi)
        removed.add(mmsi)
      } else if (silentFor >= STALE_AFTER_MS && !vessel.stale) {
        vessels.set(mmsi, { ...vessel, stale: true })
        changed.add(mmsi)
      }
    }
  }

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
        } else {
          factsAt.set(mmsi, clock.now())
        }
        return
      }
      const { x, y } = toUtm(message.lat, message.lon)
      const base: Vessel = vessels.get(mmsi) ?? withFacts(blankVessel(mmsi), facts.get(mmsi) ?? {})
      factsAt.delete(mmsi)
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
      removed.delete(mmsi)
    },
    snapshot() {
      age()
      return [...vessels.values()]
    },
    size() {
      age()
      return vessels.size
    },
    takeChanges() {
      age()
      if (changed.size === 0 && removed.size === 0) return null
      const batch = {
        changed: [...changed].map((mmsi) => vessels.get(mmsi)!),
        removed: [...removed],
      }
      changed.clear()
      removed.clear()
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
