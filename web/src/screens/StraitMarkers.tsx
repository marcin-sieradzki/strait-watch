import { Button } from '@mylder/perron'
import { STRAITS, type StraitId } from '@strait-watch/ais'
import type { RefObject } from 'react'
import styles from './StraitMarkers.module.css'

/**
 * A marker on each Strait in the Overview, so visitors see where there is more to fly into: design
 * B's dark marker, an outline Perron Button (a light edge and light words) on a dark plate of
 * Perron's overlay surface, so it reads over the map without glaring, that flies into its
 * Close-up. The scene moves each plate over its Strait every frame through `markersRef`, so React
 * never re-renders them as the camera moves.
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
        <span
          key={id}
          className={styles.marker}
          ref={(element) => {
            if (!element) return
            markersRef.current.set(id, element)
            return () => {
              markersRef.current.delete(id)
            }
          }}
        >
          <Button
            variant="outline"
            size="small"
            aria-label={`Fly into ${name}`}
            onClick={() => onPick(id)}
          >
            {name}
          </Button>
        </span>
      ))}
    </div>
  )
}
