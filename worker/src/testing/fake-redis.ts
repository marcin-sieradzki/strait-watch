import type { WarmStartStore } from '../warm-start.ts'

/** An in-memory stand-in for the Upstash client: string values by key, and a switch to fail. */
export function fakeRedis(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  let failing: Error | null = null
  const store: WarmStartStore & {
    values: Map<string, string>
    fail(error?: Error): void
    recover(): void
  } = {
    values,
    async get(key) {
      if (failing) throw failing
      return values.get(key) ?? null
    },
    async set(key, value) {
      if (failing) throw failing
      values.set(key, value)
    },
    fail(error = new Error('ECONNREFUSED')) {
      failing = error
    },
    recover() {
      failing = null
    },
  }
  return store
}
