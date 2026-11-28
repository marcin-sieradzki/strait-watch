import { Select } from '@mylder/perron'
import { STRAITS, type StraitId } from '@strait-watch/ais'

const ITEMS = STRAITS.map(({ id, name }) => ({ value: id, label: name }))

/** Perron's Select listing every Strait in the registry; choosing one flies into its Close-up. */
export function StraitPicker({
  className,
  strait,
  onPick,
}: {
  className?: string
  /** The Strait being entered or shown, or null in the Overview. */
  strait: StraitId | null
  onPick: (strait: StraitId) => void
}) {
  return (
    <Select
      className={className}
      label="Fly into a Strait"
      placeholder="Choose a Strait"
      items={ITEMS}
      value={strait}
      onChange={(_event, value) => {
        const picked = STRAITS.find(({ id }) => id === value)
        if (picked) onPick(picked.id)
      }}
    />
  )
}
