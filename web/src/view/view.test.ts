import { describe, expect, it } from 'vitest'
import {
  INITIAL_VIEW,
  LEAVE_ZOOM,
  nextView,
  pickedVessel,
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
    expect(run(inOresund, { type: 'zoom', outBy: LEAVE_ZOOM * 0.9 })).toBe(inOresund)
    expect(run(inOresund, { type: 'zoom', outBy: LEAVE_ZOOM * 1.01 })).toEqual({
      kind: 'flyingBack',
      from: 'oresund',
    })
  })

  it('leaves a Close-up only once the camera is well out past its framing', () => {
    expect(LEAVE_ZOOM).toBeGreaterThan(1.2)
    expect(LEAVE_ZOOM).toBeLessThan(3)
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
      { type: 'zoom', outBy: 1e9 },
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
      expect(run(flyingIn, { type: 'zoom', outBy: 1e9 })).toBe(flyingIn)
      expect(run(flyingIn, { type: 'pickStrait', strait: 'oresund' })).toBe(flyingIn)
      expect(run(flyingBack, { type: 'back' })).toBe(flyingBack)
      expect(run(flyingBack, { type: 'escape' })).toBe(flyingBack)
      expect(run(flyingBack, { type: 'zoom', outBy: 1e9 })).toBe(flyingBack)
    })
  })

  describe('with a picked Vessel', () => {
    const ferry = 219_000_001
    const tanker = 219_000_002

    it('flies into the Strait a picked Vessel is in, with its Card open on the way and on arrival', () => {
      const flying = run(INITIAL_VIEW, { type: 'pickVessel', mmsi: ferry, strait: 'oresund' })
      expect(flying).toEqual({ kind: 'flyingToStrait', strait: 'oresund', picked: ferry })
      expect(pickedVessel(flying)).toBe(ferry)
      const arrived = run(flying, { type: 'arrive' })
      expect(arrived).toEqual({ kind: 'closeUp', strait: 'oresund', picked: ferry })
      expect(pickedVessel(arrived)).toBe(ferry)
    })

    it('stays in the Overview, with the Card open, for a Vessel outside every Strait', () => {
      expect(run(INITIAL_VIEW, { type: 'pickVessel', mmsi: tanker, strait: null })).toEqual({
        kind: 'overview',
        picked: tanker,
      })
    })

    it('picks another Vessel in the same Close-up without flying', () => {
      const picked = run(inOresund, { type: 'pickVessel', mmsi: ferry, strait: 'oresund' })
      expect(picked).toEqual({ kind: 'closeUp', strait: 'oresund', picked: ferry })
      expect(run(picked, { type: 'pickVessel', mmsi: tanker, strait: 'oresund' })).toEqual({
        kind: 'closeUp',
        strait: 'oresund',
        picked: tanker,
      })
      expect(run(picked, { type: 'pickVessel', mmsi: ferry, strait: 'oresund' })).toBe(picked)
    })

    it('flies on to another Strait, or back to the Overview, for a Vessel picked outside this one', () => {
      expect(run(inOresund, { type: 'pickVessel', mmsi: ferry, strait: 'skagen' })).toEqual({
        kind: 'flyingToStrait',
        strait: 'skagen',
        picked: ferry,
      })
      const out = run(inOresund, { type: 'pickVessel', mmsi: tanker, strait: null })
      expect(out).toEqual({ kind: 'flyingBack', from: 'oresund', picked: tanker })
      expect(run(out, { type: 'arrive' })).toEqual({ kind: 'overview', picked: tanker })
    })

    it('closes the Card first on Esc, then leaves the Close-up on the next Esc', () => {
      const picked = run(
        INITIAL_VIEW,
        { type: 'pickVessel', mmsi: ferry, strait: 'oresund' },
        { type: 'arrive' },
      )
      const first = run(picked, { type: 'escape' })
      expect(first).toEqual({ kind: 'closeUp', strait: 'oresund' })
      expect(pickedVessel(first)).toBeNull()
      expect(run(first, { type: 'escape' })).toEqual({ kind: 'flyingBack', from: 'oresund' })
    })

    it('closes the Card on Esc in the Overview, and then Esc does nothing more', () => {
      const picked = run(INITIAL_VIEW, { type: 'pickVessel', mmsi: tanker, strait: null })
      const closed = run(picked, { type: 'escape' })
      expect(closed).toEqual({ kind: 'overview' })
      expect(run(closed, { type: 'escape' })).toBe(closed)
    })

    it('closes the Card on its close button, staying in the view', () => {
      const picked = run(
        INITIAL_VIEW,
        { type: 'pickVessel', mmsi: ferry, strait: 'oresund' },
        { type: 'arrive' },
      )
      expect(run(picked, { type: 'closeCard' })).toEqual({ kind: 'closeUp', strait: 'oresund' })
      expect(run(inOresund, { type: 'closeCard' })).toBe(inOresund)
    })

    it('drops the pick on Back, on zooming out of the Close-up and on picking a Strait', () => {
      const picked = run(
        INITIAL_VIEW,
        { type: 'pickVessel', mmsi: ferry, strait: 'oresund' },
        { type: 'arrive' },
      )
      expect(run(picked, { type: 'back' })).toEqual({ kind: 'flyingBack', from: 'oresund' })
      expect(run(picked, { type: 'zoom', outBy: LEAVE_ZOOM * 2 })).toEqual({
        kind: 'flyingBack',
        from: 'oresund',
      })
      expect(run(picked, { type: 'pickStrait', strait: 'skagen' })).toEqual({
        kind: 'flyingToStrait',
        strait: 'skagen',
      })
    })

    it('has no picked Vessel at first', () => {
      expect(pickedVessel(INITIAL_VIEW)).toBeNull()
    })
  })
})
