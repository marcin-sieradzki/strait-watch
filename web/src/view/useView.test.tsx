import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useView } from './useView.ts'

afterEach(cleanup)

function inOresund() {
  const hook = renderHook(() => useView())
  act(() => {
    hook.result.current[1]({ type: 'pickStrait', strait: 'oresund' })
    hook.result.current[1]({ type: 'arrive' })
  })
  return hook
}

function pressEscape(handledAlready = false) {
  const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
  if (handledAlready) event.preventDefault()
  act(() => {
    window.dispatchEvent(event)
  })
}

describe('the view, with the keyboard', () => {
  it('flies back from a Close-up when Esc is pressed', () => {
    const { result } = inOresund()
    pressEscape()
    expect(result.current[0]).toEqual({ kind: 'flyingBack', from: 'oresund' })
  })

  it('leaves Esc alone when a popup has closed on it already', () => {
    const { result } = inOresund()
    pressEscape(true)
    expect(result.current[0]).toEqual({ kind: 'closeUp', strait: 'oresund' })
  })
})
