/**
 * The Strait buttons in the top bar: Overview, then every Strait in the registry. Pure: which
 * button shows pressed for a view, and which view event pressing one sends.
 */
import { STRAITS, type StraitId } from '@strait-watch/ais'
import type { ViewEvent, ViewState } from '../view/view.ts'

/** A Strait button's value: `'overview'`, or the Strait it flies into. */
export type StraitButton = 'overview' | StraitId

/** Every button, in the order the bar shows them. */
export const STRAIT_BUTTONS: readonly { value: StraitButton; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  ...STRAITS.map(({ id, name }) => ({ value: id, label: name })),
]

/**
 * The button that shows pressed: the Strait being flown into or shown, and Overview in the
 * Overview and from the moment the flight back to it starts.
 */
export function pressedStraitButton(view: ViewState): StraitButton {
  return view.kind === 'flyingToStrait' || view.kind === 'closeUp' ? view.strait : 'overview'
}

/** Whether a value the Strait controls report (a plain string) is one of the buttons. */
export function isStraitButton(value: string): value is StraitButton {
  return STRAIT_BUTTONS.some((button) => button.value === value)
}

/** The view event pressing a button sends: `back` for Overview, `pickStrait` for a Strait. */
export function straitButtonEvent(value: StraitButton): ViewEvent {
  return value === 'overview' ? { type: 'back' } : { type: 'pickStrait', strait: value }
}
