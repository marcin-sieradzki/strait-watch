import styles from './Credits.module.css'

/** The always-visible credit line: the AIS stream, and the map (OSM's ODbL requires it). */
export function Credits({ className }: { className?: string }) {
  return (
    <p className={`${styles.credits} ${className ?? ''}`}>
      AIS:{' '}
      <a href="https://aisstream.io/" target="_blank" rel="noreferrer">
        aisstream.io
      </a>{' '}
      · Map ©{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        OpenStreetMap contributors
      </a>
    </p>
  )
}
