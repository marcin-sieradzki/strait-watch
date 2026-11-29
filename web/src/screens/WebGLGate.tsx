'use client'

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
      <div className={`glass ${styles.panel}`}>
        <h1 className={styles.title}>This browser can’t draw the 3D map</h1>
        <p className={styles.body}>
          Strait Watch draws the coast with WebGL, which this browser has turned off or doesn’t
          offer. Try another browser, or turn on hardware acceleration in this one’s settings.
        </p>
      </div>
    </div>
  )
}
