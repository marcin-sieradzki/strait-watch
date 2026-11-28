import { describe, expect, it } from 'vitest'
import { createTerrainCache } from './terrain-cache.ts'

describe('the Close-up cache', () => {
  it('loads a file the first time it is asked for, then keeps it', async () => {
    const asked: string[] = []
    const cache = createTerrainCache(async (key: string) => {
      asked.push(key)
      return `cloud of ${key}`
    })
    expect(cache.state('oresund')).toEqual({ status: 'idle' })
    const first = cache.get('oresund')
    expect(cache.state('oresund')).toEqual({ status: 'loading' })
    expect(await first).toBe('cloud of oresund')
    expect(await cache.get('oresund')).toBe('cloud of oresund')
    expect(cache.state('oresund')).toEqual({ status: 'ready', value: 'cloud of oresund' })
    expect(asked).toEqual(['oresund'])
  })

  it('shares one download between asks made while it is under way', async () => {
    let loads = 0
    const cache = createTerrainCache(async (key: string) => {
      loads++
      return key
    })
    await Promise.all([cache.get('skagen'), cache.get('skagen')])
    expect(loads).toBe(1)
  })

  it('reports a failed download, and tries again when asked again', async () => {
    let attempts = 0
    const cache = createTerrainCache(async (key: string) => {
      attempts++
      if (attempts === 1) throw new Error('404')
      return key
    })
    await expect(cache.get('lillebaelt')).rejects.toThrow('404')
    expect(cache.state('lillebaelt')).toEqual({ status: 'failed' })
    expect(await cache.get('lillebaelt')).toBe('lillebaelt')
    expect(attempts).toBe(2)
  })

  it('tells subscribers when a file’s state changes', async () => {
    const cache = createTerrainCache(async (key: string) => key)
    const seen: string[] = []
    const unsubscribe = cache.subscribe(() => seen.push(cache.state('oresund').status))
    await cache.get('oresund')
    unsubscribe()
    await cache.get('skagen')
    expect(seen).toEqual(['loading', 'ready'])
  })
})
