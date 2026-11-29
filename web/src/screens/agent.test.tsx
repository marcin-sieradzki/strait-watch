import { cleanup, render } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, describe, expect, it } from 'vitest'
import { createVesselStore } from '../feed/vessel-store.ts'
import { VesselSearch } from '../search/VesselSearch.tsx'
import { ThemeToggle } from '../theme/ThemeToggle.tsx'
import { useView } from '../view/useView.ts'
import { viewedStrait } from '../view/view.ts'
import { testVessel } from '../vessels/testing/vessel.ts'
import { StraitButtons } from './StraitButtons.tsx'

afterEach(cleanup)

/** The top bar's controls over the real view state, which names the Strait being viewed. */
function TopBar({ store }: { store: ReturnType<typeof createVesselStore> }) {
  const [view, dispatch] = useView()
  return (
    <header data-strait={viewedStrait(view) ?? 'none'}>
      <StraitButtons view={view} phone={false} onViewEvent={dispatch} />
      <VesselSearch store={store} onPick={() => {}} />
      <ThemeToggle />
    </header>
  )
}

// One bridge per file: it remembers components earlier tests removed.
const agent = createAgent()

describe('the top bar, for an agent', () => {
  it('names every control, and an agent can fly to a Strait and switch the theme', async () => {
    const store = createVesselStore()
    store.applySnapshot({ serverTime: 0, vessels: [testVessel(265000003, { name: 'HAMLET' })] }, 0)
    document.documentElement.dataset.theme = 'dark'
    const { container } = render(<TopBar store={store} />)

    const components = agent.snapshot().filter((entry) => !entry.offPage)
    const unnamed = components.filter((entry) => !entry.label)
    expect(unnamed.map((entry) => `${entry.component} ${entry.ref}`)).toEqual([])
    const labels = components.map((entry) => entry.label)
    expect(labels).toEqual(expect.arrayContaining(['Straits', 'Find a Vessel', 'Dark mode']))

    const result = await agent.act({
      steps: [
        { ref: 'Straits', action: 'setValue', args: ['oresund'] },
        { ref: 'Dark mode', action: 'setPressed', args: [false] },
      ],
    })
    expect(result.error?.message ?? null).toBeNull()
    expect(container.querySelector('header')?.dataset.strait).toBe('oresund')
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
