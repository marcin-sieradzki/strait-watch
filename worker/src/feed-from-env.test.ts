import { describe, expect, it } from 'vitest'
import { feedFromEnv } from './feed-from-env.ts'

describe('feedFromEnv', () => {
  it('uses the live aisstream feed when AISSTREAM_API_KEY is set', () => {
    expect(feedFromEnv({ AISSTREAM_API_KEY: 'k', NODE_ENV: 'production' })).toEqual({
      feed: 'aisstream',
      apiKey: 'k',
    })
  })

  it('replays the hand-written Capture, looping in real time, when there is no key outside production', () => {
    const feed = feedFromEnv({})
    expect(feed).toMatchObject({ feed: 'capture', speed: 1, loop: true })
    expect(feed.feed === 'capture' && String(feed.capture)).toMatch(/fixtures\/handful\.ndjson$/)
    expect(feedFromEnv({ CAPTURE: 'x.ndjson', SPEED: '4', LOOP: '0' })).toEqual({
      feed: 'capture',
      capture: 'x.ndjson',
      speed: 4,
      loop: false,
    })
  })

  it('refuses to replay a Capture in production, so fake Vessels never reach the public', () => {
    expect(() => feedFromEnv({ NODE_ENV: 'production' })).toThrow(/AISSTREAM_API_KEY/)
    expect(() => feedFromEnv({ NODE_ENV: 'production', CAPTURE: 'x.ndjson' })).toThrow(
      /AISSTREAM_API_KEY/,
    )
  })

  it('refuses a SPEED that is not a positive number', () => {
    expect(() => feedFromEnv({ SPEED: '0' })).toThrow(/SPEED/)
  })
})
