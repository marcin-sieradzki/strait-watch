'use client'

import { straitById, type Mmsi, type StraitId } from '@strait-watch/ais'
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
  type SortingState,
} from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Button } from '@ui-sdk/react/button'
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
  type RefObject,
} from 'react'
import { CLASS_NAME, reportAge } from '../card/vessel-facts.ts'
import type { VesselStore } from '../feed/vessel-store.ts'
import { freshTableMemory, type VesselTableMemory } from './table-memory.ts'
import { vesselRows, type VesselRow } from './vessel-rows.ts'
import styles from './VesselTable.module.css'

const ROW_HEIGHT = 36
/** How often "Last report" counts up. */
const TICK_MS = 1_000
const format = new Intl.NumberFormat('en')

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
})
const column = createColumnHelper<typeof features, VesselRow>()

/** The table's columns; the age column reads the server clock, which it is handed as `now`. */
function columnsAt() {
  return column.columns([
    column.accessor('name', { header: 'Vessel', sortFn: 'alphanumeric' }),
    column.accessor('vesselClass', {
      header: 'Class',
      sortFn: 'alphanumeric',
      cell: (info) => CLASS_NAME[info.getValue()],
    }),
    // Unknown as undefined, which `sortUndefined` keeps last in either direction (null would sort first).
    column.accessor((row) => row.sog ?? undefined, {
      id: 'sog',
      header: 'Speed',
      sortFn: 'basic',
      sortUndefined: 'last',
      sortDescFirst: true,
      cell: (info) => {
        const knots = info.getValue()
        return knots === undefined ? '–' : `${knots.toFixed(1)} kn`
      },
    }),
    column.accessor((row) => (row.strait ? straitById(row.strait).name : undefined), {
      id: 'strait',
      header: 'Strait',
      sortFn: 'alphanumeric',
      sortUndefined: 'last',
      cell: (info) => info.getValue() ?? '–',
    }),
    column.accessor('lastReportAt', {
      header: 'Last report',
      sortFn: 'basic',
      sortDescFirst: true,
    }),
  ])
}
const COLUMNS = columnsAt()

/** The browser's clock, re-read every second while mounted. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  return now
}

/**
 * Every Vessel the feed reports, in a table beside the scene that follows each batch: its name,
 * Vessel Class, speed, the Strait it is in and how long ago it last reported. Only the rows in
 * view are in the page (TanStack Virtual), so a thousand Vessels scroll as lightly as ten. In a
 * Close-up it lists that Strait's Vessels alone. Each column header sorts by it, and each
 * Vessel's name picks it, through the same `onPick` as a click in the scene. The list folds away
 * under its heading.
 */
export function VesselTable({
  className,
  store,
  strait,
  onPick,
  memory: given,
  ref,
}: {
  className?: string
  /** The table's panel, which the Overview frames the map beside. */
  ref?: Ref<HTMLDivElement>
  store: VesselStore
  /** The Strait of the Close-up being shown, or null in the Overview. */
  strait: StraitId | null
  onPick: (mmsi: Mmsi) => void
  /** Kept by the parent, so the sort, fold and scroll outlive the table while a Card is open. */
  memory?: RefObject<VesselTableMemory>
}) {
  const own = useRef<VesselTableMemory>(freshTableMemory())
  const memory = given ?? own
  const version = useSyncExternalStore(store.subscribe, store.version, store.version)
  // `version` changes with every applied event: the rows are rebuilt then, and only then.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => vesselRows(store.vessels(), strait), [store, strait, version])
  const [sorting, setSorting] = useState<SortingState>(() => memory.current.sorting)
  useEffect(() => {
    memory.current.sorting = sorting
  }, [memory, sorting])
  const table = useTable({
    features,
    columns: COLUMNS,
    data,
    state: { sorting },
    onSortingChange: setSorting,
    getRowId: (row) => String(row.mmsi),
    enableSortingRemoval: false,
  })
  const rows = table.getRowModel().rows
  // State, not a ref: the list mounts again when it unfolds, and the virtualizer must re-render to see it.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  // The virtualizer hands back fresh offsets on every render by design; nothing memoizes them here.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scroller,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (index) => rows[index]!.id,
    overscan: 8,
    // Back where it was, unless it was another Strait's list.
    initialOffset: () => (memory.current.strait === strait ? memory.current.scrollTop : 0),
  })
  // The virtualizer starts at `initialOffset` but leaves the element where it is: put it there too.
  useLayoutEffect(() => {
    if (scroller && memory.current.strait === strait) scroller.scrollTop = memory.current.scrollTop
    // Only when the list mounts, not as it scrolls.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [scroller])
  const now = useNow()
  const serverNow = store.serverNow(now)
  const heading = strait ? `Vessels in ${straitById(strait).name}` : 'Vessels'

  return (
    <Collapsible
      ref={ref}
      defaultOpen={memory.current.open}
      onOpenChange={(open) => {
        memory.current.open = open
      }}
      className={`glass ${styles.panel} ${className ?? ''}`}
    >
      <CollapsibleTrigger className={styles.trigger}>
        <span className={styles.heading}>{heading}</span>
        <span className={styles.count}>{format.format(rows.length)}</span>
        <svg className={styles.chevron} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </CollapsibleTrigger>
      <CollapsiblePanel className={styles.body}>
        <div
          ref={setScroller}
          className={styles.scroller}
          onScroll={(event) => {
            memory.current.scrollTop = event.currentTarget.scrollTop
            memory.current.strait = strait
          }}
        >
          <table className={styles.table} aria-label={heading} aria-rowcount={rows.length + 1}>
            <thead className={styles.head}>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className={styles.row}>
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted()
                    return (
                      // Labelled by its sort button's text, which the rule can't see through Button.
                      // oxlint-disable-next-line jsx-a11y/control-has-associated-label
                      <th
                        key={header.id}
                        className={styles.th}
                        data-column={header.id}
                        aria-sort={
                          sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'
                        }
                      >
                        <Button
                          className={styles.sort}
                          data-sorted={sorted || undefined}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          <table.FlexRender header={header} />
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="m7 10 5-5 5 5M7 14l5 5 5-5" />
                          </svg>
                        </Button>
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            <tbody className={styles.tbody} style={{ height: virtualizer.getTotalSize() }}>
              {virtualizer.getVirtualItems().map((item) => {
                const row = rows[item.index]!
                return (
                  <tr
                    key={row.id}
                    className={styles.row}
                    aria-rowindex={item.index + 2}
                    style={{ transform: `translateY(${item.start}px)` }}
                    onClick={(event) => {
                      if (event.target instanceof Element && event.target.closest('button')) return
                      onPick(row.original.mmsi)
                    }}
                  >
                    {row.getAllCells().map((cell) => (
                      <td key={cell.id} className={styles.td} data-column={cell.column.id}>
                        {cell.column.id === 'name' ? (
                          <Button className={styles.pick} onClick={() => onPick(row.original.mmsi)}>
                            {row.original.name}
                          </Button>
                        ) : cell.column.id === 'lastReportAt' ? (
                          serverNow === null ? (
                            '–'
                          ) : (
                            reportAge(serverNow - row.original.lastReportAt)
                          )
                        ) : (
                          <table.FlexRender cell={cell} />
                        )}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <p className={styles.empty}>No Vessels reporting here right now.</p>
          ) : null}
        </div>
      </CollapsiblePanel>
    </Collapsible>
  )
}
