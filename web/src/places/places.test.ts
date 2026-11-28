import { describe, expect, it } from 'vitest'
import { placesShown } from './places.ts'

const names = (places: readonly { name: string }[]) => places.map((place) => place.name)

describe('the place names shown', () => {
  it('in the Overview are the big towns around the Watch Area', () => {
    expect(names(placesShown({ kind: 'overview' }))).toEqual([
      'Copenhagen',
      'Malmö',
      'Gothenburg',
      'Aarhus',
      'Frederikshavn',
      'Esbjerg',
      'Kiel',
      'Rostock',
      'Rønne',
    ])
  })

  it('in a Close-up are only the towns inside its extent', () => {
    expect(names(placesShown({ kind: 'closeUp', strait: 'oresund' }))).toEqual([
      'Helsingør',
      'Helsingborg',
    ])
    expect(names(placesShown({ kind: 'closeUp', strait: 'storebaelt' }))).toEqual([
      'Korsør',
      'Sprogø',
    ])
    expect(
      names(placesShown({ kind: 'closeUp', strait: 'lillebaelt', picked: 219_000_123 })),
    ).toEqual(['Middelfart', 'Fredericia', 'Strib'])
    expect(names(placesShown({ kind: 'closeUp', strait: 'skagen' }))).toEqual(['Skagen'])
  })

  it('while the camera flies are none, so names never pile up mid-flight', () => {
    expect(placesShown({ kind: 'flyingToStrait', strait: 'oresund' })).toEqual([])
    expect(placesShown({ kind: 'flyingBack', from: 'oresund' })).toEqual([])
  })
})

describe('a place name', () => {
  it('stands on its town, in UTM 32N metres', () => {
    // Copenhagen's city hall square is at about 724.3 km E, 6175.8 km N in EPSG:25832.
    const copenhagen = placesShown({ kind: 'overview' }).find((p) => p.name === 'Copenhagen')
    expect(copenhagen?.at.x).toBeCloseTo(724_350, -3)
    expect(copenhagen?.at.y).toBeCloseTo(6_175_800, -3)
  })
})
