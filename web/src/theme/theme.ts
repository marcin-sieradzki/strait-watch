/** The page's two themes: Perron's light and dark token sets, and the scene's map palettes. */
export type Theme = 'light' | 'dark'

/** Where the visitor's own choice is kept; without one the page follows the system. */
export const THEME_STORAGE_KEY = 'strait-watch-theme'

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

/**
 * Runs in <head> before the page paints: sets `data-theme` on <html> to the stored choice, or the
 * system's, so the first frame is already in the right theme. Kept in step with `resolveTheme`.
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})}catch(e){}if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';document.documentElement.dataset.theme=t})()`

/** The theme to show: the visitor's choice, else the system's, dark when it states none. */
export function resolveTheme(stored: string | null, systemPrefersLight: boolean): Theme {
  if (isTheme(stored)) return stored
  return systemPrefersLight ? 'light' : 'dark'
}
