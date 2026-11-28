/** Time and timers, injected so tests (and replay) can move time themselves. */
export type Clock = {
  /** Epoch milliseconds. */
  now(): number
  /** Runs `run` once after `ms`; the returned function cancels it. */
  setTimeout(run: () => void, ms: number): () => void
  /** Runs `run` every `ms`; the returned function cancels it. */
  setInterval(run: () => void, ms: number): () => void
}

export const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout(run, ms) {
    const handle = setTimeout(run, ms)
    return () => clearTimeout(handle)
  },
  setInterval(run, ms) {
    const handle = setInterval(run, ms)
    return () => clearInterval(handle)
  },
}
