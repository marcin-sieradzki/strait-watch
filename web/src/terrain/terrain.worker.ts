/// <reference lib="webworker" />
import { decodeTerrain } from '@strait-watch/ais'
import { shadeTerrain } from './shade.ts'
import type { TerrainReply, TerrainRequest } from './terrain.ts'

/** Decodes a terrain file and lays it out for the GPU, so the main thread does no terrain work. */
self.onmessage = async ({ data }: MessageEvent<TerrainRequest>) => {
  let reply: TerrainReply
  try {
    const { header, positions: raw } = await decodeTerrain(data.file)
    const shade = shadeTerrain(header.spacing, raw, data.lightExaggeration)
    // East, north, height to scene space (space.ts): x east, y up (exaggerated), z minus north.
    const positions = new Float32Array(raw.length)
    for (let i = 0; i < raw.length; i += 3) {
      positions[i] = raw[i]!
      positions[i + 1] = raw[i + 2]! * data.exaggeration
      positions[i + 2] = -raw[i + 1]!
    }
    reply = { ok: true, header, positions, shade }
    self.postMessage(reply, { transfer: [positions.buffer, shade.buffer] })
  } catch (error) {
    reply = { ok: false, message: error instanceof Error ? error.message : String(error) }
    self.postMessage(reply)
  }
}
