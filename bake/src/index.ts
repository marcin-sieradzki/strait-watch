import { STRAITS, type StraitId } from '@strait-watch/ais'

/**
 * The terrain bake (ADR 0004), a stub until ticket #5 builds it. It already reads the Strait
 * registry, as the real bake will, to know which Close-ups to bake.
 */
export function closeUpsToBake(): StraitId[] {
  return STRAITS.map((strait) => strait.id)
}
