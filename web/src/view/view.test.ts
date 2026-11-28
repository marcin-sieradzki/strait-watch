import { describe, expect, it } from 'vitest'
import {
  INITIAL_VIEW,
  leaveDistance,
  nextView,
  viewedStrait,
  type ViewEvent,
  type ViewState,
} from './view.ts'

/** Runs events from a state, the way the app dispatches them. */
function run(from: ViewState, ...events: ViewEvent[]): ViewState {
  return events.reduce(nextView, from)
}

const inOresund = run(INITIAL_VIEW, { type: 'pickStrait', strait: 'oresund' }, { type: 'arrive' })

describe('the view', () => {
  it('opens on the Overview', () => {
    expect(INITIAL_VIEW).toEqual({ kind: 'overview' })
    expect(viewedStrait(INITIAL_VIEW)).toBeNull()
  })

  it('flies to a picked Strait, then is in its Close-up on arrival', () => {
    const flying = run(INITIAL_VIEW, { type: 'pickStrait', strait: 'oresund' })
    expect(flying).toEqual({ kind: 'flyingToStrait', strait: 'oresund' })
    expect(run(flying, { type: 'arrive' })).toEqual({ kind: 'closeUp', strait: 'oresund' })
    expect(viewedStrait(flying)).toBe('oresund')
  })

  it('flies back to the Overview from a Close-up on Back, then is in the Overview', () => {
    const back = run(inOresund, { type: 'back' })
    expect(back).toEqual({ kind: 'flyingBack', from: 'oresund' })
    expect(viewedStrait(back)).toBe('oresund')
    expect(run(back, { type: 'arrive' })).toEqual({ kind: 'overview' })
  })

  it('flies back to the Overview from a Close-up on Esc', () => {
    expect(run(inOresund, { type: 'escape' })).toEqual({ kind: 'flyingBack', from: 'oresund' })
  })

  it('flies back when the camera zooms out of a Close-up past the threshold, not before', () => {
    const threshold = leaveDistance('oresund')
    expect(run(inOresund, { type: 'zoom', distance: threshold * 0.9 })).toBe(inOresund)
    expect(run(inOresund, { type: 'zoom', distance: threshold * 1.01 })).toEqual({
      kind: 'flyingBack',
      from: 'oresund',
    })
  })

  it('leaves a Close-up only once the camera is well outside the Strait’s close shot', () => {
    // Øresund's close shot stands 6 km off; its Close-up is 20 km across.
    expect(leaveDistance('oresund')).toBeGreaterThan(20_000)
    expect(leaveDistance('oresund')).toBeLessThan(60_000)
  })

  it('flies straight on to another Strait picked in a Close-up, and ignores the same one', () => {
    expect(run(inOresund, { type: 'pickStrait', strait: 'skagen' })).toEqual({
      kind: 'flyingToStrait',
      strait: 'skagen',
    })
    expect(run(inOresund, { type: 'pickStrait', strait: 'oresund' })).toBe(inOresund)
  })

  it('ignores Back, Esc and zooming in the Overview', () => {
    for (const event of [
      { type: 'back' },
      { type: 'escape' },
      { type: 'zoom', distance: 1e9 },
      { type: 'arrive' },
    ] as const) {
      expect(run(INITIAL_VIEW, event)).toBe(INITIAL_VIEW)
    }
  })

  describe('during a flight', () => {
    const flyingIn = run(INITIAL_VIEW, { type: 'pickStrait', strait: 'oresund' })
    const flyingBack = run(inOresund, { type: 'back' })

    it('turns a flight in around on Back or Esc', () => {
      expect(run(flyingIn, { type: 'back' })).toEqual({ kind: 'flyingBack', from: 'oresund' })
      expect(run(flyingIn, { type: 'escape' })).toEqual({ kind: 'flyingBack', from: 'oresund' })
    })

    it('heads for a newly picked Strait instead', () => {
      expect(run(flyingIn, { type: 'pickStrait', strait: 'lillebaelt' })).toEqual({
        kind: 'flyingToStrait',
        strait: 'lillebaelt',
      })
      expect(run(flyingBack, { type: 'pickStrait', strait: 'oresund' })).toEqual({
        kind: 'flyingToStrait',
        strait: 'oresund',
      })
    })

    it('ignores zooming, picking the Strait it is already flying to, and Back on the way back', () => {
      expect(run(flyingIn, { type: 'zoom', distance: 1e9 })).toBe(flyingIn)
      expect(run(flyingIn, { type: 'pickStrait', strait: 'oresund' })).toBe(flyingIn)
      expect(run(flyingBack, { type: 'back' })).toBe(flyingBack)
      expect(run(flyingBack, { type: 'escape' })).toBe(flyingBack)
      expect(run(flyingBack, { type: 'zoom', distance: 1e9 })).toBe(flyingBack)
    })
  })
})
