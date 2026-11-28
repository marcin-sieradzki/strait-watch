import { gunzipSync, gzipSync } from 'node:zlib'
import type { Vessel } from '@strait-watch/ais'
import type { Clock } from './clock.ts'
import type { VesselRegistry } from './vessel-registry.ts'

/** The two Redis calls the warm start needs; `@upstash/redis` fits it, and so does a test fake. */
export type WarmStartStore = {
  get(key: string): Promise<string | null>
  set(key: string, value: string, options?: { ex: number }): Promise<unknown>
}

export type WarmStart = {
  /** Reads the saved Vessels once into the registry. Never throws. */
  load(): Promise<void>
  /** Saves the registry every 30 seconds. */
  start(): void
  stop(): void
}

export const DEFAULT_WARM_START_KEY = 'strait-watch:registry'
export const SAVE_INTERVAL_MS = 30_000
/** A Vessel silent this long is removed (GLOSSARY: Stale), so a saved one that old is dropped. */
export const REMOVAL_AFTER_MS = 30 * 60_000

type Saved = { version: 1; vessels: Vessel[] }

/**
 * Redis as a warm-start cache, never the source of truth (ADR 0008): the whole Vessel Registry is
 * one gzipped, base64 key. Every Redis error is logged and otherwise ignored.
 */
export function createWarmStart({
  store,
  registry,
  clock,
  key = DEFAULT_WARM_START_KEY,
  log = logJson,
}: {
  store: WarmStartStore
  registry: Pick<VesselRegistry, 'snapshot' | 'restore'>
  clock: Pick<Clock, 'now' | 'setInterval'>
  key?: string
  log?: (event: Record<string, unknown>) => void
}): WarmStart {
  let cancel: (() => void) | undefined

  const save = async () => {
    const saved: Saved = { version: 1, vessels: registry.snapshot() }
    const value = gzipSync(JSON.stringify(saved)).toString('base64')
    try {
      // Twice the removal window: anything older would be dropped on load anyway.
      await store.set(key, value, { ex: (2 * REMOVAL_AFTER_MS) / 1000 })
    } catch (error) {
      log({ event: 'warm-start-save-failed', error: String(error) })
    }
  }

  return {
    async load() {
      try {
        const value = await store.get(key)
        if (value === null) {
          log({ event: 'warm-start-empty', key })
          return
        }
        const saved = JSON.parse(gunzipSync(Buffer.from(value, 'base64')).toString('utf8')) as Saved
        if (saved?.version !== 1 || !Array.isArray(saved.vessels)) {
          log({ event: 'warm-start-unreadable', key })
          return
        }
        const cutoff = clock.now() - REMOVAL_AFTER_MS
        const vessels = saved.vessels.filter((v) => v.lastReportAt > cutoff)
        registry.restore(vessels)
        log({
          event: 'warm-start-loaded',
          vessels: vessels.length,
          dropped: saved.vessels.length - vessels.length,
        })
      } catch (error) {
        log({ event: 'warm-start-load-failed', error: String(error) })
      }
    },
    start() {
      cancel ??= clock.setInterval(() => void save(), SAVE_INTERVAL_MS)
    },
    stop() {
      cancel?.()
      cancel = undefined
    },
  }
}

function logJson(event: Record<string, unknown>) {
  console.log(JSON.stringify(event))
}
