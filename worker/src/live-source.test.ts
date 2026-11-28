import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { WebSocketServer } from 'ws'
import { WATCH_AREA } from '@strait-watch/ais'
import type { AisMessage } from './feed-source.ts'
import type { LogEntry } from './log.ts'
import { liveSource, type OpenSocket, type SocketEvents, wsSocket } from './live-source.ts'
import { manualClock } from './testing/manual-clock.ts'

/** A stand-in for aisstream: every socket the source opens, with the server's side of it. */
function fakeAisstream() {
  const sockets: {
    url: string
    sent: unknown[]
    closed: boolean
    open(): void
    receive(message: unknown): void
    hangUp(): void
  }[] = []
  const openSocket: OpenSocket = (url: string, on: SocketEvents) => {
    let ended = false
    const end = () => {
      if (ended) return
      ended = true
      socket.closed = true
      on.close()
    }
    const socket = {
      url,
      sent: [] as unknown[],
      closed: false,
      open: () => on.open(),
      receive: (message: unknown) => on.message(JSON.stringify(message)),
      hangUp: end,
    }
    sockets.push(socket)
    return {
      send: (text: string) => socket.sent.push(JSON.parse(text)),
      close: end,
    }
  }
  const openCount = () => sockets.filter((s) => !s.closed).length
  return { sockets, openSocket, openCount, last: () => sockets[sockets.length - 1] }
}

const KATTEGAT_REPORT = {
  MessageType: 'PositionReport',
  MetaData: { MMSI: 219000001 },
  Message: {
    PositionReport: {
      UserID: 219000001,
      Valid: true,
      NavigationalStatus: 0,
      Sog: 12.3,
      Latitude: 56.5,
      Longitude: 11.5,
      Cog: 180.5,
      TrueHeading: 181,
    },
  },
}
const CONFIRMATION = {
  MessageType: 'SubscriptionConfirmation',
  Message: { CompressionEnabled: true },
}

function startLive() {
  const clock = manualClock()
  const aisstream = fakeAisstream()
  const logs: LogEntry[] = []
  const received: AisMessage[] = []
  const source = liveSource({
    apiKey: 'test-key',
    openSocket: aisstream.openSocket,
    clock,
    log: (event) => logs.push(event),
  })
  source.start((message) => received.push(message))
  return { clock, aisstream, logs, received, source }
}

