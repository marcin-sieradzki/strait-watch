import { Attribution } from '@mylder/perron'

/** The always-visible credit line (OSM's ODbL requires it). The AIS credit joins it in spec 03. */
export function Credits({ className }: { className?: string }) {
  return (
    <Attribution className={className}>
      Map ©{' '}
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
