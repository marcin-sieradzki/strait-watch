import { PerronProvider } from '@mylder/perron'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { FeedNotice as Notice } from '../feed/feed-client.ts'
import { FeedNotice } from './FeedNotice.tsx'

afterEach(cleanup)

function renderNotice(notice: Notice | null) {
  return render(
    <PerronProvider locale="en">
      <FeedNotice notice={notice} />
    </PerronProvider>,
  )
}

describe('the Feed Notice', () => {
  it('keeps an empty live region while the Vessels are current', () => {
    renderNotice(null)
    const region = screen.getByRole('status')
    expect(region.getAttribute('aria-live')).toBe('polite')
    expect(region.textContent).toBe('')
  })

  it('says the live feed is delayed, inside the live region', () => {
    const { rerender } = renderNotice(null)
    rerender(
      <PerronProvider locale="en">
        <FeedNotice notice="delayed" />
      </PerronProvider>,
    )
    expect(screen.getByRole('status').textContent).toContain('Live feed delayed')
  })

  it('says the feed is busy and to try again shortly', () => {
    renderNotice('busy')
    expect(screen.getByRole('status').textContent).toMatch(/busy.*try again shortly/i)
  })
})
