'use client'

import { EmptyState, Surface } from '@mylder/perron'
import { useRef, useSyncExternalStore, type ReactNode } from 'react'
import { hasWebGL } from '../scene/webgl.ts'
import styles from './WebGLGate.module.css'

const neverChanges = () => () => {}

/**
 * The scene where the browser has WebGL, or else a plain message saying it can't draw the map,
 * instead of a blank page. The server renders the scene, as nearly every browser has WebGL.
 */
export function WebGLGate({ children }: { children: ReactNode }) {
  // Asked once: each ask makes a canvas and a context.
  const supported = useRef<boolean | null>(null)
  const ok = useSyncExternalStore(
    neverChanges,
    () => (supported.current ??= hasWebGL()),
    () => true,
  )
  if (ok) return children
  return (
    <div className={styles.screen}>
      <Surface variant="glass" className={styles.panel}>
        <EmptyState
          title="This browser can’t draw the 3D map"
          // oxlint-disable-next-line jsx-a11y/heading-has-content -- EmptyState fills it with the title.
          slotProps={{ title: { render: <h1 /> } }}
        >
          Strait Watch draws the coast with WebGL, which this browser has turned off or doesn’t
          offer. Try another browser, or turn on hardware acceleration in this one’s settings.
        </EmptyState>
      </Surface>
    </div>
  )
}
