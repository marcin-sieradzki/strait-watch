'use client'

import { FactList, Section, Tag } from '@mylder/perron'
import { DetailPanel } from '@mylder/perron/patterns'
import type { Mmsi, Vessel } from '@strait-watch/ais'
import { useEffect, useState, type Ref } from 'react'
import type { VesselStore } from '../feed/vessel-store.ts'
import styles from './VesselCard.module.css'
import { motionFacts, transponderFacts, vesselTitle, voyageFacts } from './vessel-facts.ts'

/** How often "Last report" counts up. */
const TICK_MS = 1_000

/** The browser's clock, re-read every second while mounted. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [])
  return now
}

/**
 * The Vessel's latest record, re-read after each event the store applies, and kept as last known
 * once the store drops it. Mount it again (a new `key`) for another MMSI.
 */
function useLastKnown(store: VesselStore, mmsi: Mmsi): Vessel | undefined {
  const [vessel, setVessel] = useState(() => store.get(mmsi))
  useEffect(
    () =>
      store.subscribe(() => {
        const latest = store.get(mmsi)
        if (latest) setVessel(latest)
      }),
    [store, mmsi],
  )
  return vessel
}

/**
 * The picked Vessel's Card: Perron's detail panel beside the scene (non-modal, so the scene stays
 * usable), with the Transponder Facts, Nav Status, speed, course, a live "last report" age, and
 * the Crew-entered Voyage labelled as entered by the crew. Fields the transponder hasn't sent show
 * as unknown. It re-renders when the store applies an event and once a second; when the Vessel
 * leaves the store it keeps showing what was last known. Give it `key={mmsi}`. No load estimate: the stream carries no
 * design draught to estimate it from.
 *
 * It is a dialog named by its heading, the Vessel's name, with its close button in the Tab order.
 * `anchor` is `bottom` on a phone (usePhoneViewport), where it is a bottom sheet over the scene.
 *
 * Esc is the view state machine's (Card first, then the Close-up). The panel swallows the Esc it
 * dismisses on, so it is handed on as `onEscape` and marked handled, which keeps the view's own
 * Esc listener (useView) from counting it twice. The close button calls `onClose`.
 */
export function VesselCard({
  store,
  mmsi,
  anchor = 'right',
  onClose,
  onEscape,
  panelRef,
}: {
  store: VesselStore
  mmsi: Mmsi
  /** `right` beside the scene; `bottom`, a bottom sheet, on a phone. */
  anchor?: 'right' | 'bottom'
  /** The close button. */
  onClose: () => void
  /** Esc, pressed while the Card is open. */
  onEscape: () => void
  /** The panel's element, for the scene to keep the picked Vessel clear of it. */
  panelRef?: Ref<HTMLDivElement>
}) {
  const vessel = useLastKnown(store, mmsi)
  const now = useNow()
  if (!vessel) return null

  const serverNow = store.serverNow(now)
  const age = serverNow === null ? null : serverNow - vessel.lastReportAt

  return (
    <DetailPanel
      open
      ref={panelRef}
      anchor={anchor}
      title={vesselTitle(vessel)}
      className={styles.card}
      onClose={(event, reason) => {
        if (reason === 'escape-key') {
          event.preventDefault()
          onEscape()
        } else onClose()
      }}
    >
      <FactList items={transponderFacts(vessel)} />
      <FactList items={motionFacts(vessel, age)} />
      <Section
        title="Voyage"
        aria-label="Voyage, entered by crew"
        action={
          <Tag variant="dashed" color="info">
            Entered by crew
          </Tag>
        }
      >
        <FactList items={voyageFacts(vessel)} />
      </Section>
    </DetailPanel>
  )
}
