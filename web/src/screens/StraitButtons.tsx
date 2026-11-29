'use client'

import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import type { ViewEvent, ViewState } from '../view/view.ts'
import styles from './StraitButtons.module.css'
import {
  isStraitButton,
  pressedStraitButton,
  STRAIT_BUTTONS,
  straitButtonEvent,
} from './strait-buttons.ts'

/**
 * The top bar's Strait buttons: Overview and every Strait in a segmented control, the current one
 * checked. Choosing Overview sends `back` and a Strait `pickStrait`. On a phone they are a Select,
 * which fits a narrow bar.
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
  // The components report a plain string: only a Strait button's value sends anything.
  const send = (value: string | null) => {
    if (value !== null && value !== pressed && isStraitButton(value))
      onViewEvent(straitButtonEvent(value))
  }

  if (phone)
    return (
      <Select
        items={[...STRAIT_BUTTONS]}
        value={pressed}
        onValueChange={(value) => send(value as string | null)}
      >
        <div className={`${styles.select} ${className ?? ''}`}>
          <SelectLabel className={styles.label}>Strait</SelectLabel>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
        </div>
        <SelectContent>
          {STRAIT_BUTTONS.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )

  return (
    <SegmentedControl
      className={`${styles.segments} ${className ?? ''}`}
      aria-label="Straits"
      value={pressed}
      onValueChange={send}
    >
      <SegmentedControlIndicator />
      {STRAIT_BUTTONS.map(({ value, label }) => (
        <SegmentedControlItem key={value} value={value}>
          {label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
