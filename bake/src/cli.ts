/**
 * `npm run bake`: bakes every terrain file into `web/public/terrain`, caching the DEM tiles and
 * land polygons it downloads in `.cache/bake` (gitignored) for the next run.
 */
import { createWriteStream } from 'node:fs'
import { rename } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { bake } from './bake.ts'
import type { Download } from './sources.ts'
import { TERRAIN_FILES } from './terrain-files.ts'

const root = fileURLToPath(new URL('../../', import.meta.url))

const download: Download = async (url, dest) => {
  const { host } = new URL(url)
  let response: Response
  try {
    response = await fetch(url)
  } catch (error) {
    throw new Error(`Could not reach ${host} for ${url}`, { cause: error })
  }
  if (!response.ok || !response.body) {
    throw new Error(`${host} answered ${response.status} for ${url}`)
  }
  console.log(`downloading ${url}`)
  const partial = `${dest}.partial`
  await pipeline(Readable.fromWeb(response.body), createWriteStream(partial))
  await rename(partial, dest)
}

try {
  await bake({
    files: TERRAIN_FILES,
    cacheDir: `${root}.cache/bake`,
    outDir: `${root}web/public/terrain`,
    download,
    log: (line) => console.log(line),
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
