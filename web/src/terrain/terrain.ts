import { closeUpFileName, type StraitId, type TerrainHeader } from '@strait-watch/ais'

/** How a terrain file is drawn: its heights ×`exaggeration`, lit as if ×`lightExaggeration`. */
export type TerrainLook = { exaggeration: number; lightExaggeration: number }

/** The Overview file the bake writes into `web/public/terrain`. */
export const OVERVIEW_URL = '/terrain/overview.bin'

/**
 * The prototype's Overview: drawn ×12, lit ×60. The bake's spec for the file
 * (`bake/src/terrain-files.ts`) uses the same ×12 to decide where faces are steep.
 */
export const OVERVIEW_LOOK: TerrainLook = { exaggeration: 12, lightExaggeration: 60 }

/** A Strait's Close-up file, as the bake names it. */
export function closeUpUrl(strait: StraitId): string {
  return `/terrain/${closeUpFileName(strait)}.bin`
}

/** The prototype's Close-ups: drawn ×8 (as the bake's spec says), lit ×22. */
export const CLOSE_UP_LOOK: TerrainLook = { exaggeration: 8, lightExaggeration: 22 }

/** A terrain file made ready to draw, off the main thread. */
export type Terrain = {
  header: TerrainHeader
  /** Scene-space x, y, z per point (space.ts), heights exaggerated. */
  positions: Float32Array
  /** Each point's grey, lit as the prototype lit it. */
  shade: Float32Array
}

export type TerrainRequest = { file: ArrayBuffer } & TerrainLook
export type TerrainReply = ({ ok: true } & Terrain) | { ok: false; message: string }

/**
 * Downloads a terrain file, reporting the share done (null while the size is unknown), and hands
 * it to a worker that decodes and shades it.
 */
export async function loadTerrain(
  url: string,
  look: TerrainLook,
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
      const request: TerrainRequest = { file: file.buffer, ...look }
      worker.postMessage(request, [file.buffer])
    })
  } finally {
    worker.terminate()
  }
}
