import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Two projects: the scene's pure geometry in Node, the components in jsdom. Tests sit beside
// their modules. A test outside these globs does not run.
export default defineConfig({
  plugins: [react()],
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'node', environment: 'node', include: ['src/**/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx'],
          css: true,
          // Perron's components import their own CSS, which only Vite can load.
          server: { deps: { inline: ['@mylder/perron'] } },
        },
      },
    ],
  },
})
