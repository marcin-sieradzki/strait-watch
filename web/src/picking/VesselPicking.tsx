'use client'

import type { Mmsi } from '@strait-watch/ais'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { Raycaster, Vector2, type InstancedMesh } from 'three'
import { vesselAt } from './vessel-at.ts'

/** The Vessel under a mouse pointer, and where the pointer is (client px), for its hover name. */
export type VesselHover = { mmsi: Mmsi; clientX: number; clientY: number }

/** How far (CSS px) a press may travel and still count as a click, not an orbit drag. */
const CLICK_SLOP = 5

/**
 * Picking in the scene: on a click or tap (a press that didn't drag) it raycasts the Vessel
 * Layer's meshes (vessel-at.ts) and reports the Vessel hit to `onPick`; as a mouse moves it
 * reports the Vessel under it to `onHover` (null off every Vessel) and shows a pointer cursor.
 * Only Vessels `accept` lets through count. Renders nothing.
 */
export function VesselPicking({
  meshesRef,
  accept,
  onPick,
  onHover,
}: {
  meshesRef: RefObject<readonly InstancedMesh[] | null>
  accept: (mmsi: Mmsi) => boolean
  onPick: (mmsi: Mmsi) => void
  onHover: (hover: VesselHover | null) => void
}) {
  const camera = useThree((state) => state.camera)
  const element = useThree((state) => state.gl.domElement)
  const raycaster = useMemo(() => new Raycaster(), [])
  const latest = useRef({ camera, accept, onPick, onHover })
  useEffect(() => {
    latest.current = { camera, accept, onPick, onHover }
  }, [camera, accept, onPick, onHover])
  /** The mouse's latest position, waiting for the next frame's hover raycast. */
  const pointer = useRef<{ clientX: number; clientY: number } | null>(null)
  const hovered = useRef<Mmsi | null>(null)
  /** The frame's hover raycast, while the listeners are attached. */
  const hoverFrame = useRef<(() => void) | null>(null)

  useEffect(() => {
    const ndc = new Vector2()
    const hit = (clientX: number, clientY: number) => {
      const meshes = meshesRef.current
      if (!meshes) return null
      const box = element.getBoundingClientRect()
      ndc.set(
        ((clientX - box.left) / box.width) * 2 - 1,
        -((clientY - box.top) / box.height) * 2 + 1,
      )
      raycaster.setFromCamera(ndc, latest.current.camera)
      return vesselAt(meshes, raycaster, latest.current.accept)
    }
    let press: { x: number; y: number } | null = null
    const onDown = (event: PointerEvent) => {
      press = event.isPrimary ? { x: event.clientX, y: event.clientY } : null
    }
    const onUp = (event: PointerEvent) => {
      const start = press
      press = null
      if (!start || !event.isPrimary) return
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_SLOP) return
      const mmsi = hit(event.clientX, event.clientY)
      if (mmsi !== null) latest.current.onPick(mmsi)
    }
    const onMove = (event: PointerEvent) => {
      pointer.current =
        event.pointerType === 'mouse' ? { clientX: event.clientX, clientY: event.clientY } : null
    }
    const onLeave = () => {
      pointer.current = null
      if (hovered.current !== null) {
        hovered.current = null
        element.style.cursor = ''
        latest.current.onHover(null)
      }
    }
    hoverFrame.current = () => {
      const at = pointer.current
      if (!at) return
      pointer.current = null
      const mmsi = hit(at.clientX, at.clientY)
      if (mmsi === hovered.current) return
      hovered.current = mmsi
      element.style.cursor = mmsi === null ? '' : 'pointer'
      latest.current.onHover(mmsi === null ? null : { mmsi, ...at })
    }
    element.addEventListener('pointerdown', onDown)
    element.addEventListener('pointerup', onUp)
    element.addEventListener('pointermove', onMove)
    element.addEventListener('pointerleave', onLeave)
    return () => {
      hoverFrame.current = null
      element.removeEventListener('pointerdown', onDown)
      element.removeEventListener('pointerup', onUp)
      element.removeEventListener('pointermove', onMove)
      element.removeEventListener('pointerleave', onLeave)
      element.style.cursor = ''
    }
  }, [element, raycaster, meshesRef])

  // The hover raycast runs at most once a frame, and only when the mouse has moved since.
  useFrame(() => hoverFrame.current?.())

  return null
}
