import type { Mmsi, Vessel } from '@strait-watch/ais'
import type { VesselStore } from '../feed/vessel-store.ts'
import { drawnPose, type Pose } from './motion.ts'

/** How opaque a Stale Vessel is drawn: its position is old. */
export const STALE_OPACITY = 0.35

/** How long a removed Vessel takes to fade out, server ms. */
export const FADE_OUT_MS = 1_500

/**
 * A Vessel as this frame draws it: at its drawn pose (Motion) rather than its last report, and
 * at `opacity`: Stale Vessels faded, removed ones fading out.
 */
export type DrawnVessel = Vessel & { opacity: number }

type Entry = {
  vessel: Vessel
  pose: Pose | null
  drawn: DrawnVessel
  /** Gone from the store; `removedAt` is the server time the fade began, once a frame has seen it. */
  removed: boolean
  removedAt: number | null
}

const baseOpacity = (vessel: Vessel) => (vessel.stale ? STALE_OPACITY : 1)

/**
 * What the Vessel Layer draws each frame: every Vessel in the store at its drawn pose on the
 * server's clock (`store.serverNow`), so the browser's own clock never moves a Vessel, plus the
 * removed Vessels still fading out where they were last drawn.
 */
export type DrawnVessels = {
  /**
   * The Vessels to draw at browser time `localNow`. The same array, its entries updated in place,
   * until the store changes or a fade ends, so callers can regroup only when it changes.
   */
  frame(
    store: Pick<VesselStore, 'version' | 'vessels' | 'serverNow'>,
    localNow: number,
  ): readonly DrawnVessel[]
}

export function createDrawnVessels(): DrawnVessels {
  const entries = new Map<Mmsi, Entry>()
  let version = -1
  let list: DrawnVessel[] = []

  const relist = () => {
    list = [...entries.values()].map((entry) => entry.drawn)
  }

  const sync = (vessels: readonly Vessel[]) => {
    const present = new Set<Mmsi>()
    for (const vessel of vessels) {
      present.add(vessel.mmsi)
      const entry = entries.get(vessel.mmsi)
      if (entry && entry.vessel === vessel && !entry.removed) continue
      entries.set(vessel.mmsi, {
        vessel,
        pose: entry?.pose ?? null,
        drawn: { ...vessel, opacity: baseOpacity(vessel) },
        removed: false,
        removedAt: null,
      })
    }
    for (const [mmsi, entry] of entries) {
      if (!present.has(mmsi)) entry.removed = true
    }
    relist()
  }

  return {
    frame(store, localNow) {
      if (store.version() !== version) {
        version = store.version()
        sync(store.vessels())
      }
      const serverNow = store.serverNow(localNow)
      if (serverNow === null) return list
      let faded = false
      for (const [mmsi, entry] of entries) {
        if (entry.removed) {
          entry.removedAt ??= serverNow
          const left = 1 - (serverNow - entry.removedAt) / FADE_OUT_MS
          entry.drawn.opacity = baseOpacity(entry.vessel) * Math.max(0, left)
          if (left <= 0) {
            entries.delete(mmsi)
            faded = true
          }
          continue
        }
        entry.pose = drawnPose(entry.vessel, serverNow, entry.pose)
        entry.drawn.x = entry.pose.x
        entry.drawn.y = entry.pose.y
      }
      if (faded) relist()
      return list
    },
  }
}
