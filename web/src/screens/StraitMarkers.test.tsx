import { PerronProvider } from '@mylder/perron'
import type { StraitId } from '@strait-watch/ais'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StraitMarkers } from './StraitMarkers.tsx'

afterEach(cleanup)

function renderMarkers() {
  const onPick = vi.fn<(strait: StraitId) => void>()
  const markersRef = { current: new Map<StraitId, HTMLElement>() }
  render(
    <PerronProvider locale="en">
      <StraitMarkers markersRef={markersRef} onPick={onPick} />
    </PerronProvider>,
  )
  return { onPick, markersRef }
}

/** What the scene does each frame for a Strait on screen. */
function place(markersRef: { current: Map<StraitId, HTMLElement> }) {
  for (const marker of markersRef.current.values()) marker.style.visibility = 'visible'
}

describe('the Strait markers', () => {
  it('stay out of reach until the scene has placed them over their Straits', () => {
    renderMarkers()
    expect(screen.queryAllByRole('button')).toEqual([])
  })

  it('are labelled for screen readers with what they do', () => {
    const { markersRef } = renderMarkers()
    place(markersRef)
    expect(
      screen.getAllByRole('button').map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Fly into Øresund', 'Fly into Storebælt', 'Fly into Lillebælt', 'Fly into Skagen'])
  })

  it('are reached in turn with Tab and fly into their Strait with Enter', async () => {
    const user = userEvent.setup()
    const { onPick, markersRef } = renderMarkers()
    place(markersRef)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fly into Øresund' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Fly into Storebælt' }))
    await user.keyboard('{Enter}')
    expect(onPick).toHaveBeenCalledExactlyOnceWith('storebaelt')
  })

  it('are design B’s dark markers: an outline Perron Button, light words on a dark plate', () => {
    const { markersRef } = renderMarkers()
    place(markersRef)
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('data-variant')).toBe('outline')
      expect(markersRef.current.has('oresund')).toBe(true)
      // The plate the scene places holds the button.
      expect([...markersRef.current.values()].some((plate) => plate.contains(button))).toBe(true)
    }
  })
})
