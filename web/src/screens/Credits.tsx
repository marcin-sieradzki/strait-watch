import { Attribution } from '@mylder/perron'

/** The always-visible credit line: the AIS stream, the map (OSM's ODbL requires it) and the elevation. */
export function Credits({ className }: { className?: string }) {
  return (
    <Attribution className={className}>
      AIS:{' '}
      <a href="https://aisstream.io/" target="_blank" rel="noreferrer">
        aisstream.io
      </a>{' '}
      · Map ©{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        OpenStreetMap contributors
      </a>{' '}
      · Elevation:{' '}
      <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">
        AWS Terrain Tiles
      </a>
    </Attribution>
  )
}
