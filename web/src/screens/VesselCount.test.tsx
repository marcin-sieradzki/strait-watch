import { PerronProvider } from '@mylder/perron'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { createVesselStore } from '../feed/vessel-store.ts'
import { testVessel } from '../vessels/testing/vessel.ts'
import { VesselCount } from './VesselCount.tsx'

afterEach(cleanup)

function renderCount() {
  const store = createVesselStore()
  render(
    <PerronProvider locale="en">
      <VesselCount store={store} />
    </PerronProvider>,
  )
  return store
}

describe('the Vessel count', () => {
  it('says how many Vessels are reporting, kept current as the feed applies events', () => {
    const store = renderCount()
    expect(screen.getByText('0 Vessels reporting')).toBeTruthy()
    act(() => store.applySnapshot({ serverTime: 0, vessels: [testVessel(219000001)] }, 0))
    expect(screen.getByText('1 Vessel reporting')).toBeTruthy()
    act(() =>
      store.applyBatch(
        {
          serverTime: 1_000,
          changed: Array.from({ length: 1_203 }, (_, i) => testVessel(219100000 + i)),
          removed: [],
        },
        1_000,
      ),
    )
    expect(screen.getByText('1,204 Vessels reporting')).toBeTruthy()
  })
})
