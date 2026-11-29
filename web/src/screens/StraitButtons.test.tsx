import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ViewEvent, ViewState } from '../view/view.ts'
import { StraitButtons } from './StraitButtons.tsx'

afterEach(cleanup)

function renderButtons(view: ViewState, phone = false) {
  const onViewEvent = vi.fn<(event: ViewEvent) => void>()
  render(<StraitButtons view={view} phone={phone} onViewEvent={onViewEvent} />)
  return onViewEvent
}

describe('the Strait buttons', () => {
  it('shows Overview and every Strait in a named radio group, the current one checked', () => {
    renderButtons({ kind: 'closeUp', strait: 'storebaelt' })
    const group = screen.getByRole('radiogroup', { name: 'Straits' })
    const buttons = within(group).getAllByRole('radio')
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Overview',
      'Øresund',
      'Storebælt',
      'Lillebælt',
      'Skagen',
    ])
    expect(
      buttons.filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent),
    ).toEqual(['Storebælt'])
  })

  it('flies into a Strait when its button is pressed', async () => {
    const user = userEvent.setup()
    const onViewEvent = renderButtons({ kind: 'overview' })
    await user.click(screen.getByRole('radio', { name: 'Lillebælt' }))
    expect(onViewEvent).toHaveBeenCalledExactlyOnceWith({
      type: 'pickStrait',
      strait: 'lillebaelt',
    })
  })

  it('goes back to the Overview when Overview is pressed', async () => {
    const user = userEvent.setup()
    const onViewEvent = renderButtons({ kind: 'closeUp', strait: 'oresund' })
    await user.click(screen.getByRole('radio', { name: 'Overview' }))
    expect(onViewEvent).toHaveBeenCalledExactlyOnceWith({ type: 'back' })
  })

  it('on a phone, is a Select that lists the same choices and flies into the one chosen', async () => {
    const onViewEvent = renderButtons({ kind: 'overview' }, true)
    expect(screen.queryByRole('radiogroup', { name: 'Straits' })).toBeNull()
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
