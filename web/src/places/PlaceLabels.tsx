import { Text } from '@mylder/perron'
import type { RefObject } from 'react'
import type { ViewState } from '../view/view.ts'
import styles from './PlaceLabels.module.css'
import { placesShown } from './places.ts'

/**
 * The place names the view shows (places.ts), as small grey map labels over the canvas. Like the
 * Strait markers, the scene moves each one over its town every frame through `labelsRef`, keyed by
 * name, so React never re-renders them as the camera moves. They are map text only: they take no
 * pointer events, and render under the Strait markers so they never cover one.
 */
export function PlaceLabels({
  view,
  labelsRef,
}: {
  view: ViewState
  labelsRef: RefObject<Map<string, HTMLElement>>
}) {
  return (
    <div className={styles.layer} aria-hidden>
      {placesShown(view).map(({ name }) => (
        <Text
          key={name}
          className={styles.label}
          variant="caption"
          emphasis="secondary"
          ref={(element) => {
            if (!element) return
            labelsRef.current.set(name, element)
            return () => {
              labelsRef.current.delete(name)
            }
          }}
        >
          {name}
        </Text>
      ))}
    </div>
  )
}
