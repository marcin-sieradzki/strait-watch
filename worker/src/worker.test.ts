import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import type { BatchEvent, SnapshotEvent, Vessel } from '@strait-watch/ais'
import { captureSource } from './capture.ts'
import { createWorker, type Worker } from './worker.ts'
import { manualClock } from './testing/manual-clock.ts'
import { openStream, type SseFrame } from './testing/sse-client.ts'

const HANDFUL = readFileSync(new URL('./fixtures/handful.ndjson', import.meta.url), 'utf8')
const START = Date.parse('2026-11-28T12:00:00.000Z')

let running: Worker | undefined
afterEach(async () => {
  await running?.stop()
  running = undefined
})

async function startWorker({ speed = 1 } = {}) {
  const clock = manualClock(START)
  const worker = createWorker({ source: captureSource(HANDFUL, { speed, clock }), clock })
  running = worker
  await new Promise<void>((resolve) => worker.server.listen(0, '127.0.0.1', resolve))
  const { port } = worker.server.address() as AddressInfo
  worker.start()
  return { clock, url: `http://127.0.0.1:${port}/events` }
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
})
