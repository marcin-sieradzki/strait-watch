/** Which Feed Source the worker runs, read from the environment (see main.ts). */
export type FeedChoice =
  | { feed: 'aisstream'; apiKey: string }
  | { feed: 'capture'; capture: string | URL; speed: number; loop: boolean }

/**
 * The live feed when AISSTREAM_API_KEY is set; otherwise a Capture replay (ADR 0009), but never
 * in production (NODE_ENV=production), where a replay would show the public made-up Vessels.
 * Throws on a missing key in production and on a bad SPEED.
 */
export function feedFromEnv(env: Record<string, string | undefined>): FeedChoice {
  const apiKey = env.AISSTREAM_API_KEY
  if (apiKey) return { feed: 'aisstream', apiKey }
  if (env.NODE_ENV === 'production')
    throw new Error('AISSTREAM_API_KEY is not set; production never replays a Capture')
  const speed = Number(env.SPEED ?? 1)
  if (!(speed > 0)) throw new Error(`SPEED must be a positive number, got ${env.SPEED}`)
  return {
    feed: 'capture',
    capture: env.CAPTURE ?? new URL('./fixtures/handful.ndjson', import.meta.url),
    speed,
    loop: env.LOOP !== '0',
  }
}
