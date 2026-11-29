import { describe, expect, it } from 'vitest'
import {
  HEARTBEAT_FRAME,
  STREAM_PREAMBLE,
  decodeFeedEvent,
  encodeEvent,
  type BatchEvent,
  type SnapshotEvent,
  type Vessel,
} from './index.ts'

const VESSEL: Vessel = {
  mmsi: 219_000_001,
  x: 728_031,
  y: 6_215_462,
  cog: 181.5,
  sog: 9.2,
  heading: 180,
  navStatus: 0,
  lastReportAt: 1_795_000_000_000,
  stale: false,
  vesselClass: 'passenger',
  name: 'HAMLET',
  callSign: 'OXAB2',
  imo: 9_000_001,
  shipType: 60,
  length: 111,
  beam: 28,
  destination: 'HELSINGBORG',
  eta: { month: 11, day: 28, hour: 13, minute: 20 },
  draught: 5.2,
}

/** The name and data of one SSE frame, read as the WHATWG format reads a single-line frame. */
function readFrame(frame: string): { name: string; data: string } {
  const match = /^event: (.*)\ndata: (.*)\n\n$/.exec(frame)
  if (!match) throw new Error(`Not one named SSE event: ${JSON.stringify(frame)}`)
  return { name: match[1]!, data: match[2]! }
}

describe('the SSE framing', () => {
  it('writes an event as its name, one line of JSON data and a blank line', () => {
    expect(encodeEvent('batch', { serverTime: 5, changed: [], removed: [7] })).toBe(
      'event: batch\ndata: {"serverTime":5,"changed":[],"removed":[7]}\n\n',
    )
  })

  it('keeps a frame to one data line even when a Vessel’s text holds a newline', () => {
    const vessel = { ...VESSEL, destination: 'KIEL\nCANAL' }
    const frame = encodeEvent('snapshot', { serverTime: 1, vessels: [vessel] })
    expect(frame.split('\n')).toHaveLength(4)
  })

  it('opens each stream with a 3 s reconnect hint, and pings with a comment', () => {
    expect(STREAM_PREAMBLE).toBe('retry: 3000\n\n')
    expect(HEARTBEAT_FRAME).toBe(': ping\n\n')
  })

  it('reads back a snapshot it wrote', () => {
    const snapshot: SnapshotEvent = { serverTime: 1_795_000_000_500, vessels: [VESSEL] }
    const { name, data } = readFrame(encodeEvent('snapshot', snapshot))
    expect(decodeFeedEvent(name, data)).toEqual({ kind: 'snapshot', event: snapshot })
  })

  it('reads back a batch it wrote', () => {
    const batch: BatchEvent = {
      serverTime: 1_795_000_001_500,
      changed: [{ ...VESSEL, sog: 9.4, eta: null }],
      removed: [219_000_002],
    }
    const { name, data } = readFrame(encodeEvent('batch', batch))
    expect(decodeFeedEvent(name, data)).toEqual({ kind: 'batch', event: batch })
  })

  it('reads nothing from an event name the feed doesn’t send', () => {
    expect(decodeFeedEvent('message', '{"serverTime":1,"vessels":[]}')).toBeNull()
    expect(decodeFeedEvent('ping', '{}')).toBeNull()
  })

  it('reads nothing from data that isn’t JSON', () => {
    expect(decodeFeedEvent('snapshot', '{"serverTime":1,"vess')).toBeNull()
    expect(decodeFeedEvent('batch', '')).toBeNull()
  })
})
