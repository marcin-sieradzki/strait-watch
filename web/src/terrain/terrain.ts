import type { TerrainHeader } from '@strait-watch/ais'

/** The Overview file the bake writes into `web/public/terrain`. */
export const OVERVIEW_URL = '/terrain/overview.bin'

/**
 * How much taller than life the Overview's land is drawn: the prototype's ×12. The bake's spec for
 * the file (`bake/src/terrain-files.ts`) uses the same figure to decide where faces are steep.
 */
export const OVERVIEW_EXAGGERATION = 12

/** A terrain file made ready to draw, off the main thread. */
export type Terrain = {
  header: TerrainHeader
  /** Scene-space x, y, z per point (space.ts), heights exaggerated. */
  positions: Float32Array
  /** Each point's grey, lit as the prototype lit it. */
  shade: Float32Array
}

export type TerrainRequest = { file: ArrayBuffer; exaggeration: number }
export type TerrainReply = ({ ok: true } & Terrain) | { ok: false; message: string }

/**
 * Downloads a terrain file, reporting the share done (null while the size is unknown), and hands
 * it to a worker that decodes and shades it.
 */
export async function loadTerrain(
  url: string,
  exaggeration: number,
  onProgress: (done: number | null) => void,
  signal: AbortSignal,
): Promise<Terrain> {
  const response = await fetch(url, { signal })
  if (!response.ok || !response.body) throw new Error(`${url} answered ${response.status}`)
  const total = Number(response.headers.get('content-length')) || 0
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  onProgress(total ? 0 : null)
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.length
    if (total) onProgress(Math.min(1, received / total))
  }
  const file = new Uint8Array(received)
  let at = 0
  for (const chunk of chunks) {
    file.set(chunk, at)
    at += chunk.length
  }

  const worker = new Worker(new URL('./terrain.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<Terrain>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      worker.onerror = (event) => reject(new Error(event.message || 'The terrain worker failed'))
      worker.onmessage = ({ data }: MessageEvent<TerrainReply>) => {
        if (data.ok) resolve({ header: data.header, positions: data.positions, shade: data.shade })
        else reject(new Error(data.message))
      }
      const request: TerrainRequest = { file: file.buffer, exaggeration }
      worker.postMessage(request, [file.buffer])
    })
  } finally {
    worker.terminate()
  }
}
