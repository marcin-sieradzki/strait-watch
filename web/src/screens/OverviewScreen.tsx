import { Credits } from './Credits.tsx'
import { OverviewStage } from './OverviewStage.tsx'
import styles from './OverviewScreen.module.css'
import { WebGLGate } from './WebGLGate.tsx'

/**
 * The app shell: the scene and its controls full-bleed (or a message where there is no WebGL), the
 * credit line in a corner.
 */
export function OverviewScreen() {
  return (
    <main className={styles.screen}>
      <WebGLGate>
        <OverviewStage />
      </WebGLGate>
      <Credits className={styles.credits} />
    </main>
  )
}
