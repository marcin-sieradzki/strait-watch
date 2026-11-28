import { Button } from '@mylder/perron'
import { STRAITS, type StraitId } from '@strait-watch/ais'
import type { RefObject } from 'react'
import styles from './StraitMarkers.module.css'

/**
 * A marker on each Strait in the Overview, so visitors see where there is more to fly into: a
 * solid Perron Button, so it reads over the terrain, that flies into its Close-up. The scene moves
 * each one over its Strait every frame through `markersRef`, so React never re-renders them as the
 * camera moves.
 */
export function StraitMarkers({
  className,
  markersRef,
  onPick,
}: {
  className?: string
  markersRef: RefObject<Map<StraitId, HTMLElement>>
  onPick: (strait: StraitId) => void
}) {
  return (
    <div className={`${styles.layer} ${className ?? ''}`}>
      {STRAITS.map(({ id, name }) => (
        <Button
          key={id}
          className={styles.marker}
          variant="solid"
          size="small"
          aria-label={`Fly into ${name}`}
          onClick={() => onPick(id)}
          ref={(element) => {
            if (!element) return
            markersRef.current.set(id, element)
            return () => {
              markersRef.current.delete(id)
            }
          }}
        >
          {name}
        </Button>
      ))}
    </div>
  )
}
