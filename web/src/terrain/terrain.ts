import {
  CLOSE_UP_EXAGGERATION,
  closeUpFileName,
  type StraitId,
  type TerrainHeader,
} from '@strait-watch/ais'

/** How a terrain file is drawn: its heights ×`exaggeration`, lit as if ×`lightExaggeration`. */
export type TerrainLook = { exaggeration: number; lightExaggeration: number }

/** A Strait's Close-up file, as the bake names it. */
export function closeUpUrl(strait: StraitId): string {
  return `/terrain/${closeUpFileName(strait)}.bin`
}

/** The prototype's Close-ups: drawn ×8, lit ×22. */
export const CLOSE_UP_LOOK: TerrainLook = {
  exaggeration: CLOSE_UP_EXAGGERATION,
  lightExaggeration: 22,
}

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

/** Downloads a terrain file and hands it to a worker that decodes and shades it. */
export async function loadTerrain(
  url: string,
  look: TerrainLook,
  signal: AbortSignal,
): Promise<Terrain> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  const file = new Uint8Array(await response.arrayBuffer())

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
