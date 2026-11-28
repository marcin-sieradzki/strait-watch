import { PerronProvider } from '@mylder/perron'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CloseUpPanel } from './CloseUpPanel.tsx'

afterEach(cleanup)

function renderPanel(status: 'loading' | 'ready' | 'failed') {
  const onBack = vi.fn<() => void>()
  render(
    <PerronProvider locale="en">
      <CloseUpPanel strait="oresund" status={status} onBack={onBack} />
    </PerronProvider>,
  )
  return { onBack }
}

describe('the Close-up panel', () => {
  it('names the Strait and offers a labelled Back button', () => {
    const { onBack } = renderPanel('ready')
    expect(screen.getByRole('heading', { name: 'Øresund' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the Overview' }))
    expect(onBack).toHaveBeenCalledOnce()
  })

  it('shows the Close-up loading', () => {
    renderPanel('loading')
    expect(screen.getByRole('progressbar', { name: 'Loading the Øresund close-up' })).toBeTruthy()
  })

  it('says when the Close-up did not load, and still lets the visitor go Back', () => {
    const { onBack } = renderPanel('failed')
    expect(screen.getByText('The Øresund close-up didn’t load')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to the Overview' }))
    expect(onBack).toHaveBeenCalledOnce()
  })
})
