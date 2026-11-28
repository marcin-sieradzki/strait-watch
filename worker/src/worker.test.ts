import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import {
  WATCH_AREA,
  type BatchEvent,
  type HealthReport,
  type SnapshotEvent,
  type Vessel,
} from '@strait-watch/ais'
import { captureSource } from './capture.ts'
import type { LogEntry } from './log.ts'
import { createWorker, type Worker } from './worker.ts'
import { manualClock } from './testing/manual-clock.ts'
import { openStream, type SseFrame } from './testing/sse-client.ts'
import { fakeRedis } from './testing/fake-redis.ts'

const HANDFUL = readFileSync(new URL('./fixtures/handful.ndjson', import.meta.url), 'utf8')
const START = Date.parse('2026-11-28T12:00:00.000Z')

let running: Worker | undefined
afterEach(async () => {
  await running?.stop()
  running = undefined
})

async function startWorker({
  speed = 1,
  maxClients,
  capture = HANDFUL,
}: { speed?: number; maxClients?: number; capture?: string } = {}) {
  const clock = manualClock(START)
  const logs: LogEntry[] = []
  const log = (entry: LogEntry) => logs.push(entry)
  const worker = createWorker({
    source: captureSource(capture, { speed, clock, log }),
    clock,
    maxClients,
    log,
  })
  running = worker
  await new Promise<void>((resolve) => worker.server.listen(0, '127.0.0.1', resolve))
  const { port } = worker.server.address() as AddressInfo
  worker.start()
  const base = `http://127.0.0.1:${port}`
  return { clock, logs, url: `${base}/events`, healthUrl: `${base}/health` }
}

function eventOf<T>(frame: SseFrame, name: string): T {
  expect(frame).toMatchObject({ kind: 'event', event: name })
  return (frame as { data: T }).data
}

const byMmsi = (vessels: Vessel[]) => new Map(vessels.map((v) => [v.mmsi, v]))

