import { Scene } from '../scene/Scene.tsx'
import { Credits } from './Credits.tsx'
import styles from './OverviewScreen.module.css'

/** The app shell: the scene full-bleed, with the credit line pinned to a corner. */
export function OverviewScreen() {
  return (
    <main className={styles.screen}>
      <Scene className={styles.stage} />
      <Credits className={styles.credits} />
    </main>
  )
}
