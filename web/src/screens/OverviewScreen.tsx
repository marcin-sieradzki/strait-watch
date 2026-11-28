import { Credits } from './Credits.tsx'
import { OverviewStage } from './OverviewStage.tsx'
import styles from './OverviewScreen.module.css'

/** The app shell: the scene full-bleed, the loading state over it, the credit line in a corner. */
export function OverviewScreen() {
  return (
    <main className={styles.screen}>
      <OverviewStage sceneClassName={styles.stage} overlayClassName={styles.loading} />
      <Credits className={styles.credits} />
    </main>
  )
}
