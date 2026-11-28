import WebSocket from 'ws'
import { WATCH_AREA } from '@strait-watch/ais'
import { AIS_MESSAGE_TYPES, parseAisstreamMessage, type DropReason } from './aisstream.ts'
import { droppedEntry } from './capture.ts'
import { systemClock, type Clock } from './clock.ts'
import type { FeedSource } from './feed-source.ts'
import { jsonLog, type Log } from './log.ts'

export const AISSTREAM_URL = 'wss://stream.aisstream.io/v0/stream'

/** What the socket tells its owner. `close` comes once per socket, however it ended. */
export type SocketEvents = { open(): void; message(text: string): void; close(): void }
export type AisSocket = { send(text: string): void; close(): void }
/** Opens a websocket: `ws` in production, a fake in tests (no test touches aisstream). */
export type OpenSocket = (url: string, on: SocketEvents) => AisSocket

export type ConnectionOptions = {
  /** The aisstream key, from `AISSTREAM_API_KEY`. Only the worker holds it (ADR 0002). */
  apiKey: string
  openSocket?: OpenSocket
  clock?: Clock
  /** Structured logs; quiet by default. */
  log?: Log
}

export type AisstreamConnection = {
  /** Connects, and calls `onRaw` with each raw aisstream message and when it arrived (epoch ms). */
  start(onRaw: (raw: unknown, receivedAt: number) => void): void
  stop(): void
}

const FIRST_RETRY_MS = 1_000
const MAX_RETRY_MS = 60_000
/** The Watch Area sends several messages a second; two silent minutes means a dead socket. */
const SILENCE_MS = 120_000
const DROP_TALLY_MS = 60_000

/**
 * The one aisstream subscription (ADR 0002): the Watch Area as the box and the five message types
 * we parse. It holds at most one socket, sends the subscription as soon as it opens (aisstream
 * closes a socket that hasn't subscribed within 3 s), and reconnects after a close with backoff
 * doubling from 1 s up to a minute. A connection that delivered an AIS message starts the backoff
 * over. An `{"error": ...}` message, or two minutes of silence, ends the connection.
 */
export function aisstreamConnection({
  apiKey,
  openSocket = wsSocket,
  clock = systemClock,
  log = () => {},
}: ConnectionOptions): AisstreamConnection {
  const { south, west, north, east } = WATCH_AREA.latLon
  const subscription = JSON.stringify({
    APIKey: apiKey,
    BoundingBoxes: [
      [
        [south, west],
        [north, east],
      ],
    ],
    FilterMessageTypes: AIS_MESSAGE_TYPES,
  })

  let stopped = true
  let socket: AisSocket | null = null
  let retryMs = FIRST_RETRY_MS
  let cancelRetry: (() => void) | null = null
  let cancelWatchdog: (() => void) | null = null

  const connect = (onRaw: (raw: unknown, receivedAt: number) => void) => {
    cancelRetry = null
    let lastHeardAt = clock.now()
    let current: AisSocket | null = null

    const watch = (deadline: number) => {
      cancelWatchdog = clock.setTimeout(() => {
        if (lastHeardAt + SILENCE_MS > clock.now()) return watch(lastHeardAt + SILENCE_MS)
        log({ event: 'aisstream-silent', seconds: SILENCE_MS / 1000 })
        current?.close()
      }, deadline - clock.now())
    }

    current = openSocket(AISSTREAM_URL, {
      open() {
        log({ event: 'aisstream-open' })
        current?.send(subscription)
        lastHeardAt = clock.now()
        watch(lastHeardAt + SILENCE_MS)
      },
      message(text) {
        const receivedAt = clock.now()
        lastHeardAt = receivedAt
        let raw: unknown
        try {
          raw = JSON.parse(text)
        } catch {
          log({ event: 'aisstream-unreadable', length: text.length })
          return
        }
        if (isRecord(raw) && 'error' in raw) {
          log({ event: 'aisstream-error', error: raw.error })
          current?.close()
          return
        }
        if (isRecord(raw) && raw.MessageType === 'SubscriptionConfirmation') {
          log({ event: 'aisstream-subscribed' })
          return
        }
        retryMs = FIRST_RETRY_MS
        onRaw(raw, receivedAt)
      },
      close() {
        cancelWatchdog?.()
        cancelWatchdog = null
        if (socket === current) socket = null
        current = null
        if (stopped) return
        log({ event: 'aisstream-closed', retryInSeconds: retryMs / 1000 })
        cancelRetry = clock.setTimeout(() => connect(onRaw), retryMs)
        retryMs = Math.min(retryMs * 2, MAX_RETRY_MS)
      },
    })
    if (current !== null) socket = current
  }

  return {
    start(onRaw) {
      if (!stopped) return
      stopped = false
      retryMs = FIRST_RETRY_MS
      connect(onRaw)
    },
    stop() {
      stopped = true
      cancelRetry?.()
      cancelRetry = null
      socket?.close()
      socket = null
    },
  }
}

/**
 * A Feed Source on the live aisstream feed: aisstreamConnection's messages through
 * parseAisstreamMessage. Each raw message that yields nothing is logged as `message-dropped` with
 * its reason, as a Capture replay does, and once a minute a tally of messages and drops.
 */
export function liveSource(options: ConnectionOptions): FeedSource {
  const connection = aisstreamConnection(options)
  const { clock = systemClock, log = () => {} } = options
  let cancelTally: (() => void) | null = null

  return {
    start(onMessage, onReceived = () => {}) {
      let received = 0
      let dropped: Partial<Record<DropReason, number>> = {}
      const onDrop = (reason: DropReason) => {
        dropped[reason] = (dropped[reason] ?? 0) + 1
      }
      cancelTally = clock.setInterval(() => {
        log({ event: 'aisstream-drops', received, dropped })
        received = 0
        dropped = {}
      }, DROP_TALLY_MS)
      connection.start((raw) => {
        received++
        onReceived()
        let reason: DropReason | null = null
        const messages = parseAisstreamMessage(raw, (why) => {
          reason = why
          onDrop(why)
        })
        if (messages.length === 0) log({ ...droppedEntry(raw), reason })
        for (const message of messages) onMessage(message)
      })
    },
    stop() {
      cancelTally?.()
      cancelTally = null
      connection.stop()
    },
  }
}

/**
 * The real socket, on `ws`: its client asks for permessage-deflate, which aisstream needs for full
 * bandwidth. aisstream sends binary frames of UTF-8 JSON; `ws` answers its pings itself.
 */
export const wsSocket: OpenSocket = (url, on) => {
  const ws = new WebSocket(url, { perMessageDeflate: true, handshakeTimeout: 10_000 })
  ws.on('open', () => on.open())
  ws.on('message', (data: WebSocket.RawData) => on.message(rawDataToText(data)))
  // `ws` always follows an error with a close event, which is where reconnecting happens.
  ws.on('error', (error) => jsonLog({ event: 'aisstream-socket-error', error: error.message }))
  ws.on('close', () => on.close())
  return {
    send: (text) => ws.send(text),
    close: () => ws.close(),
  }
}

function rawDataToText(data: WebSocket.RawData): string {
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8')
  if (Buffer.isBuffer(data)) return data.toString('utf8')
  return Buffer.from(data).toString('utf8')
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}
