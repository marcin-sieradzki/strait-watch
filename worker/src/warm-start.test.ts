import { describe, expect, it } from 'vitest'
import type { AisMessage } from './feed-source.ts'
import { manualClock } from './testing/manual-clock.ts'
import { fakeRedis } from './testing/fake-redis.ts'
import { createVesselRegistry } from './vessel-registry.ts'
import { createWarmStart, warmStartFromEnv } from './warm-start.ts'

const START = Date.parse('2026-11-28T12:00:00.000Z')
const MINUTE = 60_000

const pearlFacts: AisMessage = {
  kind: 'facts',
  mmsi: 219000001,
  facts: { name: 'PEARL SEAWAYS', callSign: 'OXAB2', shipType: 60, length: 178 },
}
const position = (mmsi: number): AisMessage => ({
  kind: 'position',
  mmsi,
  lat: 55.7,
  lon: 12.6,
  cog: 10.5,
  sog: 15.2,
  heading: 11,
  navStatus: 0,
})

function setup(redis = fakeRedis(), clock = manualClock(START)) {
  const registry = createVesselRegistry({ clock })
  const logs: Record<string, unknown>[] = []
  const warmStart = createWarmStart({ store: redis, registry, clock, log: (e) => logs.push(e) })
  return { redis, clock, registry, warmStart, logs }
}

describe('the warm start', () => {
  it('saves the Vessel Registry every 30 seconds, and a fresh worker loads it back', async () => {
    const before = setup()
    before.registry.apply(pearlFacts)
    before.registry.apply(position(219000001))
    before.warmStart.start()
    before.clock.advance(29_999)
    expect(before.redis.values.size).toBe(0)
    before.clock.advance(1)
    await settle()
    before.warmStart.stop()
    expect([...before.redis.values.keys()]).toEqual(['strait-watch:registry'])

    const after = setup(before.redis, manualClock(START + MINUTE))
    await after.warmStart.load()
    expect(after.registry.snapshot()).toEqual(before.registry.snapshot())
    expect(after.registry.snapshot()[0]).toMatchObject({
      mmsi: 219000001,
      name: 'PEARL SEAWAYS',
      callSign: 'OXAB2',
      vesselClass: 'passenger',
      lastReportAt: START,
    })
  })

  it('stores the registry compressed, so the key never holds the raw JSON', async () => {
    const { registry, warmStart, clock, redis } = setup()
    registry.apply(pearlFacts)
    registry.apply(position(219000001))
    warmStart.start()
    clock.advance(30_000)
    await settle()
    warmStart.stop()
    const value = redis.values.get('strait-watch:registry')!
    expect(value).toMatch(/^[A-Za-z0-9+/]+=*$/)
    expect(value).not.toContain('PEARL')
  })

  it('drops saved Vessels whose last Position Report is older than the 30-minute removal window', async () => {
    const before = setup()
    before.registry.apply(position(219000001)) // at START
    before.clock.advance(10 * MINUTE)
    before.registry.apply(position(265000002)) // at START + 10 min
    before.warmStart.start()
    before.clock.advance(30_000)
    await settle()
    before.warmStart.stop()

    // 31 minutes after the first report, 21 after the second.
    const after = setup(before.redis, manualClock(START + 31 * MINUTE))
    await after.warmStart.load()
    expect(after.registry.snapshot().map((v) => v.mmsi)).toEqual([265000002])
  })

  it('later Transponder Facts merge into a restored Vessel without losing the saved ones', async () => {
    const before = setup()
    before.registry.apply(pearlFacts)
    before.registry.apply(position(219000001))
    before.warmStart.start()
    before.clock.advance(30_000)
    await settle()

    const after = setup(before.redis)
    await after.warmStart.load()
    after.registry.apply({ kind: 'facts', mmsi: 219000001, facts: { destination: 'OSLO' } })
    expect(after.registry.snapshot()[0]).toMatchObject({
      name: 'PEARL SEAWAYS',
      callSign: 'OXAB2',
      destination: 'OSLO',
    })
  })

  it('starts empty when nothing is saved yet', async () => {
    const { registry, warmStart, logs } = setup()
    await warmStart.load()
    expect(registry.snapshot()).toEqual([])
    expect(logs).toContainEqual(expect.objectContaining({ event: 'warm-start-empty' }))
  })

  it('logs and ignores Redis failing on start and on every save, then saves once it is back', async () => {
    const redis = fakeRedis()
    redis.fail()
    const { registry, warmStart, clock, logs } = setup(redis)
    await expect(warmStart.load()).resolves.toBeUndefined()
    expect(registry.snapshot()).toEqual([])
    expect(logs).toContainEqual(
      expect.objectContaining({ event: 'warm-start-load-failed', error: 'Error: ECONNREFUSED' }),
    )

    registry.apply(position(219000001))
    warmStart.start()
    clock.advance(30_000)
    await settle()
    expect(logs).toContainEqual(expect.objectContaining({ event: 'warm-start-save-failed' }))

    redis.recover()
    clock.advance(30_000)
    await settle()
    warmStart.stop()
    expect(redis.values.has('strait-watch:registry')).toBe(true)
  })

  it('logs and ignores a saved value it cannot read', async () => {
    const { registry, warmStart, logs } = setup(fakeRedis({ 'strait-watch:registry': 'not gzip' }))
    await warmStart.load()
    expect(registry.snapshot()).toEqual([])
    expect(logs).toContainEqual(expect.objectContaining({ event: 'warm-start-load-failed' }))
  })

  it('uses the key it is given, so a shared database stays apart', async () => {
    const redis = fakeRedis()
    const clock = manualClock(START)
    const registry = createVesselRegistry({ clock })
    registry.apply(position(219000001))
    const warmStart = createWarmStart({
      store: redis,
      registry,
      clock,
      key: 'sw:test',
      log: () => {},
    })
    warmStart.start()
    clock.advance(30_000)
    await settle()
    warmStart.stop()
    expect([...redis.values.keys()]).toEqual(['sw:test'])
  })
})

describe('warmStartFromEnv', () => {
  it('is off when the Upstash variables are not both set', () => {
    expect(warmStartFromEnv({})).toBeNull()
    expect(warmStartFromEnv({ UPSTASH_REDIS_REST_URL: 'https://x.upstash.io' })).toBeNull()
    expect(warmStartFromEnv({ UPSTASH_REDIS_REST_TOKEN: 't' })).toBeNull()
  })

  it('uses the default key, or WARM_START_KEY when it is set', () => {
    const env = { UPSTASH_REDIS_REST_URL: 'https://x.upstash.io', UPSTASH_REDIS_REST_TOKEN: 't' }
    expect(warmStartFromEnv(env)?.key).toBe('strait-watch:registry')
    expect(warmStartFromEnv({ ...env, WARM_START_KEY: 'sw:prod' })?.key).toBe('sw:prod')
  })
})

/** Lets the save's promise chain finish. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))
