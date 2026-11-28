import type { BatchEvent, Mmsi, SnapshotEvent, Vessel } from '@strait-watch/ais'

/** What one applied event changed: the MMSIs added or updated, and the MMSIs dropped. */
export type StoreChange = { changed: Mmsi[]; removed: Mmsi[] }

/**
 * The web app's copy of every Vessel the worker streams, one record per MMSI, kept outside React
 * state (ADR 0003): the Vessel Layer reads it each frame through a ref, and UI that needs to
 * re-render (Vessel Card, search, notice) subscribes. It also keeps the offset between the
 * server's clock and the browser's, so motion and ages can run on server time.
 */
export type VesselStore = {
  /** Replaces every record with the snapshot's; Vessels it lacks are reported removed. */
  applySnapshot(event: SnapshotEvent, localNow: number): void
  /** Adds or replaces the changed Vessels and drops the removed ones. */
  applyBatch(event: BatchEvent, localNow: number): void
  get(mmsi: Mmsi): Vessel | undefined
  /** Every Vessel, in no particular order. A fresh array each call. */
  vessels(): Vessel[]
  size(): number
  /** Goes up by one with every applied event, so a frame loop can skip work when it hasn't moved. */
  version(): number
  /** The server's clock, epoch ms, at the browser time `localNow`; null before the first event. */
  serverNow(localNow: number): number | null
  /** Calls `listener` after each applied event. Returns the unsubscribe function. */
  subscribe(listener: (change: StoreChange) => void): () => void
}

export function createVesselStore(): VesselStore {
  const records = new Map<Mmsi, Vessel>()
  const listeners = new Set<(change: StoreChange) => void>()
  let version = 0
  /** Server time minus browser time, from the latest event. */
  let offset: number | null = null

  const applied = (serverTime: number, localNow: number, change: StoreChange) => {
    offset = serverTime - localNow
    version++
    for (const listener of listeners) listener(change)
  }

  return {
    applySnapshot(event, localNow) {
      const incoming = new Set(event.vessels.map((vessel) => vessel.mmsi))
      const removed = [...records.keys()].filter((mmsi) => !incoming.has(mmsi))
      records.clear()
      for (const vessel of event.vessels) records.set(vessel.mmsi, vessel)
      applied(event.serverTime, localNow, { changed: [...incoming], removed })
    },
    applyBatch(event, localNow) {
      for (const vessel of event.changed) records.set(vessel.mmsi, vessel)
      const removed = event.removed.filter((mmsi) => records.delete(mmsi))
      applied(event.serverTime, localNow, {
        changed: event.changed.map((vessel) => vessel.mmsi),
        removed,
      })
    },
    get: (mmsi) => records.get(mmsi),
    vessels: () => [...records.values()],
    size: () => records.size,
    version: () => version,
    serverNow: (localNow) => (offset === null ? null : localNow + offset),
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
