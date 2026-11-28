import { describe, expect, it, vi } from 'vitest'
import { createFeedClient } from './feed-client.ts'
import { captureFeed } from './testing/capture-feed.ts'
import { createVesselStore } from './vessel-store.ts'

const FEED_URL = 'http://worker.test'

function connect() {
  const feed = captureFeed()
  const store = createVesselStore()
  const client = createFeedClient({ url: FEED_URL, store, fetch: feed.fetch, clock: feed.clock })
  client.start()
  return { feed, store, client }
}

const byMmsi = (vessels: { mmsi: number }[]) => [...vessels].sort((a, b) => a.mmsi - b.mmsi)

describe('Feed Client on a Capture', () => {
  it('fetches the worker’s event stream', async () => {
    const { feed, client } = connect()
    await vi.waitFor(() => expect(feed.requests).toEqual(['http://worker.test/events']))
    client.stop()
  })

  it('leaves the store holding every Vessel the snapshot carried', async () => {
    const { feed, store, client } = connect()
    feed.replay(60_000)
    await vi.waitFor(() => expect(feed.requests).toHaveLength(1))
    feed.sendSnapshot()
    await vi.waitFor(() => expect(store.size()).toBe(feed.registry.size()))
    expect(store.size()).toBeGreaterThan(100)
    expect(byMmsi(store.vessels())).toEqual(byMmsi(feed.registry.snapshot()))
    // ISLE OF JURA lies moored off Lolland from the Capture's first second.
    expect(store.get(232021966)).toMatchObject({ mmsi: 232021966, navStatus: 5, sog: 0 })
    client.stop()
  })

  it('applies each batch: changed Vessels replace their records, new ones are added', async () => {
    const { feed, store, client } = connect()
    feed.replay(60_000)
    await vi.waitFor(() => expect(feed.requests).toHaveLength(1))
    feed.sendSnapshot()
    const atSnapshot = feed.registry.size()
    // The rest of the Capture, a batch a second.
    feed.stream(8 * 60_000)
    await vi.waitFor(() => expect(store.size()).toBe(feed.registry.size()))
    expect(store.size()).toBeGreaterThan(atSnapshot)
    expect(byMmsi(store.vessels())).toEqual(byMmsi(feed.registry.snapshot()))
    client.stop()
  })

  it('drops the Vessels a batch removes', async () => {
    const { feed, store, client } = connect()
    await vi.waitFor(() => expect(feed.requests).toHaveLength(1))
    feed.sendSnapshot()
    feed.stream(8 * 60_000)
    await vi.waitFor(() => expect(store.size()).toBeGreaterThan(100))
    // Half an hour after the Capture ends, the worker has removed every Vessel.
    feed.stream(31 * 60_000)
    await vi.waitFor(() => expect(store.size()).toBe(0))
    expect(store.get(232021966)).toBeUndefined()
    client.stop()
  })

  it('is open once the stream answers, and closed when it ends', async () => {
    const { feed, client } = connect()
    expect(client.status()).toBe('connecting')
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    feed.end()
    await vi.waitFor(() => expect(client.status()).toBe('closed'))
  })

  it('tells subscribers when the status changes', async () => {
    const { feed, client } = connect()
    const seen: string[] = []
    client.subscribe(() => seen.push(client.status()))
    await vi.waitFor(() => expect(seen).toEqual(['open']))
    feed.end()
    await vi.waitFor(() => expect(seen).toEqual(['open', 'closed']))
  })

  it('stamps the last event with server time, heartbeats included', async () => {
    const { feed, client } = connect()
    expect(client.lastEventAt()).toBeNull()
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    feed.sendSnapshot()
    await vi.waitFor(() =>
      expect(client.lastEventAt()).toBe(Date.parse('2026-11-28T13:13:30.000Z')),
    )
    feed.replay(15_000)
    feed.ping()
    await vi.waitFor(() =>
      expect(client.lastEventAt()).toBe(Date.parse('2026-11-28T13:13:45.000Z')),
    )
    client.stop()
  })
})

describe('Vessel Store server time', () => {
  it('reads the server’s clock from the browser’s, by the offset the last event showed', () => {
    const store = createVesselStore()
    expect(store.serverNow(1_000)).toBeNull()
    // The server stamped this event 5 s ahead of the browser's clock.
    store.applySnapshot({ serverTime: 105_000, vessels: [] }, 100_000)
    expect(store.serverNow(100_000)).toBe(105_000)
    expect(store.serverNow(130_000)).toBe(135_000)
    store.applyBatch({ serverTime: 131_000, changed: [], removed: [] }, 130_000)
    expect(store.serverNow(130_000)).toBe(131_000)
  })
})