describe('the live aisstream Feed Source', () => {
  it('subscribes to the Watch Area and the five message types with the key, as soon as the socket opens', () => {
    const { aisstream } = startLive()
    expect(aisstream.sockets).toHaveLength(1)
    const socket = aisstream.last()
    expect(socket.url).toBe('wss://stream.aisstream.io/v0/stream')
    expect(socket.sent).toEqual([])

    socket.open()
    const { south, west, north, east } = WATCH_AREA.latLon
    expect(socket.sent).toEqual([
      {
        APIKey: 'test-key',
        // aisstream wants each corner as [latitude, longitude].
        BoundingBoxes: [
          [
            [south, west],
            [north, east],
          ],
        ],
        FilterMessageTypes: [
          'PositionReport',
          'StandardClassBPositionReport',
          'ExtendedClassBPositionReport',
          'ShipStaticData',
          'StaticDataReport',
        ],
      },
    ])
  })

  it('passes on parsed messages and ignores the subscription confirmation', () => {
    const { aisstream, received } = startLive()
    aisstream.last().open()
    aisstream.last().receive(CONFIRMATION)
    aisstream.last().receive(KATTEGAT_REPORT)
    expect(received).toEqual([
      {
        kind: 'position',
        mmsi: 219000001,
        lat: 56.5,
        lon: 11.5,
        cog: 180.5,
        sog: 12.3,
        heading: 181,
        navStatus: 0,
      },
    ])
  })

  it('reports each raw AIS message as received, junk included, but not the confirmation', () => {
    const clock = manualClock()
    const aisstream = fakeAisstream()
    let received = 0
    liveSource({ apiKey: 'k', openSocket: aisstream.openSocket, clock }).start(
      () => {},
      () => received++,
    )
    aisstream.last().open()
    aisstream.last().receive(CONFIRMATION)
    aisstream.last().receive(KATTEGAT_REPORT)
    const { PositionReport } = KATTEGAT_REPORT.Message
    aisstream.last().receive({
      ...KATTEGAT_REPORT,
      Message: { PositionReport: { ...PositionReport, UserID: 992191234 } },
    })
    expect(received).toBe(2)
  })

  it('reconnects with exponential backoff capped at a minute, never holding two sockets', () => {
    const { aisstream, clock } = startLive()
    const waits: number[] = []
    for (let attempt = 0; attempt < 9; attempt++) {
      const before = aisstream.sockets.length
      aisstream.last().hangUp()
      expect(aisstream.openCount()).toBe(0)
      let waited = 0
      while (aisstream.sockets.length === before) {
        clock.advance(100)
        waited += 100
      }
      expect(aisstream.openCount()).toBe(1)
      waits.push(waited)
    }
    expect(waits).toEqual([1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000, 60_000])
  })

  it('starts the backoff over after a connection that delivered messages', () => {
    const { aisstream, clock } = startLive()
    aisstream.last().hangUp()
    clock.advance(1_000)
    aisstream.last().hangUp()
    clock.advance(2_000)
    expect(aisstream.sockets).toHaveLength(3)

    aisstream.last().open()
    aisstream.last().receive(CONFIRMATION)
    aisstream.last().receive(KATTEGAT_REPORT)
    aisstream.last().hangUp()
    clock.advance(999)
    expect(aisstream.sockets).toHaveLength(3)
    clock.advance(1)
    expect(aisstream.sockets).toHaveLength(4)
  })

  it('treats an error message as the end of the connection, and logs it', () => {
    const { aisstream, clock, logs } = startLive()
    aisstream.last().open()
    aisstream.last().receive({ error: 'Api Key Is Not Valid' })
    expect(aisstream.last().closed).toBe(true)
    expect(logs).toContainEqual({ event: 'aisstream-error', error: 'Api Key Is Not Valid' })
    clock.advance(1_000)
    expect(aisstream.sockets).toHaveLength(2)
  })

  it('reconnects when an open socket goes silent for two minutes', () => {
    const { aisstream, clock } = startLive()
    aisstream.last().open()
    aisstream.last().receive(KATTEGAT_REPORT)
    clock.advance(119_000)
    aisstream.last().receive(KATTEGAT_REPORT)
    clock.advance(119_000)
    expect(aisstream.last().closed).toBe(false)
    clock.advance(1_000)
    expect(aisstream.last().closed).toBe(true)
    clock.advance(1_000)
    expect(aisstream.sockets).toHaveLength(2)
  })

  it('logs each raw message that yields nothing as message-dropped, with why', () => {
    const { aisstream, logs } = startLive()
    aisstream.last().open()
    const { PositionReport } = KATTEGAT_REPORT.Message
    aisstream.last().receive({
      ...KATTEGAT_REPORT,
      Message: { PositionReport: { ...PositionReport, Sog: 85 } },
    })
    aisstream.last().receive(KATTEGAT_REPORT)
    expect(logs.filter((entry) => entry.event === 'message-dropped')).toEqual([
      {
        event: 'message-dropped',
        messageType: 'PositionReport',
        mmsi: 219000001,
        reason: 'impossible-speed',
      },
    ])
  })

  it('logs a tally of dropped messages by reason once a minute', () => {
    const { aisstream, clock, logs } = startLive()
    aisstream.last().open()
    const report = KATTEGAT_REPORT.Message.PositionReport
    const variant = (body: Record<string, unknown>) => ({
      ...KATTEGAT_REPORT,
      Message: { PositionReport: { ...report, ...body } },
    })
    aisstream.last().receive(variant({ Sog: 85 }))
    aisstream.last().receive(variant({ UserID: 992191234 }))
    aisstream.last().receive(variant({ UserID: 992191235 }))
    aisstream.last().receive(KATTEGAT_REPORT)
    clock.advance(60_000)
    expect(logs).toContainEqual({
      event: 'aisstream-drops',
      received: 4,
      dropped: { 'impossible-speed': 1, 'bad-mmsi': 2 },
    })
  })

  it('closes the socket on stop and does not reconnect', () => {
    const { aisstream, clock, source } = startLive()
    aisstream.last().open()
    source.stop()
    expect(aisstream.last().closed).toBe(true)
    clock.advance(10 * 60_000)
    expect(aisstream.sockets).toHaveLength(1)
  })

  it('cancels a pending reconnect on stop', () => {
    const { aisstream, clock, source } = startLive()
    aisstream.last().hangUp()
    source.stop()
    clock.advance(10 * 60_000)
    expect(aisstream.sockets).toHaveLength(1)
  })
})

describe('the ws socket', () => {
  it('sends text, and reads the binary UTF-8 JSON frames aisstream sends, over permessage-deflate', async () => {
    const server = new WebSocketServer({ port: 0, host: '127.0.0.1', perMessageDeflate: true })
    await new Promise<void>((resolve) => server.once('listening', resolve))
    const { port } = server.address() as AddressInfo
    const heard: string[] = []
    let extensions = ''
    server.on('connection', (client, request) => {
      extensions = request.headers['sec-websocket-extensions'] ?? ''
      client.on('message', (data) => {
        heard.push(String(data))
        client.send(Buffer.from(JSON.stringify({ name: 'ÆRØ' }), 'utf8'), { binary: true })
      })
    })

    const messages: string[] = []
    const closed = new Promise<void>((resolve) => {
      const socket = wsSocket(`ws://127.0.0.1:${port}`, {
        open: () => socket.send('{"APIKey":"k"}'),
        message: (text) => {
          messages.push(text)
          socket.close()
        },
        close: resolve,
      })
    })
    await closed
    await new Promise<void>((resolve) => server.close(() => resolve()))

    expect(heard).toEqual(['{"APIKey":"k"}'])
    expect(messages).toEqual(['{"name":"ÆRØ"}'])
    expect(extensions).toContain('permessage-deflate')
  })
})
