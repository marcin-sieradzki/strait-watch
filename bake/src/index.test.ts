import { describe, expect, it } from 'vitest'
import { closeUpsToBake } from './index.ts'

describe('the bake', () => {
  it('bakes a Close-up for every Strait in the registry', () => {
    expect(closeUpsToBake()).toEqual(['oresund', 'storebaelt', 'lillebaelt', 'skagen'])
  })
})
