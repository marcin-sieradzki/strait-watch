'use client'

import type { Mmsi, Vessel } from '@strait-watch/ais'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog'
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { VesselStore } from '../feed/vessel-store.ts'
import styles from './VesselCard.module.css'
import {
  motionFacts,
  transponderFacts,
  vesselTitle,
  voyageFacts,
  type Fact,
} from './vessel-facts.ts'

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

/** Facts as a description list, a name beside each value. */
function FactList({ facts }: { facts: Fact[] }) {
  return (
    <dl className={styles.facts}>
      {facts.map(({ label, value }) => (
        <div key={label} className={styles.fact}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Esc pressed while focus is outside the Card, on the scene or the page, handed to `onEscape` and
 * marked handled. ui-sdk's non-modal dialog closes on Esc only with focus inside it, yet marks
 * every Esc handled while open (0.1.0-beta.17), so the view's own Esc (useView) would never see
 * these. Its listener sits on the document, so one on <body> runs first; an Esc something nearer
 * the focus already handled, like the search closing its list, is left alone.
 */
function useEscapeOutside(card: RefObject<HTMLElement | null>, onEscape: () => void) {
  const latest = useRef(onEscape)
  useEffect(() => {
    latest.current = onEscape
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (card.current?.contains(document.activeElement)) return
      event.preventDefault()
      latest.current()
    }
    document.body.addEventListener('keydown', onKeyDown)
    return () => document.body.removeEventListener('keydown', onKeyDown)
  }, [card])
}

/**
 * The picked Vessel's Card: a non-modal dialog beside the scene (non-modal, so the scene stays
 * usable), with the Transponder Facts, Nav Status, speed, course, a live "last report" age, and
 * the Crew-entered Voyage labelled as entered by the crew. Fields the transponder hasn't sent show
 * as unknown. It re-renders when the store applies an event and once a second; when the Vessel
 * leaves the store it keeps showing what was last known. Give it `key={mmsi}`. No load estimate: the stream carries no
 * design draught to estimate it from.
 *
 * It is a dialog named by its heading, the Vessel's name, with its close button in the Tab order.
 * `anchor` is `bottom` on a phone (usePhoneViewport), where it is a bottom sheet over the scene.
 *
 * Esc is the view state machine's (Card first, then the Close-up). Esc with focus in the Card is
 * the dialog's: it is handed on as `onEscape` and marked handled, which keeps the view's own Esc
 * listener (useView) from counting it twice; Esc with focus elsewhere is handed on the same way
 * (useEscapeOutside). The close button calls `onClose`.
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
  panelRef?: RefObject<HTMLDivElement | null>
}) {
  const vessel = useLastKnown(store, mmsi)
  const now = useNow()
  const own = useRef<HTMLDivElement | null>(null)
  const card = panelRef ?? own
  useEscapeOutside(card, onEscape)
  if (!vessel) return null

  const serverNow = store.serverNow(now)
  const age = serverNow === null ? null : serverNow - vessel.lastReportAt

  const title = vesselTitle(vessel)
  return (
    <Dialog
      open
      modal={false}
      onOpenChange={(open, details) => {
        if (open) return
        if (details.reason === 'escape-key') {
          details.event?.preventDefault()
          onEscape()
        } else onClose()
      }}
    >
      <DialogContent
        ref={card}
        inline
        data-anchor={anchor}
        className={`glass ${styles.card}`}
        initialFocus="none"
      >
        <div className={styles.head}>
          <DialogTitle className={styles.title}>{title}</DialogTitle>
          <DialogClose className={styles.close} aria-label="Close">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </DialogClose>
        </div>
        <FactList facts={transponderFacts(vessel)} />
        <FactList facts={motionFacts(vessel, age)} />
        <section className={styles.voyage} aria-label="Voyage, entered by crew">
          <div className={styles.head}>
            <h3 className={styles.section}>Voyage</h3>
            <span className={styles.tag}>Entered by crew</span>
          </div>
          <FactList facts={voyageFacts(vessel)} />
        </section>
      </DialogContent>
    </Dialog>
  )
}
