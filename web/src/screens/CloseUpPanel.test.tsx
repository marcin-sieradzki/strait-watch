import { PerronProvider } from '@mylder/perron'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CloseUpPanel } from './CloseUpPanel.tsx'

afterEach(cleanup)

function renderPanel(failed = false) {
  const onBack = vi.fn<() => void>()
  render(
    <PerronProvider locale="en">
      <CloseUpPanel strait="oresund" failed={failed} onBack={onBack} />
    </PerronProvider>,
  )
  return { onBack }
}

describe('the Close-up panel', () => {
  it('names the Strait and offers a labelled Back button', () => {
    const { onBack } = renderPanel()
    expect(screen.getByRole('heading', { name: 'Øresund' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the Overview' }))
    expect(onBack).toHaveBeenCalledOnce()
  })

  it('says when the Close-up did not load, and still lets the visitor go Back', () => {
    const { onBack } = renderPanel(true)
    expect(screen.getByText('The Øresund close-up didn’t load')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the Overview' }))
    expect(onBack).toHaveBeenCalledOnce()
  })

  it('is labelled for screen readers, and its Back button is reached with Tab and used with Enter', async () => {
    const user = userEvent.setup()
    const { onBack } = renderPanel()
    expect(screen.getByRole('region', { name: 'Close-up' })).toBeTruthy()
    await user.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Back to the Overview' }),
    )
    await user.keyboard('{Enter}')
    expect(onBack).toHaveBeenCalledOnce()
  })
})
