/** Seconds for a Close-up's land to fade in once the camera has arrived, and out as it leaves. */
const FADE_IN_SECONDS = 1.2
const FADE_OUT_SECONDS = 0.5
/** Reduced motion keeps its quicker fade in. */
const REDUCED_MOTION_SPEEDUP = 4
/** The longest frame the fade steps by, so a stalled frame doesn't jump it. */
const MAX_STEP_SECONDS = 0.05

/**
 * How far a Close-up's land has faded in (0–1) after a frame of `delta` seconds: rising while it
 * is `shown` (the camera has arrived), falling as the camera leaves.
 */
export function stepCloseUpFade(
  value: number,
  delta: number,
  { shown, reducedMotion }: { shown: boolean; reducedMotion: boolean },
): number {
  const seconds = shown
    ? FADE_IN_SECONDS / (reducedMotion ? REDUCED_MOTION_SPEEDUP : 1)
    : FADE_OUT_SECONDS
  const step = Math.min(delta, MAX_STEP_SECONDS) / seconds
  return Math.min(1, Math.max(0, value + (shown ? step : -step)))
}

/**
 * How far the Close-up being viewed has faded in, as one uniform its land's materials share with
 * the scene, which steps it every frame (and pushes the fog out as it rises).
 */
export class CloseUpFade {
  /** Share of the Close-up drawn, 0–1. */
  readonly uniform: { value: number } = { value: 0 }

  get value(): number {
    return this.uniform.value
  }

  reset(): void {
    this.uniform.value = 0
  }

  step(delta: number, options: { shown: boolean; reducedMotion: boolean }): void {
    this.uniform.value = stepCloseUpFade(this.uniform.value, delta, options)
  }
}
