import type { Clock } from '../clock.ts'

type Timer = { id: number; at: number; every: number | null; run: () => void }

/** A Clock that moves only when a test calls `advance`, running due timers in time order. */
export function manualClock(start = Date.parse('2026-11-28T12:00:00.000Z')) {
  let now = start
  let nextId = 0
  const timers = new Map<number, Timer>()

  const schedule = (run: () => void, ms: number, every: number | null) => {
    const id = nextId++
    timers.set(id, { id, at: now + Math.max(0, ms), every, run })
    return () => {
      timers.delete(id)
    }
  }

  const clock: Clock & { advance: (ms: number) => void } = {
    now: () => now,
    setTimeout: (run, ms) => schedule(run, ms, null),
    setInterval: (run, ms) => schedule(run, ms, Math.max(1, ms)),
    advance(ms) {
      const end = now + ms
      for (;;) {
        const due = [...timers.values()]
          .filter((t) => t.at <= end)
          .sort((a, b) => a.at - b.at || a.id - b.id)[0]
        if (!due) break
        now = due.at
        if (due.every === null) timers.delete(due.id)
        else due.at += due.every
        due.run()
      }
      now = end
    },
  }
  return clock
}
