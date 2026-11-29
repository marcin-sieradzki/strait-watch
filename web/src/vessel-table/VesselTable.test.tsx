import { STRAITS, boxCentre } from '@strait-watch/ais'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVesselStore } from '../feed/vessel-store.ts'
import { testVessel } from '../vessels/testing/vessel.ts'
import { freshTableMemory, type VesselTableMemory } from './table-memory.ts'
import { VesselTable } from './VesselTable.tsx'

const T0 = Date.UTC(2026, 10, 29, 12, 0, 0)
const oresund = boxCentre(STRAITS.find(({ id }) => id === 'oresund')!.extent)
const skagen = boxCentre(STRAITS.find(({ id }) => id === 'skagen')!.extent)

// jsdom lays nothing out, so the virtualizer would see a scroller 0px tall and show no rows: give
// every element a 360px viewport, room for ten 36px rows.
const sizes = ['offsetHeight', 'offsetWidth', 'clientHeight', 'clientWidth'] as const
const saved = sizes.map((key) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, key))
beforeAll(() => {
  for (const key of sizes)
    Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get: () => 360 })
})
afterAll(() => {
  sizes.forEach((key, i) => {
    const descriptor = saved[i]
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor)
  })
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(T0)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const ferry = testVessel(219_000_001, {
  ...oresund,
  name: 'HAMLET',
  vesselClass: 'passenger',
  sog: 11.4,
  lastReportAt: T0 - 12_000,
})
const tanker = testVessel(219_000_002, {
  ...skagen,
  name: 'ALFA',
  vesselClass: 'tanker',
  sog: 3,
  lastReportAt: T0 - 8_000,
})
const silent = testVessel(219_000_003, {
  x: 0,
  y: 0,
  name: null,
  vesselClass: 'other',
  sog: null,
  lastReportAt: T0 - 120_000,
})

function renderTable(
  vessels = [ferry, tanker, silent],
  strait: 'oresund' | 'skagen' | null = null,
  memory?: { current: VesselTableMemory },
) {
  const store = createVesselStore()
  store.applySnapshot({ serverTime: T0, vessels }, T0)
  const onPick = vi.fn<(mmsi: number) => void>()
  const view = render(<VesselTable store={store} strait={strait} onPick={onPick} memory={memory} />)
  // Folded, the list (and its table) is not in the page.
  return { store, onPick, view, table: screen.queryByRole('table')! }
}

/** The body rows' cells, as text. */
function cells(table: HTMLElement): string[][] {
  const [, body] = within(table).getAllByRole('rowgroup')
  return within(body!)
    .queryAllByRole('row')
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent ?? ''),
    )
}

