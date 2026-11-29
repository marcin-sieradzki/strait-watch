/**
 * The view state machine: which of the four views the app is in, and how events move it between
 * them. Pure: no camera, no React, no timers. The camera rig reports `arrive` when a flight lands
 * and `zoom` when the visitor pulls out of a Close-up; the UI reports picks, Back and Esc.
 *
 * Any view can also hold a picked Vessel (`picked`, absent when none): its Vessel Card is open and
 * the camera follows it. `pickVessel` flies into the Strait the Vessel is in, or to the Overview
 * when it is in none, and Esc closes the Card before it leaves a Close-up.
 */
import type { Mmsi, StraitId } from '@strait-watch/ais'

export type ViewState =
  | { kind: 'overview'; picked?: Mmsi }
  | { kind: 'flyingToStrait'; strait: StraitId; picked?: Mmsi }
  | { kind: 'closeUp'; strait: StraitId; picked?: Mmsi }
  | { kind: 'flyingBack'; from: StraitId; picked?: Mmsi }

export type ViewEvent =
  /** The visitor asks for a Strait's Close-up. */
  | { type: 'pickStrait'; strait: StraitId }
  /**
   * The visitor picks a Vessel, in `strait` (`straitAt` in the shared geo) or in none. Built by
   * picking/pick-vessel.ts from the Vessel Store, for a click and a search result alike.
   */
  | { type: 'pickVessel'; mmsi: Mmsi; strait: StraitId | null }
  /** The Vessel Card's close button. */
  | { type: 'closeCard' }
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

/** The state with `picked` set to the Vessel, or left out for none. */
function withPicked(state: ViewState, picked: Mmsi | null): ViewState {
  if ((state.picked ?? null) === picked) return state
  const { picked: _dropped, ...rest } = state
  return picked === null ? rest : { ...rest, picked }
}

/**
 * The view an event leads to. An event that changes nothing returns the same state object, so a
 * React reducer skips the render. During a flight the visitor can't orbit: Back or Esc turns a
 * flight in around, a new pick re-aims any flight, and zooming is ignored.
 */
export function nextView(state: ViewState, event: ViewEvent): ViewState {
  switch (event.type) {
    case 'pickStrait':
      return enteredStrait(state) === event.strait
        ? state
        : { kind: 'flyingToStrait', strait: event.strait }
    case 'pickVessel': {
      const current = enteredStrait(state)
      if (current === event.strait || (event.strait === null && current === null))
        return withPicked(state, event.mmsi)
      return event.strait === null
        ? { kind: 'flyingBack', from: current!, picked: event.mmsi }
        : { kind: 'flyingToStrait', strait: event.strait, picked: event.mmsi }
    }
    case 'closeCard':
      return withPicked(state, null)
    case 'arrive': {
      const picked = state.picked ?? null
      if (state.kind === 'flyingToStrait')
        return withPicked({ kind: 'closeUp', strait: state.strait }, picked)
      if (state.kind === 'flyingBack') return withPicked(INITIAL_VIEW, picked)
      return state
    }
    case 'escape':
      if (state.picked !== undefined) return withPicked(state, null)
      return leave(state)
    case 'back':
      return leave(state)
    case 'zoom':
      return state.kind === 'closeUp' && event.outBy > LEAVE_ZOOM
        ? { kind: 'flyingBack', from: state.strait }
        : state
  }
}

/** The Strait being flown to or shown, or null in the Overview and on the way back to it. */
function enteredStrait(state: ViewState): StraitId | null {
  return state.kind === 'flyingToStrait' || state.kind === 'closeUp' ? state.strait : null
}

/** Back, or Esc with no Card open: turn around for the Overview, dropping any pick. */
function leave(state: ViewState): ViewState {
  const strait = enteredStrait(state)
  return strait === null ? state : { kind: 'flyingBack', from: strait }
}

/** The picked Vessel, whose Card is open and whom the camera follows; null when none is. */
export function pickedVessel(state: ViewState): Mmsi | null {
  return state.picked ?? null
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
