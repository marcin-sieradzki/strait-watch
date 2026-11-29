'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { THEME_STORAGE_KEY, isTheme, resolveTheme, type Theme } from './theme.ts'

const LIGHT_QUERY = '(prefers-color-scheme: light)'

function stored(): string | null {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY)
  } catch {
    return null
  }
}

function current(): Theme {
  const shown = document.documentElement.dataset.theme
  return isTheme(shown) ? shown : resolveTheme(stored(), matchMedia(LIGHT_QUERY).matches)
}

function show(theme: Theme) {
  document.documentElement.dataset.theme = theme
}

/** Watches <html>'s theme, and follows the system's while the visitor hasn't chosen one. */
function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] })
  const system = matchMedia(LIGHT_QUERY)
  const follow = () => {
    if (!isTheme(stored())) show(resolveTheme(null, system.matches))
  }
  system.addEventListener('change', follow)
  return () => {
    observer.disconnect()
    system.removeEventListener('change', follow)
  }
}

/**
 * The page's theme, as `data-theme` on <html> shows it (THEME_SCRIPT sets it before the first
 * paint), and a setter that shows and keeps the visitor's choice. The server renders dark.
 */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, current, () => 'dark' as const)
  const choose = useCallback((next: Theme) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // Private windows can refuse storage; the choice then lasts until the page reloads.
    }
    show(next)
  }, [])
  return [theme, choose]
}
