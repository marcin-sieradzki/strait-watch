import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Credits } from './Credits.tsx'

afterEach(cleanup)

describe('the credit line', () => {
  it('credits only the sources the app uses: the AIS stream and OpenStreetMap (as its ODbL asks)', () => {
    const { container } = render(<Credits />)
    expect(container.textContent).toBe('AIS: aisstream.io · Map © OpenStreetMap contributors')
  })

  it('links each source to its terms', () => {
    render(<Credits />)
    expect(screen.getByRole('link', { name: 'aisstream.io' })).toHaveProperty(
      'href',
      'https://aisstream.io/',
    )
    expect(screen.getByRole('link', { name: 'OpenStreetMap contributors' })).toHaveProperty(
      'href',
      'https://www.openstreetmap.org/copyright',
    )
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })
})
