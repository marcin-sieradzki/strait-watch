/** The live worker on Fly.io (ADR 0007). */
export const LIVE_FEED_URL = 'https://strait-watch-worker.fly.dev'

/**
 * The worker URL the Feed Client reads: `configured` (`NEXT_PUBLIC_FEED_URL`) when set, else the
 * live worker in a production build (so Vercel needs no variable), else none: `npm run dev`
 * without the variable streams nothing rather than production by surprise (`dev:local` sets it).
 */
export function feedUrl(
  configured: string | undefined,
  nodeEnv: string | undefined,
): string | undefined {
  if (configured !== undefined) return configured
  return nodeEnv === 'production' ? LIVE_FEED_URL : undefined
}
