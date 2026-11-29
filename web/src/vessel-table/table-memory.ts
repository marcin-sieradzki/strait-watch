import type { StraitId } from '@strait-watch/ais'
import type { SortingState } from '@tanstack/react-table'

/**
 * What the table keeps while a Vessel's Card takes its place: the sort, whether the list is
 * folded, and how far it was scrolled (and in which list, the Overview's or a Strait's).
 */
export type VesselTableMemory = {
  sorting: SortingState
  open: boolean
  scrollTop: number
  strait: StraitId | null
}

/** The table as it first opens: by name, unfolded, at the top. */
export function freshTableMemory(): VesselTableMemory {
  return { sorting: [{ id: 'name', desc: false }], open: true, scrollTop: 0, strait: null }
}