describe('Vessel Store changes', () => {
  it('tells subscribers what each event changed and removed, a fresh snapshot included', async () => {
    const { feed, store, client } = connect()
    const changes: { changed: number; removed: number[] }[] = []
    store.subscribe(({ changed, removed }) => changes.push({ changed: changed.length, removed }))
    feed.replay(60_000)
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    feed.sendSnapshot()
    await vi.waitFor(() => expect(changes).toHaveLength(1))
    expect(changes[0]).toEqual({ changed: feed.registry.size(), removed: [] })
    expect(store.version()).toBe(1)
    // A snapshot without ISLE OF JURA, as after a reconnect once the worker had removed it.
    const vessels = store.vessels().filter((vessel) => vessel.mmsi !== 232021966)
    store.applySnapshot({ serverTime: feed.clock.now(), vessels }, feed.clock.now())
    expect(changes[1]).toEqual({ changed: vessels.length, removed: [232021966] })
    expect(store.version()).toBe(2)
    client.stop()
  })
})

describe('Feed notice', () => {
  it('raises "delayed" once more than 60 s pass since the last event, heartbeats included', async () => {
    const { feed, client } = connect()
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    feed.sendSnapshot()
    await vi.waitFor(() => expect(client.lastEventAt()).not.toBeNull())
    expect(client.notice()).toBeNull()
    feed.replay(50_000)
    feed.ping()
    await vi.waitFor(() => expect(client.lastEventAt()).toBe(feed.clock.now()))
    feed.replay(60_000)
    expect(client.notice()).toBeNull()
    const seen: (string | null)[] = []
    client.subscribe(() => seen.push(client.notice()))
    feed.replay(1_000)
    expect(client.notice()).toBe('delayed')
    expect(seen).toEqual(['delayed'])
    client.stop()
  })
})

describe('Feed Client reconnecting', () => {
  it('is delayed while disconnected, and clears once a reconnect brings a fresh snapshot', async () => {
    const { feed, store, client } = connect()
    feed.replay(60_000)
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    feed.sendSnapshot()
    await vi.waitFor(() => expect(store.size()).toBeGreaterThan(0))
    feed.offline()
    feed.end()
    await vi.waitFor(() => expect(client.status()).toBe('closed'))
    expect(client.notice()).toBe('delayed')
    // The worker moves on while the client is away.
    for (let i = 0; i < 4; i++) {
      feed.replay(60_000)
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    expect(feed.requests.length).toBeGreaterThan(2)
    expect(client.notice()).toBe('delayed')
    feed.online()
    feed.replay(60_000)
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    expect(client.notice()).toBe('delayed')
    feed.sendSnapshot()
    await vi.waitFor(() => expect(client.notice()).toBeNull())
    expect(byMmsi(store.vessels())).toEqual(byMmsi(feed.registry.snapshot()))
    client.stop()
  })

  it('waits longer after each failed attempt, and never holds two streams', async () => {
    const { feed, client } = connect()
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    feed.offline()
    feed.end()
    await vi.waitFor(() => expect(client.status()).toBe('closed'))
    const attemptsAfter = async (ms: number) => {
      feed.replay(ms)
      await new Promise((resolve) => setTimeout(resolve, 0))
      return feed.requests.length
    }
    // Retries after 1 s, then 2 s, then 4 s.
    expect(await attemptsAfter(999)).toBe(1)
    expect(await attemptsAfter(1)).toBe(2)
    expect(await attemptsAfter(1_999)).toBe(2)
    expect(await attemptsAfter(1)).toBe(3)
    expect(await attemptsAfter(3_999)).toBe(3)
    expect(await attemptsAfter(1)).toBe(4)
    feed.online()
    feed.replay(8_000)
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    expect(feed.openStreams()).toBe(1)
    // Starting again while open opens nothing more.
    client.start()
    feed.replay(60_000)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(feed.requests).toHaveLength(5)
    expect(feed.openStreams()).toBe(1)
    client.stop()
    await vi.waitFor(() => expect(feed.openStreams()).toBe(0))
    feed.replay(60_000)
    expect(feed.requests).toHaveLength(5)
  })

  it('ignores an event it doesn’t know, and drops a stream whose snapshot isn’t JSON', async () => {
    const { feed, store, client } = connect()
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    feed.sendRaw('event: message\ndata: {"serverTime":1,"vessels":[]}\n\n')
    feed.sendSnapshot()
    await vi.waitFor(() => expect(store.size()).toBe(feed.registry.size()))
    expect(client.status()).toBe('open')
    feed.sendRaw('event: snapshot\ndata: {"serverTime":1,"vess\n\n')
    await vi.waitFor(() => expect(client.status()).toBe('closed'))
    feed.replay(1_000)
    await vi.waitFor(() => expect(feed.requests).toHaveLength(2))
    client.stop()
  })

  it('shows busy for a 503, and tries again', async () => {
    const feed = captureFeed()
    feed.busy()
    const store = createVesselStore()
    const client = createFeedClient({ url: FEED_URL, store, fetch: feed.fetch, clock: feed.clock })
    client.start()
    await vi.waitFor(() => expect(client.status()).toBe('busy'))
    expect(client.notice()).toBe('busy')
    feed.online()
    feed.replay(1_000)
    await vi.waitFor(() => expect(client.status()).toBe('open'))
    expect(feed.requests).toHaveLength(2)
    expect(client.notice()).toBeNull()
    feed.sendSnapshot()
    await vi.waitFor(() => expect(store.size()).toBe(feed.registry.size()))
    client.stop()
  })
})