describe('the Vessel table', () => {
  it('lists every Vessel by name, with its class, speed, Strait and last report', () => {
    const { table } = renderTable()
    expect(table.getAttribute('aria-label')).toBe('Vessels')
    expect(cells(table)).toEqual([
      ['ALFA', 'Tanker', '3.0 kn', 'Skagen', '8 s ago'],
      ['HAMLET', 'Passenger', '11.4 kn', 'Øresund', '12 s ago'],
      ['MMSI 219000003', 'Other', '–', '–', '2 min ago'],
    ])
  })

  it('counts the Vessels under its heading', () => {
    renderTable()
    expect(screen.getByRole('button', { name: /Vessels\s*3/ })).toBeTruthy()
  })

  it('lists only the Close-up’s Strait’s Vessels', () => {
    const { table } = renderTable(undefined, 'skagen')
    expect(table.getAttribute('aria-label')).toBe('Vessels in Skagen')
    expect(cells(table).map(([name]) => name)).toEqual(['ALFA'])
  })

  it('sorts by a column when its header is pressed, fastest first for speed', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { table } = renderTable()
    const speed = within(table).getByRole('button', { name: 'Speed' })
    await user.click(speed)
    expect(cells(table).map(([name]) => name)).toEqual(['HAMLET', 'ALFA', 'MMSI 219000003'])
    expect(speed.closest('th')?.getAttribute('aria-sort')).toBe('descending')
    await user.click(speed)
    expect(cells(table).map(([name]) => name)).toEqual(['ALFA', 'HAMLET', 'MMSI 219000003'])
    expect(speed.closest('th')?.getAttribute('aria-sort')).toBe('ascending')
  })

  it('follows each batch: new reports, new Vessels and Vessels gone', () => {
    const { store, table } = renderTable()
    act(() =>
      store.applyBatch(
        {
          serverTime: T0,
          changed: [
            { ...ferry, sog: 0.4, lastReportAt: T0 },
            testVessel(219_000_004, { name: 'BRAVO', vesselClass: 'cargo', sog: 9 }),
          ],
          removed: [silent.mmsi],
        },
        T0,
      ),
    )
    expect(cells(table).map(([name, , speed]) => [name, speed])).toEqual([
      ['ALFA', '3.0 kn'],
      ['BRAVO', '9.0 kn'],
      ['HAMLET', '0.4 kn'],
    ])
  })

  it('counts the last report up each second', () => {
    const { table } = renderTable([tanker])
    act(() => vi.advanceTimersByTime(3_000))
    expect(cells(table)[0]![4]).toBe('11 s ago')
  })

  it('puts only the rows in view in the page', () => {
    const many = Array.from({ length: 500 }, (_, i) =>
      testVessel(219_100_000 + i, { name: `SHIP ${String(i).padStart(3, '0')}` }),
    )
    const { table } = renderTable(many)
    const shown = cells(table).length
    expect(shown).toBeGreaterThan(0)
    expect(shown).toBeLessThan(40)
    expect(table.getAttribute('aria-rowcount')).toBe('501')
  })

  it('picks a Vessel by its name or its row', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { table, onPick } = renderTable()
    await user.click(within(table).getByRole('button', { name: 'HAMLET' }))
    expect(onPick).toHaveBeenCalledExactlyOnceWith(ferry.mmsi)
    await user.click(within(table).getByRole('cell', { name: 'Tanker' }))
    expect(onPick).toHaveBeenLastCalledWith(tanker.mmsi)
    expect(onPick).toHaveBeenCalledTimes(2)
  })

  it('keeps its sort and fold while a Card takes its place, and comes back as it was', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const memory = { current: freshTableMemory() }
    const first = renderTable(undefined, null, memory)
    await user.click(within(first.table).getByRole('button', { name: 'Speed' }))
    await user.click(screen.getByRole('button', { name: /^Vessels/ }))
    expect(screen.getByRole('button', { name: /^Vessels/ }).getAttribute('aria-expanded')).toBe(
      'false',
    )
    first.view.unmount()

    renderTable(undefined, null, memory)
    const trigger = screen.getByRole('button', { name: /^Vessels/ })
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    await user.click(trigger)
    const table = screen.getByRole('table')
    expect(cells(table).map(([name]) => name)).toEqual(['HAMLET', 'ALFA', 'MMSI 219000003'])
    expect(
      within(table).getByRole('button', { name: 'Speed' }).closest('th')?.getAttribute('aria-sort'),
    ).toBe('descending')
  })

  it('remembers how far it was scrolled in the same list', () => {
    const many = Array.from({ length: 500 }, (_, i) =>
      testVessel(219_100_000 + i, { name: `SHIP ${String(i).padStart(3, '0')}` }),
    )
    const memory = { current: { ...freshTableMemory(), scrollTop: 36 * 200, strait: null } }
    const { table } = renderTable(many, null, memory)
    const names = cells(table).map(([name]) => name)
    expect(names).toContain('SHIP 200')
    expect(names).not.toContain('SHIP 000')
  })

  it('says so when no Vessel is reporting', () => {
    renderTable([])
    expect(screen.getByText('No Vessels reporting here right now.')).toBeTruthy()
  })
})
