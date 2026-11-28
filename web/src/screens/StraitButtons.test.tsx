import { PerronProvider } from '@mylder/perron'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ViewEvent, ViewState } from '../view/view.ts'
import { StraitButtons } from './StraitButtons.tsx'

afterEach(cleanup)

function renderButtons(view: ViewState, phone = false) {
  const onViewEvent = vi.fn<(event: ViewEvent) => void>()
  render(
    <PerronProvider locale="en">
      <StraitButtons view={view} phone={phone} onViewEvent={onViewEvent} />
    </PerronProvider>,
  )
  return onViewEvent
}

describe('the Strait buttons', () => {
  it('shows Overview and every Strait in a named group, the current one pressed', () => {
    renderButtons({ kind: 'closeUp', strait: 'storebaelt' })
    const group = screen.getByRole('group', { name: 'Straits' })
    const buttons = Array.from(group.querySelectorAll('button'))
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Overview',
      'Øresund',
      'Storebælt',
      'Lillebælt',
      'Skagen',
    ])
    expect(
      buttons.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent),
    ).toEqual(['Storebælt'])
  })

  it('flies into a Strait when its button is pressed', async () => {
    const user = userEvent.setup()
    const onViewEvent = renderButtons({ kind: 'overview' })
    await user.click(screen.getByRole('button', { name: 'Lillebælt' }))
    expect(onViewEvent).toHaveBeenCalledExactlyOnceWith({
      type: 'pickStrait',
      strait: 'lillebaelt',
    })
  })

  it('goes back to the Overview when Overview is pressed', async () => {
    const user = userEvent.setup()
    const onViewEvent = renderButtons({ kind: 'closeUp', strait: 'oresund' })
    await user.click(screen.getByRole('button', { name: 'Overview' }))
    expect(onViewEvent).toHaveBeenCalledExactlyOnceWith({ type: 'back' })
  })

  it('on a phone, is a Select that lists the same choices and flies into the one chosen', async () => {
    const onViewEvent = renderButtons({ kind: 'overview' }, true)
    expect(screen.queryByRole('group', { name: 'Straits' })).toBeNull()
    fireEvent.click(screen.getByRole('combobox', { name: 'Strait' }))
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Overview',
      'Øresund',
      'Storebælt',
      'Lillebælt',
      'Skagen',
    ])
    const skagen = screen.getByRole('option', { name: 'Skagen' })
    fireEvent.pointerDown(skagen, { pointerType: 'mouse' })
    fireEvent.pointerUp(skagen, { pointerType: 'mouse' })
    fireEvent.click(skagen)
    expect(onViewEvent).toHaveBeenCalledExactlyOnceWith({ type: 'pickStrait', strait: 'skagen' })
  })
})
