import { describe, expect, it } from 'vitest'
import { stepCloseUpFade } from './fade.ts'

describe('the Close-up land’s fade', () => {
  it('fades in over 1.2 s once the camera has arrived', () => {
    expect(stepCloseUpFade(0, 0.03, { shown: true, reducedMotion: false })).toBeCloseTo(0.025)
  })

  it('fades in four times quicker with reduced motion', () => {
    expect(stepCloseUpFade(0, 0.03, { shown: true, reducedMotion: true })).toBeCloseTo(0.1)
  })

  it('fades out over 0.5 s as the camera leaves', () => {
    expect(stepCloseUpFade(1, 0.025, { shown: false, reducedMotion: false })).toBeCloseTo(0.95)
  })

  it('stays between nothing and fully drawn', () => {
    expect(stepCloseUpFade(0.99, 0.05, { shown: true, reducedMotion: false })).toBe(1)
    expect(stepCloseUpFade(0.01, 0.05, { shown: false, reducedMotion: false })).toBe(0)
  })

  it('takes no step longer than 50 ms, so a stalled frame doesn’t jump the fade', () => {
    expect(stepCloseUpFade(0, 2, { shown: true, reducedMotion: false })).toBeCloseTo(0.05 / 1.2)
  })
})
