'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { createFeedClient, type FeedClient, type FeedNotice } from './feed-client.ts'
import { feedUrl } from './feed-url.ts'
import { createVesselStore, type VesselStore } from './vessel-store.ts'

/**
 * The page's Vessel Store and the Feed Client that fills it from the worker at `url`
 * (`feedUrl`: `NEXT_PUBLIC_FEED_URL`, else the live worker in production). Both live for the component's lifetime; the
 * stream is open while it is mounted. With no URL there is no client and the store stays
 * empty.
 */
export function useFeed(
  // Read in full here so Next inlines both at build time.
  url: string | undefined = feedUrl(process.env.NEXT_PUBLIC_FEED_URL, process.env.NODE_ENV),
): {
  store: VesselStore
  client: FeedClient | null
} {
  const [feed] = useState(() => {
    const store = createVesselStore()
    return { store, client: url ? createFeedClient({ url, store }) : null }
  })

  useEffect(() => {
    feed.client?.start()
    return () => feed.client?.stop()
  }, [feed])

  return feed
}

const noSubscription = () => () => {}

/** What the Feed Notice should say for `client`, kept current; null with no client. */
export function useFeedNotice(client: FeedClient | null): FeedNotice | null {
  return useSyncExternalStore(
    client ? client.subscribe : noSubscription,
    () => client?.notice() ?? null,
    () => null,
  )
}
