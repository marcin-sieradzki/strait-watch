import { PerronProvider } from '@mylder/perron'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { createVesselStore } from '../feed/vessel-store.ts'
import { testVessel } from '../vessels/testing/vessel.ts'
import { VesselSearch } from './VesselSearch.tsx'

afterEach(cleanup)

function setup() {
  const store = createVesselStore()
  store.applySnapshot(
    {
      serverTime: 0,
      vessels: [
        testVessel(219000001, { name: 'PRINSESSE BENEDIKTE' }),
        testVessel(265000003, { name: 'HAMLET' }),
        testVessel(265000004, { name: 'HAMMERSHUS' }),
      ],
    },
    0,
  )
  const onPick = vi.fn<(mmsi: number) => void>()
  const onWindowEscape = vi.fn<() => void>()
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented) onWindowEscape()
  }
  window.addEventListener('keydown', onKeyDown)
  onTestFinished(() => window.removeEventListener('keydown', onKeyDown))
  render(
    <PerronProvider locale="en">
      <VesselSearch store={store} onPick={onPick} />
    </PerronProvider>,
  )
  return { store, onPick, onWindowEscape, user: userEvent.setup() }
}

const box = () => screen.getByRole('combobox', { name: 'Find a Vessel' })

describe('the Vessel search', () => {
  it('picks a Vessel found by name with the keyboard alone', async () => {
    const { user, onPick } = setup()
    await user.click(box())
    await user.keyboard('haml')
    expect(await screen.findByRole('option', { name: /HAMLET/ })).toBeTruthy()
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onPick).toHaveBeenCalledExactlyOnceWith(265000003)
  })

  it('says so when no Vessel matches', async () => {
    const { user } = setup()
    await user.click(box())
    await user.keyboard('titanic')
    expect(await screen.findByText('No Vessel by that name right now')).toBeTruthy()
    expect(screen.queryByRole('option')).toBeNull()
  })

  it('finds a Vessel by the start of its MMSI', async () => {
    const { user, onPick } = setup()
    await user.click(box())
    await user.keyboard('2650')
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'HAMLETMMSI 265000003',
      'HAMMERSHUSMMSI 265000004',
    ])
    await user.click(options[1]!)
    expect(onPick).toHaveBeenCalledExactlyOnceWith(265000004)
  })

  it("closes the list on Esc without the view also taking that Esc; the next Esc is the view's", async () => {
    const { user, onWindowEscape } = setup()
    await user.click(box())
    await user.keyboard('ham')
    await screen.findAllByRole('option')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('option')).toBeNull()
    expect(onWindowEscape).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(onWindowEscape).toHaveBeenCalledOnce()
  })

  it('hands the next Esc to the view right after a pick, so it closes the Card', async () => {
    const { user, onPick, onWindowEscape } = setup()
    await user.click(box())
    await user.keyboard('haml')
    await screen.findByRole('option', { name: /HAMLET/ })
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onPick).toHaveBeenCalledOnce()
    await user.keyboard('{Escape}')
    expect(onWindowEscape).toHaveBeenCalledOnce()
    await user.keyboard('{Escape}')
    expect(onWindowEscape).toHaveBeenCalledTimes(2)
  })
})
