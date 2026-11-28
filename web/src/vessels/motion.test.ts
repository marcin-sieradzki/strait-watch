import { describe, expect, it } from 'vitest'
import { drawnPose } from './motion.ts'
import { testVessel } from './testing/vessel.ts'

const at = (pose: { x: number; y: number }) => [Math.round(pose.x), Math.round(pose.y)]

describe('Motion', () => {
  it('glides along course at its speed between reports', () => {
    // 10 knots due east is 5.144 m/s: 30 s after the report it is 154 m east.
    const ferry = testVessel(1, { x: 1_000, y: 2_000, sog: 10, cog: 90, lastReportAt: 50_000 })
    expect(at(drawnPose(ferry, 80_000, null))).toEqual([1_154, 2_000])
  })

  it('stops gliding 60 seconds after its last report', () => {
    // Due north at 10 knots: 309 m in the first minute, and no further after it.
    const ferry = testVessel(1, { x: 1_000, y: 2_000, sog: 10, cog: 0, lastReportAt: 0 })
    expect(at(drawnPose(ferry, 600_000, null))).toEqual([1_000, 2_309])
  })

  it('keeps a stationary Vessel put', () => {
    const moored = { x: 1_000, y: 2_000, lastReportAt: 0 }
    const still = [
      testVessel(1, { ...moored, sog: 0, cog: 90 }),
      testVessel(2, { ...moored, sog: null, cog: 90 }),
      // No course or heading: speed alone says nowhere to go.
      testVessel(3, { ...moored, sog: 8, cog: null, heading: null }),
    ]
    expect(still.map((vessel) => at(drawnPose(vessel, 30_000, null)))).toEqual([
      [1_000, 2_000],
      [1_000, 2_000],
      [1_000, 2_000],
    ])
  })

  it('points along its heading, or its course when it sends no heading', () => {
    const report = { x: 1_000, y: 2_000, sog: 10, cog: 90, lastReportAt: 0 }
    // Yaw turns the glyph's bow from scene north: east is a quarter turn clockwise.
    expect(drawnPose(testVessel(1, { ...report, heading: 45 }), 0, null).yaw).toBeCloseTo(
      -Math.PI / 4,
    )
    expect(drawnPose(testVessel(2, { ...report, heading: null }), 0, null).yaw).toBeCloseTo(
      -Math.PI / 2,
    )
  })

  it('glides along its heading when it sends no course', () => {
    const ferry = testVessel(1, { x: 1_000, y: 2_000, sog: 10, cog: null, heading: 180 })
    expect(at(drawnPose(ferry, 30_000, null))).toEqual([1_000, 2_000 - 154])
  })

  it('eases to a corrected report over about a second instead of jumping', () => {
    // Due east at 10 knots (5.144 m/s); 10 s on it has glided to 1 051 m.
    const first = testVessel(1, { x: 1_000, y: 2_000, sog: 10, cog: 90, lastReportAt: 0 })
    const glided = drawnPose(first, 10_000, null)
    expect(at(glided)).toEqual([1_051, 2_000])
    // The next report puts it at 1 100 m.
    const corrected = { ...first, x: 1_100, lastReportAt: 10_000 }
    const landing = drawnPose(corrected, 10_000, glided)
    expect(at(landing)).toEqual([1_051, 2_000])
    const halfway = drawnPose(corrected, 10_500, landing)
    expect(halfway.x).toBeGreaterThan(1_054)
    expect(halfway.x).toBeLessThan(1_102)
    // A second later it is gliding on from the corrected report: 1 100 + 1.5 s at 5.144 m/s.
    const settled = drawnPose(corrected, 11_500, halfway)
    expect(at(settled)).toEqual([1_108, 2_000])
    expect(at(drawnPose(corrected, 20_000, settled))).toEqual([1_051 + 100, 2_000])
  })
})
