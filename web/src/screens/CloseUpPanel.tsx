import { Button, Surface, Text } from '@mylder/perron'
import { straitById, type StraitId } from '@strait-watch/ais'
import styles from './CloseUpPanel.module.css'

/**
 * What shows while a Close-up is entered or open: the Strait's name and the Back button. The
 * Close-up's land is small and fades in over the Overview's when it arrives, so nothing waits on it.
 */
export function CloseUpPanel({
  className,
  strait,
  onBack,
}: {
  className?: string
  strait: StraitId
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
        <h2 className={styles.name}>
          <Text variant="heading-md">{name}</Text>
        </h2>
        <Button variant="outline" size="small" onClick={onBack}>
          Back to the Overview
        </Button>
      </div>
    </Surface>
  )
}
