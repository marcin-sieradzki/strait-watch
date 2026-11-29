'use client'

import { useFrame } from '@react-three/fiber'
import { useMemo, type RefObject } from 'react'
import { screenPoint } from '../scene/screen-anchor.ts'
import { scenePoint } from '../scene/space.ts'
import { PLACES } from './places.ts'

/**
 * Inside the canvas: keeps each place label (DOM, over the canvas) on its town, as the Strait
 * markers are kept on their Straits, hidden when the town is behind the camera or off screen.
 * Labels the view doesn't show are simply absent from `labelsRef`.
 */
export function PlaceLabelPlacer({
  labelsRef,
}: {
  labelsRef: RefObject<Map<string, HTMLElement>>
}) {
  const points = useMemo(() => PLACES.map(({ name, at }) => ({ name, point: scenePoint(at) })), [])
  const screen = useMemo(() => ({ x: 0, y: 0 }), [])

  useFrame(({ camera, size }) => {
    for (const { name, point } of points) {
      const label = labelsRef.current.get(name)
      if (!label) continue
      const at = screenPoint(point, camera, size, screen)
      label.style.visibility = at ? 'visible' : 'hidden'
      if (!at) continue
      const { x, y } = at
      label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
    }
  })

  return null
}