describe('the worker replaying a Capture', () => {
  it('sends a browser that connects mid-replay a snapshot of every Vessel with a Position Report', async () => {
    const { clock, url } = await startWorker()
    clock.advance(2_500)

    const stream = await openStream(url)
    expect(stream.status).toBe(200)
    expect(stream.headers.get('content-type')).toMatch(/^text\/event-stream/)
    const snapshot = eventOf<SnapshotEvent>(await stream.next(), 'snapshot')
    stream.close()

    expect(snapshot.serverTime).toBe(START + 2_500)
    const vessels = byMmsi(snapshot.vessels)
    // 211000003 has Transponder Facts but no Position Report yet, so it isn't visible.
    expect([...vessels.keys()].sort()).toEqual([219000001, 265000002])

    // Transponder Facts that came before the first Position Report are merged in.
    const pearl = vessels.get(219000001)!
    expect(pearl.x).toBeCloseTo(732_486.29, 1)
    expect(pearl.y).toBeCloseTo(6_178_895.99, 1)
    expect(pearl).toMatchObject({
      cog: 10.5,
      sog: 15.2,
      heading: 11,
      navStatus: 0,
      lastReportAt: START + 500,
      stale: false,
      vesselClass: 'passenger',
      name: 'PEARL SEAWAYS',
      callSign: 'OXAB2',
      imo: 9000001,
      shipType: 60,
      length: 178,
      beam: 35,
      destination: 'OSLO',
      eta: { month: 11, day: 29, hour: 9, minute: 45 },
      draught: 6.4,
    })

    // "Not available" values arrive as null; Transponder Facts that came after the first
    // Position Report are merged in too.
    const tanker = vessels.get(265000002)!
    expect(tanker.x).toBeCloseTo(674_152.52, 1)
    expect(tanker.y).toBeCloseTo(6_220_742.54, 1)
    expect(tanker).toMatchObject({
      cog: null,
      sog: null,
      heading: null,
      navStatus: null,
      lastReportAt: START + 1_000,
      vesselClass: 'tanker',
      name: 'BALTIC TANKER',
      callSign: null,
      imo: null,
      shipType: 84,
      length: 120,
      beam: 18,
      destination: null,
      eta: null,
      draught: null,
    })
  })

  it('then streams the changes once a second, merging Transponder Facts whatever order they come in', async () => {
    const { clock, url } = await startWorker()
    const stream = await openStream(url)
    const snapshot = eventOf<SnapshotEvent>(await stream.next(), 'snapshot')
    expect(snapshot.vessels).toEqual([])

    // Play the whole Capture, then go quiet until the heartbeat.
    clock.advance(6_000)
    clock.advance(15_000)
    const batches: BatchEvent[] = []
    for (let frame = await stream.next(); frame.kind === 'event'; frame = await stream.next()) {
      batches.push(eventOf<BatchEvent>(frame, 'batch'))
    }
    stream.close()

    expect(batches.length).toBeGreaterThan(1)
    for (const batch of batches) {
      expect((batch.serverTime - START) % 1_000).toBe(0)
      expect(batch.serverTime).toBeLessThanOrEqual(START + 6_000)
      expect(batch.removed).toEqual([])
      expect(batch.changed.length).toBeGreaterThan(0)
    }
    expect(batches[0]).toMatchObject({ serverTime: START + 1_000 })
    expect(batches[0].changed.map((v) => v.mmsi)).toEqual([219000001])

    // What a browser ends up with after applying every batch in order.
    const seen = new Map<number, Vessel>()
    for (const batch of batches) for (const v of batch.changed) seen.set(v.mmsi, v)
    expect([...seen.keys()].sort()).toEqual([219000001, 219000004, 244000005, 265000002])

    const pearl = seen.get(219000001)!
    expect(pearl.x).toBeCloseTo(733_054.74, 1)
    expect(pearl.y).toBeCloseTo(6_180_041.65, 1)
    expect(pearl).toMatchObject({ sog: 15.4, heading: 12, lastReportAt: START + 5_000 })
    expect(seen.get(265000002)).toMatchObject({ vesselClass: 'tanker', name: 'BALTIC TANKER' })
    // Class B: both parts of the static data report merge into one record.
    expect(seen.get(219000004)).toMatchObject({
      sog: 6.1,
      cog: 200,
      heading: null,
      navStatus: null,
      vesselClass: 'cargo',
      name: 'LILLE KARL',
      callSign: 'OU2345',
      shipType: 72,
      length: 25,
      beam: 6,
    })
    // Class B extended: position and Transponder Facts in one message.
    const noordzee = seen.get(244000005)!
    expect(noordzee.x).toBeCloseTo(865_322.21, 1)
    expect(noordzee.y).toBeCloseTo(6_098_551.34, 1)
    expect(noordzee).toMatchObject({
      vesselClass: 'other',
      name: 'NOORDZEE',
      shipType: 37,
      length: 12,
    })
  })

  it('replays on the original time gaps of the Capture divided by the speed factor', async () => {
    const { clock, url } = await startWorker({ speed: 10 })
    clock.advance(300)

    const stream = await openStream(url)
    const snapshot = eventOf<SnapshotEvent>(await stream.next(), 'snapshot')
    stream.close()

    // 300 ms at 10x is the Capture's first 3 seconds: the Class B extended report at 4 s is not in.
    expect(snapshot.vessels.map((v) => v.mmsi).sort()).toEqual([219000001, 219000004, 265000002])
  })

  it('sends a heartbeat comment every 15 seconds, and no batch while nothing changes', async () => {
    const { clock, url } = await startWorker()
    clock.advance(10_000)
    const stream = await openStream(url)
    await stream.next() // snapshot

    clock.advance(4_999)
    clock.advance(1)
    expect(await stream.next()).toEqual({ kind: 'comment', text: 'ping' })
    clock.advance(15_000)
    expect(await stream.next()).toEqual({ kind: 'comment', text: 'ping' })
    stream.close()
  })
})

describe('Vessels that fall silent', () => {
  const MINUTE = 60_000

  /** Reads frames until the next batch, skipping heartbeats. */
  async function nextBatch(stream: Awaited<ReturnType<typeof openStream>>) {
    for (;;) {
      const frame = await stream.next()
      if (frame.kind === 'event') return eventOf<BatchEvent>(frame, 'batch')
    }
  }

  it('go out in a batch as Stale 10 minutes after their last report, and as removed after 30', async () => {
    const { clock, url } = await startWorker()
    clock.advance(6_000) // the whole Capture
    const stream = await openStream(url)
    await stream.next() // snapshot

    // The tanker last reported at 1 s, the Class B ships at 3 s and 4 s, the Pearl at 5 s.
    clock.advance(10 * MINUTE - 5_000)
    let batch = await nextBatch(stream)
    expect(batch.serverTime).toBe(START + 10 * MINUTE + 1_000)
    expect(batch.changed).toMatchObject([{ mmsi: 265000002, stale: true }])
    expect(batch.removed).toEqual([])
    clock.advance(4_000)
    const staleLater = [await nextBatch(stream), await nextBatch(stream), await nextBatch(stream)]
    expect(staleLater.map((b) => [b.serverTime - START - 10 * MINUTE, b.changed])).toMatchObject([
      [3_000, [{ mmsi: 219000004, stale: true }]],
      [4_000, [{ mmsi: 244000005, stale: true }]],
      [5_000, [{ mmsi: 219000001, stale: true }]],
    ])

    clock.advance(20 * MINUTE - 4_000)
    batch = await nextBatch(stream)
    expect(batch).toEqual({
      serverTime: START + 30 * MINUTE + 1_000,
      changed: [],
      removed: [265000002],
    })
    stream.close()
  })

  it('are missing from the snapshot of a browser that connects after removal', async () => {
    const { clock, url } = await startWorker()
    clock.advance(31 * MINUTE)
    const stream = await openStream(url)
    const snapshot = eventOf<SnapshotEvent>(await stream.next(), 'snapshot')
    stream.close()
    expect(snapshot.vessels).toEqual([])
  })
})

