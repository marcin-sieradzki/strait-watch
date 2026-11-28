/**
 * Terrain files fetched on demand and kept: each Close-up downloads the first time its Strait is
 * entered, and never again for the rest of the visit. A failed download is reported, and the next
 * ask tries again. Shaped for React's `useSyncExternalStore`: `state` returns the same object
 * until that file's state changes.
 */
export type TerrainCacheState<T> =
  { status: 'idle' } | { status: 'loading' } | { status: 'ready'; value: T } | { status: 'failed' }

export type TerrainCache<K, T> = {
  /** The file for `key`, downloading it unless it has arrived or is on its way. */
  get(key: K): Promise<T>
  state(key: K): TerrainCacheState<T>
  /** Calls `listener` whenever any file's state changes; returns the unsubscribe. */
  subscribe(listener: () => void): () => void
}

const IDLE = { status: 'idle' } as const
const LOADING = { status: 'loading' } as const
const FAILED = { status: 'failed' } as const

export function createTerrainCache<K, T>(load: (key: K) => Promise<T>): TerrainCache<K, T> {
  const promises = new Map<K, Promise<T>>()
  const states = new Map<K, TerrainCacheState<T>>()
  const listeners = new Set<() => void>()
  const set = (key: K, state: TerrainCacheState<T>) => {
    states.set(key, state)
    for (const listener of listeners) listener()
  }
  return {
    get(key) {
      let promise = promises.get(key)
      if (!promise) {
        promise = load(key).then(
          (value) => {
            set(key, { status: 'ready', value })
            return value
          },
          (error: unknown) => {
            promises.delete(key)
            set(key, FAILED)
            throw error
          },
        )
        promises.set(key, promise)
        set(key, LOADING)
      }
      return promise
    },
    state: (key) => states.get(key) ?? IDLE,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
