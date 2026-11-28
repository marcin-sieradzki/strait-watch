import { Alert, Button, Progress, Surface, Text } from '@mylder/perron'
import { straitById, type StraitId } from '@strait-watch/ais'
import styles from './CloseUpPanel.module.css'

/**
 * What shows while a Close-up is entered or open: the Strait's name, the Back button, and the
 * Close-up's loading state, or an Alert if its file didn't load (Back still works).
 */
export function CloseUpPanel({
  className,
  strait,
  status,
  onBack,
}: {
  className?: string
  strait: StraitId
  status: 'idle' | 'loading' | 'ready' | 'failed'
  onBack: () => void
}) {
  const { name } = straitById(strait)
  return (
    <Surface
      variant="glass"
      className={`${styles.panel} ${className ?? ''}`}
      render={<section aria-label="Close-up" />}
    >
      <div className={styles.bar}>
        <h1 className={styles.name}>
          <Text variant="heading-md">{name}</Text>
        </h1>
        <Button variant="outline" size="small" onClick={onBack}>
          Back to the Overview
        </Button>
      </div>
      {status === 'failed' ? (
        <Alert color="danger" title={`The ${name} close-up didn’t load`}>
          Go back to the Overview, or reload the page to try again.
        </Alert>
      ) : status === 'ready' ? null : (
        <Progress label={`Loading the ${name} close-up`} value={null} />
      )}
    </Surface>
  )
}
