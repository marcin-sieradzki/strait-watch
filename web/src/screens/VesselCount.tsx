import { Text } from '@mylder/perron'
import { useSyncExternalStore } from 'react'
import type { VesselStore } from '../feed/vessel-store.ts'

const format = new Intl.NumberFormat('en')

/**
 * The top bar's "N Vessels reporting": how many Vessels the store holds, kept current as the feed
 * applies each event. Its own component, so only it re-renders on every batch.
 */
export function VesselCount({ className, store }: { className?: string; store: VesselStore }) {
  const count = useSyncExternalStore(store.subscribe, store.size, () => 0)
  return (
    <Text className={className} variant="body-sm" emphasis="secondary">
      {`${format.format(count)} ${count === 1 ? 'Vessel' : 'Vessels'} reporting`}
    </Text>
  )
}
