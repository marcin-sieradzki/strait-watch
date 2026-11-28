import { PerronProvider } from '@mylder/perron'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WebGLGate } from './WebGLGate.tsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderGate() {
  render(
    <PerronProvider locale="en">
      <WebGLGate>
        <p>the scene</p>
      </WebGLGate>
    </PerronProvider>,
  )
}

/** Makes every canvas offer only the given WebGL versions, as a browser would. */
function offerWebGL(...versions: ('webgl' | 'webgl2')[]) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((id: string) =>
    versions.includes(id as 'webgl' | 'webgl2')
      ? { getExtension: () => null }
      : null) as unknown as HTMLCanvasElement['getContext'])
}

describe('the WebGL gate', () => {
  it('shows the scene where the browser offers WebGL 2', () => {
    offerWebGL('webgl2')
    renderGate()
    expect(screen.getByText('the scene')).toBeTruthy()
  })

  it('shows the scene where the browser offers only WebGL 1', () => {
    offerWebGL('webgl')
    renderGate()
    expect(screen.getByText('the scene')).toBeTruthy()
  })

  it('explains, instead of a blank page, where the browser has no WebGL', () => {
    offerWebGL()
    renderGate()
    expect(screen.queryByText('the scene')).toBeNull()
    expect(screen.getByRole('heading', { name: 'This browser can’t draw the 3D map' })).toBeTruthy()
    expect(screen.getByText(/WebGL/)).toBeTruthy()
  })

  it('explains where getting a WebGL context throws', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('blocked')
    })
    renderGate()
    expect(screen.queryByText('the scene')).toBeNull()
    expect(screen.getByRole('heading', { name: 'This browser can’t draw the 3D map' })).toBeTruthy()
  })
})
