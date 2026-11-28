/** Decides which browser origins may open the SSE stream. */
export type OriginPolicy = (origin: string) => boolean

/**
 * The origins of the web app: production, its Vercel preview URLs, and localhost on any port.
 * Previews are `strait-watch-<hash or git-branch>-<scope>.vercel.app`; pass the Vercel scope slug
 * to allow only this account's previews.
 */
export function defaultOrigins(vercelScope?: string): RegExp[] {
  const scope = vercelScope ? escapeRegExp(vercelScope) : '[a-z0-9-]+'
  return [
    /^https:\/\/strait-watch\.marcinsieradzki\.com$/,
    new RegExp(`^https:\\/\\/strait-watch-[a-z0-9-]+-${scope}\\.vercel\\.app$`),
    /^http:\/\/localhost:\d+$/,
  ]
}

/**
 * The policy from the environment. `ALLOWED_ORIGINS` (comma-separated; each entry an exact origin
 * or a `/regex/`) replaces the defaults; otherwise `VERCEL_SCOPE` narrows the default previews.
 */
export function originPolicyFromEnv(env: Record<string, string | undefined>): OriginPolicy {
  const list = env.ALLOWED_ORIGINS?.trim()
  const rules = list
    ? list
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry !== '')
        .map((entry) =>
          entry.length > 1 && entry.startsWith('/') && entry.endsWith('/')
            ? new RegExp(entry.slice(1, -1))
            : entry,
        )
    : defaultOrigins(env.VERCEL_SCOPE?.trim() || undefined)
  return (origin) =>
    rules.some((rule) => (typeof rule === 'string' ? rule === origin : rule.test(origin)))
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
