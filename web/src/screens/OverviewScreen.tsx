import { Credits } from './Credits.tsx'
import { OverviewStage } from './OverviewStage.tsx'
import styles from './OverviewScreen.module.css'

/** The app shell: the scene and its controls full-bleed, the credit line in a corner. */
export function OverviewScreen() {
  return (
    <main className={styles.screen}>
      <OverviewStage />
      <Credits className={styles.credits} />
    </main>
  )
}
