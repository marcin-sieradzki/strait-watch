import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Credits } from './Credits.tsx'

afterEach(cleanup)

describe('the credit line', () => {
  it('credits the AIS stream, OpenStreetMap (as its ODbL asks) and the elevation data', () => {
    const { container } = render(<Credits />)
    expect(container.textContent).toBe(
      'AIS: aisstream.io · Map © OpenStreetMap contributors · Elevation: AWS Terrain Tiles',
    )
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
    expect(screen.getByRole('link', { name: 'AWS Terrain Tiles' })).toHaveProperty(
      'href',
      'https://registry.opendata.aws/terrain-tiles/',
    )
  })
})
