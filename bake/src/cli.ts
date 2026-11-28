/**
 * `npm run bake`: bakes every land file into `web/public/land`, caching the land polygons it
 * downloads in `.cache/bake` (gitignored) for the next run.
 */
import { createWriteStream } from 'node:fs'
import { rename } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { bake } from './bake.ts'
import type { Download } from './sources.ts'
import { LAND_FILES } from './land-files.ts'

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
    files: LAND_FILES,
    cacheDir: `${root}.cache/bake`,
    outDir: `${root}web/public/land`,
    download,
    log: (line) => console.log(line),
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
