import { straitById, type StraitId } from '@strait-watch/ais'
import { Button } from '@ui-sdk/react/button'
import { Alert } from '../ui/Alert.tsx'
import styles from './CloseUpPanel.module.css'

/**
 * What shows while a Close-up is entered or open: the Strait's name and the Back button, and an
 * Alert if the Close-up's land `failed` to load (Back still works). The land is small and fades in
 * over the Overview's when it arrives, so nothing waits on it.
 */
export function CloseUpPanel({
  className,
  strait,
  failed,
  onBack,
}: {
  className?: string
  strait: StraitId
  failed: boolean
  onBack: () => void
}) {
  const { name } = straitById(strait)
  return (
    <section aria-label="Close-up" className={`glass ${styles.panel} ${className ?? ''}`}>
      <div className={styles.bar}>
        <h2 className={styles.name}>{name}</h2>
        <Button className={styles.back} onClick={onBack}>
          Back to the Overview
        </Button>
      </div>
      {failed ? (
        <Alert color="danger" title={`The ${name} close-up didn’t load`}>
          Go back to the Overview, or reload the page to try again.
        </Alert>
      ) : null}
    </section>
  )
}