describe('/health', () => {
  it('reports the age of the last feed message, the Vessel count and the browser count during a replay', async () => {
    const { clock, url, healthUrl } = await startWorker()
    clock.advance(2_500)
    const first = await openStream(url)
    const second = await openStream(url)
    await first.next()
    await second.next()

    const res = await fetch(healthUrl)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/^application\/json/)
    // The last message, Transponder Facts for 211000003, came at 2 s; two Vessels have reported.
    expect(await res.json()).toEqual({ lastMessageAgeMs: 500, vessels: 2, clients: 2 })

    second.close()
    await waitFor(
      async () => ((await (await fetch(healthUrl)).json()) as HealthReport).clients === 1,
    )
    first.close()
  })

  it('counts every raw aisstream message in the age, junk that yields nothing included', async () => {
    const lines = HANDFUL.trim().split('\n')
    const junk = JSON.stringify({
      receivedAt: '2026-11-28T12:00:07.000Z',
      message: {
        MessageType: 'PositionReport',
        Message: { PositionReport: { UserID: 992191234 } },
      },
    })
    const { clock, healthUrl } = await startWorker({ capture: [...lines, junk].join('\n') })
    clock.advance(7_250)
    const health = (await (await fetch(healthUrl)).json()) as HealthReport
    // The last parsed message came at 5 s; the junk one at 7 s.
    expect(health.lastMessageAgeMs).toBe(250)
  })

  it('still answers 200 when the feed has gone quiet, with the age in the body', async () => {
    const { clock, healthUrl } = await startWorker()
    clock.advance(6_000 + 10 * 60_000)
    const res = await fetch(healthUrl)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ lastMessageAgeMs: 10 * 60_000 + 1_000, vessels: 4 })
  })
})

async function waitFor(check: () => Promise<boolean>) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('condition never held')
}

describe('the connection cap', () => {
  it('answers 503 to a browser over the cap, and lets one in again once another leaves', async () => {
    const { url, healthUrl } = await startWorker({ maxClients: 2 })
    const origin = 'http://localhost:3000'
    const first = await openStream(url, { Origin: origin })
    const second = await openStream(url, { Origin: origin })
    await first.next()
    await second.next()

    const busy = await fetch(url, { headers: { Origin: origin } })
    expect(busy.status).toBe(503)
    // CORS headers, so the web app can read the answer and show "busy".
    expect(busy.headers.get('access-control-allow-origin')).toBe(origin)
    expect(busy.headers.get('content-type') ?? '').not.toMatch(/event-stream/)
    // /health is not capped.
    expect((await fetch(healthUrl)).status).toBe(200)

    first.close()
    await waitFor(
      async () => ((await (await fetch(healthUrl)).json()) as HealthReport).clients === 1,
    )
    const third = await openStream(url, { Origin: origin })
    expect(third.status).toBe(200)
    second.close()
    third.close()
  })
})

describe('logs', () => {
  const origin = 'http://localhost:3000'

  it('record each browser that connects and disconnects', async () => {
    const { logs, url } = await startWorker()
    const stream = await openStream(url, { Origin: origin })
    await stream.next()
    expect(logs).toContainEqual({ event: 'client-connected', origin, clients: 1 })

    stream.close()
    await waitFor(async () => logs.some((l) => l.event === 'client-disconnected'))
    expect(logs).toContainEqual({ event: 'client-disconnected', origin, clients: 0 })
  })

  it('record browsers refused for their origin or for the connection cap', async () => {
    const { logs, url } = await startWorker({ maxClients: 1 })
    await fetch(url, { headers: { Origin: 'https://evil.example.com' } })
    expect(logs).toContainEqual({
      event: 'client-refused',
      reason: 'origin',
      origin: 'https://evil.example.com',
    })

    const stream = await openStream(url, { Origin: origin })
    await stream.next()
    await fetch(url, { headers: { Origin: origin } })
    expect(logs).toContainEqual({ event: 'client-refused', reason: 'busy', origin, clients: 1 })
    stream.close()
  })

  it('logs each feed message that is dropped, with why', async () => {
    const outside = {
      MessageType: 'PositionReport',
      MetaData: { MMSI: 219000009 },
      Message: {
        PositionReport: { UserID: 219000009, Valid: true, Latitude: 40, Longitude: 2, Sog: 5 },
      },
    }
    const line = JSON.stringify({ receivedAt: '2026-11-28T12:00:00.000Z', message: outside })
    const { logs } = await startWorker({ capture: line })
    expect(logs).toContainEqual({
      event: 'message-dropped',
      messageType: 'PositionReport',
      mmsi: 219000009,
      reason: 'outside-watch-area',
    })
  })
})

