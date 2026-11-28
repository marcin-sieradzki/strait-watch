import { describe, expect, it } from 'vitest'
import { chooseOverview } from './overview-file.ts'

describe('choosing the Overview file', () => {
  it('gives a desktop viewport the full Overview', () => {
    expect(chooseOverview({ phoneViewport: false, deviceMemory: 8 })).toBe('/terrain/overview.bin')
  })

  it('gives a phone viewport the phone Overview', () => {
    expect(chooseOverview({ phoneViewport: true, deviceMemory: 8 })).toBe(
      '/terrain/overview-phone.bin',
    )
  })

  it('gives a device with 2 GB of memory or less the phone Overview, whatever its viewport', () => {
    expect(chooseOverview({ phoneViewport: false, deviceMemory: 2 })).toBe(
      '/terrain/overview-phone.bin',
    )
    expect(chooseOverview({ phoneViewport: false, deviceMemory: 0.5 })).toBe(
      '/terrain/overview-phone.bin',
    )
    expect(chooseOverview({ phoneViewport: false, deviceMemory: 4 })).toBe('/terrain/overview.bin')
  })

  it('goes by the viewport alone where the browser does not say its memory', () => {
    expect(chooseOverview({ phoneViewport: false, deviceMemory: undefined })).toBe(
      '/terrain/overview.bin',
    )
    expect(chooseOverview({ phoneViewport: true, deviceMemory: undefined })).toBe(
      '/terrain/overview-phone.bin',
    )
  })
})
