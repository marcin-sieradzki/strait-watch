/**
 * The view state machine: which of the four views the app is in, and how events move it between
 * them. Pure: no camera, no React, no timers. The camera rig reports `arrive` when a flight lands
 * and `zoom` when the visitor pulls out of a Close-up; the UI reports picks, Back and Esc. Spec 03
 * drives it too, with `pickStrait` when a Vessel in a Strait is picked.
 */
import type { StraitId } from '@strait-watch/ais'

export type ViewState =
  | { kind: 'overview' }
  | { kind: 'flyingToStrait'; strait: StraitId }
  | { kind: 'closeUp'; strait: StraitId }
  | { kind: 'flyingBack'; from: StraitId }

export type ViewEvent =
  /** The visitor (or a picked Vessel) asks for a Strait's Close-up. */
  | { type: 'pickStrait'; strait: StraitId }
  /** The camera's flight has landed. */
  | { type: 'arrive' }
  /** The Back button. */
  | { type: 'back' }
  /** The Esc key. */
  | { type: 'escape' }
  /** The camera now stands `outBy` times as far from what it looks at as the Close-up framed it. */
  | { type: 'zoom'; outBy: number }

export const INITIAL_VIEW: ViewState = { kind: 'overview' }

/**
 * How many times further out than its framing the Close-up's camera may pull before zooming out
 * flies back to the Overview.
 */
export const LEAVE_ZOOM = 1.5

/**
 * The view an event leads to. An event that changes nothing returns the same state object, so a
 * React reducer skips the render. During a flight the visitor can't orbit: Back or Esc turns a
 * flight in around, a new pick re-aims any flight, and zooming is ignored.
 */
export function nextView(state: ViewState, event: ViewEvent): ViewState {
  switch (event.type) {
    case 'pickStrait': {
      const current =
        state.kind === 'flyingToStrait' || state.kind === 'closeUp' ? state.strait : null
      return current === event.strait ? state : { kind: 'flyingToStrait', strait: event.strait }
    }
    case 'arrive':
      if (state.kind === 'flyingToStrait') return { kind: 'closeUp', strait: state.strait }
      if (state.kind === 'flyingBack') return INITIAL_VIEW
      return state
    case 'back':
    case 'escape':
      return state.kind === 'flyingToStrait' || state.kind === 'closeUp'
        ? { kind: 'flyingBack', from: state.strait }
        : state
    case 'zoom':
      return state.kind === 'closeUp' && event.outBy > LEAVE_ZOOM
        ? { kind: 'flyingBack', from: state.strait }
        : state
  }
}

/** The Strait whose Close-up is shown, being entered or being left; null in the Overview. */
export function viewedStrait(state: ViewState): StraitId | null {
  switch (state.kind) {
    case 'overview':
      return null
    case 'flyingBack':
      return state.from
    default:
      return state.strait
  }
}
