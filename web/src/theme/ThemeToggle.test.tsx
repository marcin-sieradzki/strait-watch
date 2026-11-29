import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { THEME_STORAGE_KEY } from './theme.ts'
import { ThemeToggle } from './ThemeToggle.tsx'

beforeEach(() => {
  localStorage.clear()
  document.documentElement.dataset.theme = 'dark'
})
afterEach(cleanup)

describe('the dark mode switch', () => {
  it('shows pressed in the dark theme, and switches the page to light and back, keeping the choice', async () => {
    const user = userEvent.setup()
    render(<ThemeToggle />)
    const toggle = screen.getByRole('button', { name: 'Dark mode' })
    expect(toggle.getAttribute('aria-pressed')).toBe('true')

    await user.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
    expect(toggle.getAttribute('aria-pressed')).toBe('false')

    await user.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
  })

  it('follows a theme set on the page from elsewhere', async () => {
    render(<ThemeToggle />)
    document.documentElement.dataset.theme = 'light'
    expect(await screen.findByRole('button', { name: 'Dark mode', pressed: false })).toBeTruthy()
  })
})
