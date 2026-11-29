import { fileURLToPath } from 'node:url'
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // The shared `ais` package ships TypeScript source, so Next compiles it with the app.
  transpilePackages: ['@strait-watch/ais'],
  // npm workspaces: the lockfile and node_modules sit at the repo root, one level up.
  turbopack: { root: fileURLToPath(new URL('..', import.meta.url)) },
}

export default nextConfig
