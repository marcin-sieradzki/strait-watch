import { describe, expect, it } from 'vitest'
import { wakeLength } from './wake.ts'

describe('Wake', () => {
  it('is hidden below about half a knot, and when speed is unknown', () => {
    expect([wakeLength(null), wakeLength(0), wakeLength(0.4)]).toEqual([0, 0, 0])
    expect(wakeLength(0.6)).toBeGreaterThan(0)
  })

  it('grows with speed', () => {
    expect(wakeLength(20)).toBeCloseTo(2 * wakeLength(10))
    // A 20-knot ferry trails about its own length.
    expect(wakeLength(20)).toBeGreaterThan(0.8)
    expect(wakeLength(20)).toBeLessThan(1.5)
  })
})
