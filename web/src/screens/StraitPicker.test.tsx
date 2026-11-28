import { PerronProvider } from '@mylder/perron'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StraitPicker } from './StraitPicker.tsx'

afterEach(cleanup)

describe('the Strait picker', () => {
  it('lists every Strait under a label, and picks the one chosen', async () => {
    const onPick = vi.fn<(strait: string) => void>()
    render(
      <PerronProvider locale="en">
        <StraitPicker strait={null} onPick={onPick} />
      </PerronProvider>,
    )
    fireEvent.click(screen.getByRole('combobox', { name: 'Fly into a Strait' }))
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Øresund',
      'Storebælt',
      'Lillebælt',
      'Skagen',
    ])
    const skagen = screen.getByRole('option', { name: 'Skagen' })
    fireEvent.pointerDown(skagen, { pointerType: 'mouse' })
    fireEvent.pointerUp(skagen, { pointerType: 'mouse' })
    fireEvent.click(skagen)
    expect(onPick).toHaveBeenCalledWith('skagen')
  })

  it('is reached with Tab and picks a Strait with the keyboard alone', async () => {
    const user = userEvent.setup()
    const onPick = vi.fn<(strait: string) => void>()
    render(
      <PerronProvider locale="en">
        <StraitPicker strait={null} onPick={onPick} />
      </PerronProvider>,
    )
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Fly into a Strait' }))
    await user.keyboard('{Enter}')
    await screen.findAllByRole('option')
    // The list opens on Øresund; two down is Lillebælt.
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onPick).toHaveBeenCalledExactlyOnceWith('lillebaelt')
  })
})
