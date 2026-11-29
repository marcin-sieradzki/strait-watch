import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createVesselStore } from '../feed/vessel-store.ts'
import { testVessel } from '../vessels/testing/vessel.ts'
import { VesselCard } from './VesselCard.tsx'

const T0 = Date.UTC(2026, 10, 28, 12, 0, 0)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(T0)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const ferry = testVessel(219_000_001, {
  name: 'HAMLET',
  vesselClass: 'passenger',
  shipType: 60,
  length: 111,
  beam: 28,
  callSign: 'OXJU2',
  imo: 9_150_030,
  navStatus: 0,
  sog: 11.4,
  cog: 312.6,
  lastReportAt: T0 - 12_000,
  destination: 'HELSINGBORG',
  eta: { month: 11, day: 28, hour: 12, minute: 20 },
  draught: 5.3,
})

function renderCard(vessel = ferry, anchor?: 'right' | 'bottom') {
  const store = createVesselStore()
  // The browser's clock matches the server's.
  store.applySnapshot({ serverTime: T0, vessels: [vessel] }, T0)
  const onClose = vi.fn<() => void>()
  const onEscape = vi.fn<() => void>()
  render(
    <VesselCard
      store={store}
      mmsi={vessel.mmsi}
      anchor={anchor}
      onClose={onClose}
      onEscape={onEscape}
    />,
  )
  return {
    store,
    onClose,
    onEscape,
    card: screen.getByRole('dialog', { name: /HAMLET|Vessel 219000002/ }),
  }
}

/** The value FactList shows beside a fact's name. */
function fact(card: HTMLElement, label: string): string {
  const name = within(card).getByText(label, { selector: 'dt' })
  return name.nextElementSibling?.textContent ?? ''
}

describe('the Vessel Card', () => {
  it('is a dialog named for the Vessel, with its Transponder Facts', () => {
    const { card } = renderCard()
    expect(fact(card, 'Name')).toBe('HAMLET')
    expect(fact(card, 'Vessel Class')).toBe('Passenger')
    expect(fact(card, 'AIS ship type')).toBe('60')
    expect(fact(card, 'Length')).toBe('111 m')
    expect(fact(card, 'Beam')).toBe('28 m')
    expect(fact(card, 'Call sign')).toBe('OXJU2')
    expect(fact(card, 'IMO')).toBe('9150030')
    expect(fact(card, 'MMSI')).toBe('219000001')
  })

  it('shows what the Vessel is doing, and how long ago it last reported, counting up', () => {
    const { card } = renderCard()
    expect(fact(card, 'Nav Status')).toBe('Under way using engine')
    expect(fact(card, 'Speed')).toBe('11.4 kn')
    expect(fact(card, 'Course')).toBe('313°')
    expect(fact(card, 'Last report')).toBe('12 s ago')
    act(() => vi.advanceTimersByTime(60_000))
    expect(fact(card, 'Last report')).toBe('1 min ago')
  })

  it('labels the Crew-entered Voyage as entered by the crew', () => {
    const { card } = renderCard()
    const voyage = within(card).getByRole('region', { name: /Voyage/ })
    expect(within(voyage).getByText('Entered by crew')).toBeTruthy()
    expect(fact(voyage, 'Destination')).toBe('HELSINGBORG')
    expect(fact(voyage, 'ETA')).toBe('28 Nov, 12:20 UTC')
    expect(fact(voyage, 'Draught')).toBe('5.3 m')
  })

  it('shows every field the transponder hasn’t sent as unknown', () => {
    const { card } = renderCard(testVessel(219_000_002, { lastReportAt: T0 }))
    for (const label of [
      'Name',
      'AIS ship type',
      'Length',
      'Beam',
      'Call sign',
      'IMO',
      'Nav Status',
      'Speed',
      'Course',
      'Destination',
      'ETA',
      'Draught',
    ])
      expect([label, fact(card, label)]).toEqual([label, 'Unknown'])
    expect(fact(card, 'MMSI')).toBe('219000002')
    expect(fact(card, 'Vessel Class')).toBe('Other')
  })

  it('shows no load estimate, since the design draught isn’t known', () => {
    const { card } = renderCard()
    expect(within(card).queryByText(/estimate/i)).toBeNull()
  })

  it('follows the Vessel’s new reports', () => {
    const { store, card } = renderCard()
    act(() =>
      store.applyBatch(
        { serverTime: T0, changed: [{ ...ferry, sog: 3, lastReportAt: T0 }], removed: [] },
        T0,
      ),
    )
    expect(fact(card, 'Speed')).toBe('3.0 kn')
    expect(fact(card, 'Last report')).toBe('Just now')
  })

  it('is labelled by the heading with the Vessel’s name', () => {
    const { card } = renderCard()
    const label = document.getElementById(card.getAttribute('aria-labelledby') ?? '')
    expect(label?.textContent).toBe('HAMLET')
    expect(card.contains(label)).toBe(true)
  })

  it('has its close button in the Tab order', () => {
    const { card } = renderCard()
    const close = within(card).getByRole('button', { name: 'Close' })
    expect(close.tabIndex).toBe(0)
    expect(close.hasAttribute('disabled')).toBe(false)
  })

  it('slides in beside the scene, or up from the bottom as a sheet on a phone', () => {
    expect(renderCard().card.getAttribute('data-anchor')).toBe('right')
    cleanup()
    expect(renderCard(ferry, 'bottom').card.getAttribute('data-anchor')).toBe('bottom')
  })

  it('closes on its close button', () => {
    const { card, onClose } = renderCard()
    fireEvent.click(within(card).getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('hands Esc with focus in it to the view, once, as handled, so the view closes the Card before the Close-up', async () => {
    const { card, onClose, onEscape } = renderCard()
    vi.useRealTimers()
    const user = userEvent.setup()
    within(card).getByRole('button', { name: 'Close' }).focus()
    const seenByWindow: boolean[] = []
    const onKeyDown = (event: KeyboardEvent) => seenByWindow.push(event.defaultPrevented)
    window.addEventListener('keydown', onKeyDown)
    await user.keyboard('{Escape}')
    window.removeEventListener('keydown', onKeyDown)
    expect(onEscape).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()
    // Whether or not the key reaches the window, the view's own Esc listener must skip it.
    expect(seenByWindow.every((prevented) => prevented)).toBe(true)
  })

  it('hands on Esc pressed with focus outside it, on the scene, once, as handled', () => {
    const { onClose, onEscape } = renderCard()
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    act(() => {
      document.body.dispatchEvent(escape)
    })
    expect(onEscape).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()
    expect(escape.defaultPrevented).toBe(true)
  })

  it('leaves an Esc something else already handled alone', () => {
    const { onEscape } = renderCard()
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    escape.preventDefault()
    act(() => {
      document.body.dispatchEvent(escape)
    })
    expect(onEscape).not.toHaveBeenCalled()
  })
})
