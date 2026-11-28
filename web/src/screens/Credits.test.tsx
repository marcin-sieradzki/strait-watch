import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Credits } from './Credits.tsx'

afterEach(cleanup)

describe('the credit line', () => {
  it('credits OpenStreetMap and the elevation data, as OSM’s ODbL asks', () => {
    const { container } = render(<Credits />)
    expect(container.textContent).toBe(
      'Map © OpenStreetMap contributors · Elevation: AWS Terrain Tiles',
    )
  })

  it('links each source to its terms', () => {
    render(<Credits />)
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
