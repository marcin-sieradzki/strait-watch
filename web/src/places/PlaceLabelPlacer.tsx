'use client'

import { toScene } from '@strait-watch/ais'
import { useFrame } from '@react-three/fiber'
import { useMemo, type RefObject } from 'react'
import { Vector3 } from 'three'
import { seaLevelPoint } from '../scene/space.ts'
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
  const points = useMemo(
    () =>
      PLACES.map(({ name, at }) => {
        const scene = toScene(at.x, at.y)
        return { name, point: seaLevelPoint(scene.x, scene.y) }
      }),
    [],
  )
  const projected = useMemo(() => new Vector3(), [])

  useFrame(({ camera, size }) => {
    for (const { name, point } of points) {
      const label = labelsRef.current.get(name)
      if (!label) continue
      projected.copy(point).project(camera)
      const onScreen =
        projected.z < 1 && Math.abs(projected.x) <= 1.05 && Math.abs(projected.y) <= 1.05
      label.style.visibility = onScreen ? 'visible' : 'hidden'
      if (!onScreen) continue
      const x = (projected.x * 0.5 + 0.5) * size.width
      const y = (-projected.y * 0.5 + 0.5) * size.height
      label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
    }
  })

  return null
}
