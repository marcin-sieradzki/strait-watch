import { describe, expect, it } from 'vitest'
import { pressedStraitButton, straitButtonEvent } from './strait-buttons.ts'

describe('the pressed Strait button', () => {
  it('is Overview in the Overview, with or without a picked Vessel', () => {
    expect(pressedStraitButton({ kind: 'overview' })).toBe('overview')
    expect(pressedStraitButton({ kind: 'overview', picked: 219_000_123 })).toBe('overview')
  })

  it('is the Strait being flown into, as soon as the flight starts', () => {
    expect(pressedStraitButton({ kind: 'flyingToStrait', strait: 'storebaelt' })).toBe('storebaelt')
  })

  it('is the Strait whose Close-up is shown', () => {
    expect(pressedStraitButton({ kind: 'closeUp', strait: 'skagen', picked: 219_000_123 })).toBe(
      'skagen',
    )
  })

  it('is Overview as soon as the flight back starts', () => {
    expect(pressedStraitButton({ kind: 'flyingBack', from: 'lillebaelt' })).toBe('overview')
  })
})

describe('pressing a Strait button', () => {
  it('sends back for Overview', () => {
    expect(straitButtonEvent('overview')).toEqual({ type: 'back' })
  })

  it('sends pickStrait for a Strait', () => {
    expect(straitButtonEvent('oresund')).toEqual({ type: 'pickStrait', strait: 'oresund' })
  })

  it('sends nothing for a value that names no button', () => {
    expect(straitButtonEvent('atlantis')).toBeNull()
  })
})
