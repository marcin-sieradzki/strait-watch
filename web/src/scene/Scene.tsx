'use client'

import { WATCH_AREA, toScene } from '@strait-watch/ais'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Fog, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Terrain } from '../terrain/terrain.ts'
import { limitOrbit, stepOrbit } from './orbit.ts'
import { overviewCamera, placeCamera } from './overview-camera.ts'
import { seaLevelPoint } from './space.ts'
import { TerrainPoints } from './TerrainPoints.tsx'

/** The prototype's paper and its matte shallow-sea grey (home-repo PR 5). */
const PAPER = '#eceeee'
const PAPER_SRGB = new Vector3(0xec / 255, 0xee / 255, 0xee / 255)
const SEA = '#cccfd1'

const { minX, minY, maxX, maxY } = WATCH_AREA.utm
const centre = toScene((minX + maxX) / 2, (minY + maxY) / 2)
const SEA_CENTRE = seaLevelPoint(centre.x, centre.y).toArray()
/** The sea reaches far past the Watch Area, so its edge is lost in the fog from any allowed view. */
const SEA_SIZE: [number, number] = [(maxX - minX) * 20, (maxY - minY) * 20]

/** The 3D scene: the Overview's point cloud (once loaded) on a matte sea, under an orbit camera. */
export function Scene({ className, terrain }: { className?: string; terrain: Terrain | null }) {
  return (
    <Canvas className={className} dpr={[1, 2]} gl={{ antialias: true }} flat>
      <color attach="background" args={[PAPER]} />
      <fog attach="fog" args={[PAPER, 1, 2]} />
      <OverviewOrbit />
      <mesh position={SEA_CENTRE} rotation-x={-Math.PI / 2}>
        <planeGeometry args={SEA_SIZE} />
        <meshBasicMaterial color={SEA} />
      </mesh>
      {terrain ? <TerrainPoints terrain={terrain} paper={PAPER_SRGB} /> : null}
    </Canvas>
  )
}

/**
 * Starts the camera on the Overview, then lets the visitor orbit, pan and zoom within the limits
 * (orbit.ts). Fog and clipping planes follow the camera's distance, as in the prototype.
 */
function OverviewOrbit() {
  const camera = useThree((state) => state.camera)
  const element = useThree((state) => state.gl.domElement)
  const orbit = useRef<OrbitControls | null>(null)
  const aspect = useRef(0)

  useEffect(() => {
    const controls = new OrbitControls(camera, element)
    orbit.current = controls
    aspect.current = 0
    return () => {
      controls.dispose()
      orbit.current = null
    }
  }, [camera, element])

  useFrame(({ scene, size }) => {
    const controls = orbit.current
    if (!controls || size.width === 0 || size.height === 0) return
    const view = controls.object as PerspectiveCamera
    // Frame the Overview once the canvas has a size; after that a resize only moves the limits.
    if (aspect.current !== size.width / size.height) {
      if (aspect.current === 0) {
        const overview = overviewCamera(size.width / size.height)
        placeCamera(view, overview)
        controls.target.set(...overview.target)
      }
      aspect.current = size.width / size.height
      limitOrbit(controls, aspect.current)
    }
    stepOrbit(controls)
    const distance = view.position.distanceTo(controls.target)
    if (scene.fog instanceof Fog) {
      scene.fog.near = distance
      scene.fog.far = distance * 4.5
    }
    view.near = Math.max(10, distance * 0.01)
    view.far = distance * 12 + 50_000
    view.updateProjectionMatrix()
  })

  return null
}
