'use client'

import { WATCH_AREA, toScene } from '@strait-watch/ais'
import { Canvas, useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import type { PerspectiveCamera } from 'three'
import { overviewCamera, placeCamera } from './overview-camera.ts'
import { seaLevelPoint } from './space.ts'

/** The prototype's paper and its matte shallow-sea grey (home-repo PR 5). */
const PAPER = '#eceeee'
const SEA = '#cccfd1'

const { minX, minY, maxX, maxY } = WATCH_AREA.utm
const centre = toScene((minX + maxX) / 2, (minY + maxY) / 2)
const SEA_CENTRE = seaLevelPoint(centre.x, centre.y).toArray()
/** The sea reaches well past the Watch Area, so its edge never shows. */
const SEA_SIZE: [number, number] = [(maxX - minX) * 4, (maxY - minY) * 4]

/** The 3D scene: for now the matte sea, framed on the Watch Area. Terrain arrives in #5. */
export function Scene({ className }: { className?: string }) {
  return (
    <Canvas className={className} dpr={[1, 2]} gl={{ antialias: true }} flat>
      <color attach="background" args={[PAPER]} />
      <OverviewFraming />
      <mesh position={SEA_CENTRE} rotation-x={-Math.PI / 2}>
        <planeGeometry args={SEA_SIZE} />
        <meshBasicMaterial color={SEA} />
      </mesh>
    </Canvas>
  )
}

/** Puts the camera on the Overview for the canvas's current aspect, and again on resize. */
function OverviewFraming() {
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const width = useThree((state) => state.size.width)
  const height = useThree((state) => state.size.height)

  useLayoutEffect(() => {
    if (width === 0 || height === 0) return
    placeCamera(camera, overviewCamera(width / height))
  }, [camera, width, height])

  return null
}
