import { Alert, Progress, Surface } from '@mylder/perron'
import styles from './TerrainLoading.module.css'

/** What shows over the sea until the coast has arrived: Perron's Progress, or an Alert if it failed. */
export function TerrainLoading({
  className,
  progress,
  failed,
}: {
  className?: string
  /** The share downloaded, 0–100, or null while not known. */
  progress: number | null
  failed: boolean
}) {
  return (
    <div className={className}>
      {failed ? (
        <Alert color="danger" title="The coast didn’t load">
          Reload the page to try again.
        </Alert>
      ) : (
        <Surface variant="glass" className={styles.panel}>
          <Progress label="Loading the coast" value={progress} />
        </Surface>
      )}
    </div>
  )
}
