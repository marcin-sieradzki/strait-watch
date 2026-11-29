import { describe, expect, it } from 'vitest'
import { resolveTheme } from './theme.ts'

describe('the theme', () => {
  it('is the visitor’s choice when they made one', () => {
    expect(resolveTheme('light', false)).toBe('light')
    expect(resolveTheme('dark', true)).toBe('dark')
  })

  it('follows the system without a choice, dark unless the system asks for light', () => {
    expect(resolveTheme(null, true)).toBe('light')
    expect(resolveTheme(null, false)).toBe('dark')
    expect(resolveTheme('sepia', true)).toBe('light')
  })
})
