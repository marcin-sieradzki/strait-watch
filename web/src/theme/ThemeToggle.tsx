'use client'

import { Toggle, ToggleIcon } from '@ui-sdk/react/toggle'
import { useTheme } from './useTheme.ts'
import styles from './ThemeToggle.module.css'

/** The top bar's dark mode switch: pressed in the dark theme, and it keeps the visitor's choice. */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useTheme()
  return (
    <Toggle
      className={`${styles.toggle} ${className ?? ''}`}
      aria-label="Dark mode"
      pressed={theme === 'dark'}
      onPressedChange={(pressed) => setTheme(pressed ? 'dark' : 'light')}
    >
      <ToggleIcon>
        {theme === 'dark' ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
        )}
      </ToggleIcon>
    </Toggle>
  )
}
