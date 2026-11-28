import { describe, expect, it } from 'vitest'
import type { PositionReport } from './feed-source.ts'
import { manualClock } from './testing/manual-clock.ts'
import { createVesselRegistry } from './vessel-registry.ts'

const MINUTE = 60_000

const report = (mmsi: number): PositionReport => ({
  kind: 'position',
  mmsi,
  lat: 55.7,
  lon: 12.6,
  cog: 10,
  sog: 12,
  heading: 11,
  navStatus: 0,
})

function registryWithOneVessel() {
  const clock = manualClock()
  const registry = createVesselRegistry({ clock })
  registry.apply(report(219000001))
  registry.takeChanges()
  return { clock, registry }
}

describe('the Vessel Registry over time', () => {
  it('marks a Vessel Stale once it has sent no Position Report for 10 minutes', () => {
    const { clock, registry } = registryWithOneVessel()

    clock.advance(10 * MINUTE - 1)
    expect(registry.takeChanges()).toBeNull()
    expect(registry.snapshot()[0].stale).toBe(false)

    clock.advance(1)
    const changes = registry.takeChanges()
    expect(changes?.removed).toEqual([])
    expect(changes?.changed.map((v) => [v.mmsi, v.stale])).toEqual([[219000001, true]])
    expect(registry.snapshot()[0].stale).toBe(true)
    // The change goes out once.
    clock.advance(MINUTE)
    expect(registry.takeChanges()).toBeNull()
  })

  it('removes a Vessel 30 minutes after its last Position Report', () => {
    const { clock, registry } = registryWithOneVessel()
    clock.advance(10 * MINUTE)
    registry.takeChanges()

    clock.advance(20 * MINUTE - 1)
    expect(registry.takeChanges()).toBeNull()
    expect(registry.snapshot()).toHaveLength(1)

    clock.advance(1)
    expect(registry.takeChanges()).toEqual({ changed: [], removed: [219000001] })
    expect(registry.snapshot()).toEqual([])
    expect(registry.takeChanges()).toBeNull()
  })

  it('removes a Vessel that went Stale and silent between two batches, without sending it as changed', () => {
    const { clock, registry } = registryWithOneVessel()
    clock.advance(30 * MINUTE)
    expect(registry.takeChanges()).toEqual({ changed: [], removed: [219000001] })
  })

  it('turns a Stale Vessel fresh when it reports again', () => {
    const { clock, registry } = registryWithOneVessel()
    clock.advance(15 * MINUTE)
    registry.takeChanges()

    registry.apply(report(219000001))
    const changes = registry.takeChanges()
    expect(changes?.changed).toMatchObject([
      { mmsi: 219000001, stale: false, lastReportAt: clock.now() },
    ])
    // Its clock starts again: still fresh 10 minutes after the new report minus a moment.
    clock.advance(10 * MINUTE - 1)
    expect(registry.takeChanges()).toBeNull()
  })

  it('forgets the Transponder Facts of a removed Vessel', () => {
    const { clock, registry } = registryWithOneVessel()
    registry.apply({ kind: 'facts', mmsi: 219000001, facts: { name: 'PEARL SEAWAYS' } })
    clock.advance(30 * MINUTE)
    registry.takeChanges()

    registry.apply(report(219000001))
    expect(registry.snapshot()[0].name).toBeNull()
  })

  it('forgets Transponder Facts for an MMSI that sends no Position Report within 30 minutes', () => {
    const clock = manualClock()
    const registry = createVesselRegistry({ clock })
    registry.apply({ kind: 'facts', mmsi: 265000002, facts: { name: 'BALTIC TANKER' } })
    clock.advance(20 * MINUTE)
    registry.apply({ kind: 'facts', mmsi: 265000002, facts: { callSign: 'SBTX' } })
    clock.advance(29 * MINUTE)
    registry.apply(report(265000002))
    // Refreshed at 20 minutes, so still held 29 minutes later.
    expect(registry.snapshot()[0]).toMatchObject({ name: 'BALTIC TANKER', callSign: 'SBTX' })

    registry.apply({ kind: 'facts', mmsi: 211000003, facts: { name: 'GHOST' } })
    clock.advance(30 * MINUTE)
    registry.takeChanges()
    registry.apply(report(211000003))
    expect(registry.snapshot().find((v) => v.mmsi === 211000003)?.name).toBeNull()
  })

  it('ages restored Vessels on its first pass: Stale if silent 10 minutes, removed if 30', () => {
    const clock = manualClock()
    const source = createVesselRegistry({ clock })
    source.apply(report(219000001))
    clock.advance(20 * MINUTE)
    source.apply(report(265000002))
    const saved = source.snapshot()

    clock.advance(15 * MINUTE)
    const registry = createVesselRegistry({ clock })
    registry.restore(saved)
    expect(registry.takeChanges()).toEqual({
      changed: [expect.objectContaining({ mmsi: 265000002, stale: true })],
      removed: [219000001],
    })
    expect(registry.snapshot().map((v) => v.mmsi)).toEqual([265000002])
  })
})
