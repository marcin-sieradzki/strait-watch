import { Segment, SegmentedControl, Select } from '@mylder/perron'
import type { ViewEvent, ViewState } from '../view/view.ts'
import {
  isStraitButton,
  pressedStraitButton,
  STRAIT_BUTTONS,
  straitButtonEvent,
} from './strait-buttons.ts'

/**
 * The top bar's Strait buttons: Overview and every Strait, the current one pressed (Perron's
 * SegmentedControl). Pressing Overview sends `back` and a Strait `pickStrait`. On a phone they are
 * Perron's Select, which fits a narrow bar.
 */
export function StraitButtons({
  className,
  view,
  phone,
  onViewEvent,
}: {
  className?: string
  view: ViewState
  phone: boolean
  onViewEvent: (event: ViewEvent) => void
}) {
  const pressed = pressedStraitButton(view)
  // Perron reports a plain string: only a Strait button's value sends anything.
  const send = (value: string | null) => {
    if (value !== null && isStraitButton(value)) onViewEvent(straitButtonEvent(value))
  }

  if (phone)
    return (
      <Select
        className={className}
        label="Strait"
        items={STRAIT_BUTTONS}
        value={pressed}
        onChange={(_event, value) => send(value)}
      />
    )

  return (
    <SegmentedControl
      className={className}
      aria-label="Straits"
      value={pressed}
      onChange={(_event, value) => send(value)}
    >
      {STRAIT_BUTTONS.map(({ value, label }) => (
        <Segment key={value} value={value}>
          {label}
        </Segment>
      ))}
    </SegmentedControl>
  )
}
