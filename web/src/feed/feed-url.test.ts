import { describe, expect, it } from 'vitest'
import { feedUrl } from './feed-url.ts'

describe('the feed URL', () => {
  it('is NEXT_PUBLIC_FEED_URL whenever it is set', () => {
    expect(feedUrl('http://localhost:8090', 'development')).toBe('http://localhost:8090')
    expect(feedUrl('http://localhost:8090', 'production')).toBe('http://localhost:8090')
  })

  it('falls back to the live worker only in a production build', () => {
    expect(feedUrl(undefined, 'production')).toBe('https://strait-watch-worker.fly.dev')
  })

  it('is none in development with the variable unset, so `npm run dev` never streams production', () => {
    expect(feedUrl(undefined, 'development')).toBeUndefined()
    expect(feedUrl(undefined, 'test')).toBeUndefined()
  })
})
