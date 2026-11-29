import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { captureSource } from './capture.ts'
import { manualClock } from './testing/manual-clock.ts'
import { createVesselRegistry } from './vessel-registry.ts'

/**
 * The search journeys (web/e2e/search.spec.ts) find this Vessel in the committed Capture, which
 * the journeys' local worker replays. Re-recording the Capture can drop it: pick another named
 * Vessel that this test shows in view early, and change both files.
 */
const JOURNEY_VESSEL = { mmsi: 249810000, name: 'CGAS MARGRETHE' }

/** The journeys wait 30 s for a match; the Vessel must be in view well inside that. */
const IN_VIEW_BY_MS = 20_000

function replayCapture() {
  const capture = readFileSync(new URL('./fixtures/watch-area.ndjson', import.meta.url), 'utf8')
  const clock = manualClock()
  const registry = createVesselRegistry({ clock })
  captureSource(capture, { clock, loop: true }).start((message) => registry.apply(message))
  const find = (mmsi: number) => registry.snapshot().find((vessel) => vessel.mmsi === mmsi)
  return { clock, find }
}

describe('the committed Capture, as the search journeys meet it', () => {
  it("has the journeys' Vessel in view, named, within 20 s of the replay starting", () => {
    const { clock, find } = replayCapture()
    clock.advance(IN_VIEW_BY_MS)
    expect(find(JOURNEY_VESSEL.mmsi)).toMatchObject({ name: JOURNEY_VESSEL.name, stale: false })
  })

  it('keeps it in view through the first loop and into the next', () => {
    const { clock, find } = replayCapture()
    clock.advance(IN_VIEW_BY_MS)
    for (let elapsed = IN_VIEW_BY_MS; elapsed < 20 * 60_000; elapsed += 30_000) {
      clock.advance(30_000)
      expect(find(JOURNEY_VESSEL.mmsi), `${elapsed / 1000} s in`).toMatchObject({ stale: false })
    }
  })
})
