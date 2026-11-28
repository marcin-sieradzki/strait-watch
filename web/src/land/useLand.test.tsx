import { SCENE_ORIGIN, encodeLandShape } from '@strait-watch/ais'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLand } from './useLand.ts'

/** A Land Shape file holding `count` triangles, so each URL's file can be told apart. */
function fileOf(count: number): Uint8Array<ArrayBuffer> {
  const vertices: number[] = []
  const triangles: number[] = []
  for (let t = 0; t < count; t++) {
    vertices.push(t * 10, 0, t * 10 + 5, 0, t * 10, 5)
    triangles.push(t * 3, t * 3 + 1, t * 3 + 2)
  }
  return encodeLandShape({
    origin: SCENE_ORIGIN,
    extent: {
      minX: SCENE_ORIGIN.x,
      minY: SCENE_ORIGIN.y,
      maxX: SCENE_ORIGIN.x + 1_000,
      maxY: SCENE_ORIGIN.y + 1_000,
    },
    vertices: Float64Array.from(vertices, (v, i) => v + (i % 2 ? SCENE_ORIGIN.y : SCENE_ORIGIN.x)),
    triangles: Uint32Array.from(triangles),
  }) as Uint8Array<ArrayBuffer>
}

const FILES: Record<string, Uint8Array<ArrayBuffer>> = {
  '/land/closeup-oresund.bin': fileOf(1),
  '/land/closeup-skagen.bin': fileOf(2),
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/land/closeup-skagen-broken.bin') return new Response('Oops', { status: 500 })
    const file = FILES[url]
    return file ? new Response(file) : new Response('Not found', { status: 404 })
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a land file in the scene', () => {
  it('arrives once it has loaded', async () => {
    const { result } = renderHook(() => useLand('/land/closeup-oresund.bin'))
    expect(result.current.land).toBeNull()
    await waitFor(() => expect(result.current.land?.header.triangleCount).toBe(1))
  })

  it('stays away while no file is wanted, as in the Overview', () => {
    const { result } = renderHook(() => useLand(null))
    expect(result.current.land).toBeNull()
  })

  it('stays away when the file is not baked yet, so the Overview’s land shows alone', async () => {
    const { result } = renderHook(() => useLand('/land/closeup-lillebaelt.bin'))
    await waitFor(() => expect(console.warn).toHaveBeenCalled())
    expect(result.current.land).toBeNull()
  })

  it('says it failed when the file does not load, so the Close-up can tell the visitor', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result, rerender } = renderHook(({ url }: { url: string | null }) => useLand(url), {
      initialProps: { url: '/land/closeup-skagen-broken.bin' as string | null },
    })
    expect(result.current.failed).toBe(false)
    await waitFor(() => expect(result.current.failed).toBe(true))
    expect(result.current.land).toBeNull()
    rerender({ url: '/land/closeup-oresund.bin' })
    expect(result.current.failed).toBe(false)
  })

  it('does not call a file that is not baked yet a failure', async () => {
    const { result } = renderHook(() => useLand('/land/closeup-lillebaelt.bin'))
    await waitFor(() => expect(console.warn).toHaveBeenCalled())
    expect(result.current.failed).toBe(false)
  })

  it('drops the last Strait’s land at once when another is wanted, never drawing it there', async () => {
    const { result, rerender } = renderHook(({ url }: { url: string | null }) => useLand(url), {
      initialProps: { url: '/land/closeup-oresund.bin' as string | null },
    })
    await waitFor(() => expect(result.current.land?.header.triangleCount).toBe(1))
    rerender({ url: '/land/closeup-skagen.bin' })
    expect(result.current.land).toBeNull()
    await waitFor(() => expect(result.current.land?.header.triangleCount).toBe(2))
    rerender({ url: null })
    expect(result.current.land).toBeNull()
  })
})
