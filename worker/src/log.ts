/** One structured log line: what happened, plus whatever fields describe it. */
export type LogEntry = { event: string } & Record<string, unknown>

/** Where the worker's structured logs go. Injected so tests stay quiet and can read them. */
export type Log = (entry: LogEntry) => void

/** One JSON object per line on stdout, which is what Fly's log shipping reads. */
export const jsonLog: Log = (entry) => {
  console.log(JSON.stringify({ time: new Date().toISOString(), ...entry }))
}