describe('origins', () => {
  it.each([
    'https://strait-watch.marcinsieradzki.com',
    'https://strait-watch-git-feature-x-someteam.vercel.app',
    'https://strait-watch-a1b2c3d4e-someteam.vercel.app',
    'http://localhost:3000',
    'http://localhost:51234',
  ])('lets %s connect, echoing it back for CORS', async (origin) => {
    const { url } = await startWorker()
    const stream = await openStream(url, { Origin: origin })
    expect(stream.status).toBe(200)
    expect(stream.headers.get('access-control-allow-origin')).toBe(origin)
    expect(stream.headers.get('vary')).toBe('Origin')
    expect(await stream.next()).toMatchObject({ kind: 'event', event: 'snapshot' })
    stream.close()
  })

  it.each([
    'https://evil.example.com',
    'https://strait-watch.marcinsieradzki.com.evil.example.com',
    'http://strait-watch.marcinsieradzki.com',
    'https://other-project-git-main-someteam.vercel.app',
    'https://localhost:3000',
  ])('refuses %s', async (origin) => {
    const { url } = await startWorker()
    const res = await fetch(url, { headers: { Origin: origin } })
    expect(res.status).toBe(403)
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
    expect(res.headers.get('content-type') ?? '').not.toMatch(/event-stream/)
  })

  it('serves a client that sends no Origin (curl, health checks) without CORS headers', async () => {
    const { url } = await startWorker()
    const stream = await openStream(url)
    expect(stream.status).toBe(200)
    expect(stream.headers.get('access-control-allow-origin')).toBeNull()
    stream.close()
  })
})

describe('the warm start', () => {
  it("fills a browser's first snapshot after a restart with the saved Vessels and their Transponder Facts", async () => {
    const redis = fakeRedis()
    const clock = manualClock(START)
    const before = createWorker({
      source: captureSource(HANDFUL, { speed: 1, clock }),
      clock,
      warmStart: { store: redis, log: () => {} },
    })
    await before.start()
    clock.advance(30_000) // the whole Capture, then the first save
    await new Promise((resolve) => setTimeout(resolve, 0))
    await before.stop()

    // A restart: the new source has sent nothing yet.
    const silent = { start() {}, stop() {} }
    const after = createWorker({
      source: silent,
      clock,
      warmStart: { store: redis, log: () => {} },
    })
    running = after
    await new Promise<void>((resolve) => after.server.listen(0, '127.0.0.1', resolve))
    await after.start()
    const { port } = after.server.address() as AddressInfo

    const stream = await openStream(`http://127.0.0.1:${port}/events`)
    const snapshot = eventOf<SnapshotEvent>(await stream.next(), 'snapshot')
    stream.close()

    const vessels = byMmsi(snapshot.vessels)
    expect([...vessels.keys()].sort()).toEqual([219000001, 219000004, 244000005, 265000002])
    expect(vessels.get(219000001)).toMatchObject({
      name: 'PEARL SEAWAYS',
      callSign: 'OXAB2',
      vesselClass: 'passenger',
      destination: 'OSLO',
      lastReportAt: START + 5_000,
    })
    expect(vessels.get(219000004)).toMatchObject({ name: 'LILLE KARL', shipType: 72 })
  })
})

describe('the worker replaying the recorded Watch Area Capture', () => {
  it('snapshots hundreds of Vessels, every one inside the Watch Area, with names merged in for many', async () => {
    const capture = readFileSync(new URL('./fixtures/watch-area.ndjson', import.meta.url), 'utf8')
    const { clock, url } = await startWorker({ capture, speed: 1 })
    clock.advance(9 * 60_000)

    const stream = await openStream(url)
    const { vessels } = eventOf<SnapshotEvent>(await stream.next(), 'snapshot')
    stream.close()

    expect(vessels.length).toBeGreaterThan(200)
    const { minX, minY, maxX, maxY } = WATCH_AREA.utm
    for (const v of vessels) {
      expect(v.x).toBeGreaterThanOrEqual(minX)
      expect(v.x).toBeLessThanOrEqual(maxX)
      expect(v.y).toBeGreaterThanOrEqual(minY)
      expect(v.y).toBeLessThanOrEqual(maxY)
    }
    expect(vessels.filter((v) => v.name !== null).length).toBeGreaterThan(100)
  })
})
