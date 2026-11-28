'use client'

import {
  STRAITS,
  WATCH_AREA,
  straitById,
  toScene,
  type LandShape,
  type Mmsi,
  type StraitId,
} from '@strait-watch/ais'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { Color, Fog, Vector3 } from 'three'
import type { InstancedMesh, PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { VesselStore } from '../feed/vessel-store.ts'
import { LandLayer, SEA_ORDER } from '../land/LandLayer.tsx'
import { PlaceLabelPlacer } from '../places/PlaceLabelPlacer.tsx'
import type { Terrain } from '../terrain/terrain.ts'
import { drawnAt } from '../picking/vessel-at.ts'
import { VesselPicking, type VesselHover } from '../picking/VesselPicking.tsx'
import {
  LEAVE_ZOOM,
  pickedVessel,
  viewedStrait,
  type ViewEvent,
  type ViewState,
} from '../view/view.ts'
import { PickedHighlight } from '../vessels/PickedHighlight.tsx'
import { OVERVIEW_MIN_PIXELS } from '../vessels/vessel-meshes.ts'
import { VesselLayer } from '../vessels/VesselLayer.tsx'
import { CloseUpCrossfade } from './bead-material.ts'
import {
  closeUpPose,
  flightAt,
  overviewPose,
  planFlight,
  poseOf,
  positionOf,
  type Flight,
} from './flight.ts'
import { followAim, followShift } from './follow.ts'
import { limitCloseUpOrbit, limitOrbit, stepOrbit } from './orbit.ts'
import { overviewCamera, placeCamera } from './overview-camera.ts'
import { SEA } from './colours.ts'
import { seaLevelPoint } from './space.ts'
import { TerrainPoints } from './TerrainPoints.tsx'

/** The sea as the bead shader takes it. */
const SEA_SRGB = new Vector3(...new Color(SEA).convertLinearToSRGB().toArray())

const { minX, minY, maxX, maxY } = WATCH_AREA.utm
const centre = toScene((minX + maxX) / 2, (minY + maxY) / 2)
const SEA_CENTRE = seaLevelPoint(centre.x, centre.y).toArray()
/** The sea reaches far past the Watch Area, so its edge is lost in the fog from any allowed view. */
const SEA_SIZE: [number, number] = [(maxX - minX) * 20, (maxY - minY) * 20]

/** The Overview's land fades out over its last 22 km, as in the prototype; a Close-up's over 2 km. */
const OVERVIEW_EDGE_FADE = 22_000
/** The Overview's coast glow: 1.5 km out to sea, a few pixels from the Overview's distance. */
const OVERVIEW_GLOW_WIDTH = 1_500
const OVERVIEW_GLOW_OPACITY = 0.35
const CLOSE_UP_EDGE_FADE = 2_000
/** Seconds for a Close-up to fade in once the camera has arrived, and out as it leaves. */
const FADE_IN_SECONDS = 1.2
const FADE_OUT_SECONDS = 0.5
/** In a Close-up Vessels draw at true length (or their class's default), however small on screen,
 * all but the picked one (PICKED_MIN_PIXELS). */
const CLOSE_UP_MIN_PIXELS = 0

export type SceneProps = {
  className?: string
  /** The Overview's land, once loaded; the sea alone without it. */
  land: LandShape | null
  /** The Close-up of the Strait being entered, shown or left, once loaded. */
  closeUp: Terrain | null
  view: ViewState
  /** Reports the camera's arrivals and zooming out of a Close-up to the view state machine. */
  onViewEvent: (event: ViewEvent) => void
  reducedMotion: boolean
  /** The veil a reduced-motion flight fades the screen to. */
  veilRef: RefObject<HTMLElement | null>
  /** The Overview's Strait markers, which the scene keeps over their Straits. */
  markersRef: RefObject<Map<StraitId, HTMLElement>>
  /** The place labels the view shows, by name, which the scene keeps over their towns. */
  placesRef: RefObject<Map<string, HTMLElement>>
  /** The Vessels to draw, read each frame. */
  vessels: VesselStore
  /** A click or tap on a Vessel, by MMSI: the stage's `pickVessel`. */
  onPickVessel: (mmsi: Mmsi) => void
  /** The Vessel under the mouse, or null off every Vessel. */
  onHoverVessel: (hover: VesselHover | null) => void
  /** The Vessel Card beside the scene (null when it is a bottom sheet): the follow keeps the
   * picked Vessel centred in the part of the canvas it leaves uncovered. */
  coverRef?: RefObject<HTMLElement | null> | null
}

/**
 * The 3D scene: the Overview's flat land (once loaded) on a dark sea that fades into mist, the
 * Close-up being viewed fading in over it, the Vessels, and the camera rig that orbits and flies.
 */
export function Scene({
  className,
  land,
  closeUp,
  view,
  onViewEvent,
  reducedMotion,
  veilRef,
  markersRef,
  placesRef,
  vessels,
  onPickVessel,
  onHoverVessel,
  coverRef = null,
}: SceneProps) {
  const meshes = useRef<readonly InstancedMesh[] | null>(null)
  // Removed Vessels stay drawn while they fade out; only those the store still holds can be picked.
  const pickable = useCallback((mmsi: Mmsi) => vessels.get(mmsi) !== undefined, [vessels])
  const picked = pickedVessel(view)
  const crossfade = useMemo(() => new CloseUpCrossfade(), [])

  return (
    <Canvas className={className} dpr={[1, 2]} gl={{ antialias: true }} flat>
      <color attach="background" args={[SEA]} />
      <fog attach="fog" args={[SEA, 1, 2]} />
      <CameraRig
        view={view}
        onViewEvent={onViewEvent}
        reducedMotion={reducedMotion}
        veilRef={veilRef}
        crossfade={crossfade}
        meshesRef={meshes}
        coverRef={coverRef}
      />
      <StraitMarkers markersRef={markersRef} />
      <PlaceLabelPlacer labelsRef={placesRef} />
      <mesh position={SEA_CENTRE} rotation-x={-Math.PI / 2} renderOrder={SEA_ORDER}>
        <planeGeometry args={SEA_SIZE} />
        <meshBasicMaterial color={SEA} depthTest={false} depthWrite={false} />
      </mesh>
      {land ? (
        <LandLayer
          land={land}
          edgeFade={OVERVIEW_EDGE_FADE}
          glowWidth={OVERVIEW_GLOW_WIDTH}
          glowOpacity={OVERVIEW_GLOW_OPACITY}
        />
      ) : null}
      {closeUp ? (
        <CloseUpPoints
          // A new Close-up starts its fade from nothing.
          key={viewedStrait(view)}
          terrain={closeUp}
          shown={view.kind === 'closeUp'}
          reducedMotion={reducedMotion}
          crossfade={crossfade}
        />
      ) : null}
      <VesselLayer
        store={vessels}
        minPixels={view.kind === 'closeUp' ? CLOSE_UP_MIN_PIXELS : OVERVIEW_MIN_PIXELS}
        picked={picked}
        meshesRef={meshes}
      />
      <PickedHighlight meshesRef={meshes} picked={picked} />
      <VesselPicking
        meshesRef={meshes}
        accept={pickable}
        onPick={onPickVessel}
        onHover={onHoverVessel}
      />
    </Canvas>
  )
}

/**
 * A Close-up's point cloud. It fades in over the Overview's flat land, bead by bead, once the
 * camera has arrived; it fades out as the camera leaves.
 */
function CloseUpPoints({
  terrain,
  shown,
  reducedMotion,
  crossfade,
}: {
  terrain: Terrain
  shown: boolean
  reducedMotion: boolean
  crossfade: CloseUpCrossfade
}) {
  useEffect(() => {
    crossfade.set(0)
    return () => crossfade.set(0)
  }, [crossfade])

  useFrame((_state, delta) => {
    const seconds = shown ? FADE_IN_SECONDS * (reducedMotion ? 0.25 : 1) : FADE_OUT_SECONDS
    const step = Math.min(delta, 0.05) / seconds
    crossfade.set(crossfade.value + (shown ? step : -step))
  })

  return (
    <TerrainPoints
      terrain={terrain}
      paper={SEA_SRGB}
      edgeFade={CLOSE_UP_EDGE_FADE}
      fade={crossfade}
    />
  )
}

/**
 * Starts the camera on the Overview and lets the visitor orbit, pan and zoom within the limits of
 * the view (orbit.ts). When the view starts a flight it flies the camera (flight.ts) with orbiting
 * off, and reports `arrive` on landing; in a Close-up it reports `zoom` once the camera has pulled
 * out past the distance that leaves it. Outside a flight it softly follows the picked Vessel's
 * glyph (follow.ts), after a flight into a Close-up too, centring it in the canvas the Vessel Card
 * leaves uncovered. Fog and clipping planes follow the camera's distance, as in the prototype.
 */
function CameraRig({
  view,
  onViewEvent,
  reducedMotion,
  veilRef,
  crossfade,
  meshesRef,
  coverRef,
}: {
  view: ViewState
  onViewEvent: (event: ViewEvent) => void
  reducedMotion: boolean
  veilRef: RefObject<HTMLElement | null>
  crossfade: CloseUpCrossfade
  meshesRef: RefObject<readonly InstancedMesh[] | null>
  coverRef: RefObject<HTMLElement | null> | null
}) {
  const followed = useMemo(
    () => ({ at: new Vector3(), aim: new Vector3(), shift: new Vector3() }),
    [],
  )
  const camera = useThree((state) => state.camera)
  const element = useThree((state) => state.gl.domElement)
  const orbit = useRef<OrbitControls | null>(null)
  const aspect = useRef(0)
  const flight = useRef<{ plan: Flight; elapsed: number } | null>(null)
  const flightWanted = useRef(false)
  const zoomReported = useRef(false)
  const latest = useRef({ view, onViewEvent, reducedMotion })
  const framing = useRef<{ strait: StraitId; viewAspect: number; distance: number } | null>(null)
  /** How far the camera stands when it frames this Strait's Close-up, worked out once per view size. */
  const framed = (strait: StraitId, viewAspect: number) => {
    const last = framing.current
    if (last?.strait === strait && last.viewAspect === viewAspect) return last.distance
    const { distance } = closeUpPose(straitById(strait), viewAspect)
    framing.current = { strait, viewAspect, distance }
    return distance
  }

  useEffect(() => {
    const controls = new OrbitControls(camera, element)
    orbit.current = controls
    aspect.current = 0
    return () => {
      controls.dispose()
      orbit.current = null
    }
  }, [camera, element])

  useEffect(() => {
    latest.current = { view, onViewEvent, reducedMotion }
  }, [view, onViewEvent, reducedMotion])

  useEffect(() => {
    zoomReported.current = false
    flightWanted.current = view.kind === 'flyingToStrait' || view.kind === 'flyingBack'
  }, [view])

  useFrame(({ scene, size }, delta) => {
    const controls = orbit.current
    if (!controls || size.width === 0 || size.height === 0) return
    const lens = controls.object as PerspectiveCamera
    const now = latest.current
    const viewAspect = size.width / size.height
    // Frame the Overview once the canvas has a size; after that a resize only moves the limits.
    if (aspect.current !== viewAspect) {
      if (aspect.current === 0) {
        const overview = overviewCamera(viewAspect)
        placeCamera(lens, overview)
        controls.target.set(...overview.target)
      }
      aspect.current = viewAspect
      if (now.view.kind === 'closeUp')
        limitCloseUpOrbit(controls, framed(now.view.strait, viewAspect))
      else limitOrbit(controls, viewAspect)
    }

    if (flightWanted.current) {
      flightWanted.current = false
      const goal =
        now.view.kind === 'flyingToStrait'
          ? closeUpPose(straitById(now.view.strait), viewAspect)
          : overviewPose(viewAspect)
      const from = poseOf(lens.position, controls.target)
      flight.current = { plan: planFlight(from, goal, now.reducedMotion), elapsed: 0 }
      controls.enabled = false
    }

    const current = flight.current
    if (current) {
      current.elapsed += Math.min(delta, 0.05)
      const { pose, veil: cover, done } = flightAt(current.plan, current.elapsed)
      controls.target.copy(pose.target)
      positionOf(pose, lens.position)
      lens.lookAt(pose.target)
      if (veilRef.current) veilRef.current.style.opacity = String(cover)
      if (done) {
        flight.current = null
        controls.enabled = true
        if (now.view.kind === 'flyingToStrait')
          limitCloseUpOrbit(controls, framed(now.view.strait, viewAspect))
        else limitOrbit(controls, viewAspect)
        controls.update()
        now.onViewEvent({ type: 'arrive' })
      }
    } else {
      const picked = pickedVessel(now.view)
      const meshes = meshesRef.current
      if (picked !== null && meshes && drawnAt(meshes, picked, followed.at) !== null) {
        const { aim, shift } = followed
        followAim(followed.at, lens, coveredRight(element, coverRef?.current ?? null), size, aim)
        followShift(controls.target, aim, delta, shift)
        controls.target.add(shift)
        lens.position.add(shift)
      }
      const strait = now.view.kind === 'closeUp' ? straitById(now.view.strait) : null
      stepOrbit(controls, strait?.extent)
      if (strait && !zoomReported.current) {
        const outBy = lens.position.distanceTo(controls.target) / framed(strait.id, viewAspect)
        if (outBy > LEAVE_ZOOM) {
          zoomReported.current = true
          now.onViewEvent({ type: 'zoom', outBy })
        }
      }
    }

    const distance = lens.position.distanceTo(controls.target)
    // The far map fades into the sea's mist. Closer in, the prototype pushed the fog out: it
    // lerps there as the Close-up fades in.
    const close = crossfade.value
    if (scene.fog instanceof Fog) {
      scene.fog.near = distance * (0.9 + 0.7 * close)
      scene.fog.far = distance * (2.2 + 4.8 * close)
    }
    lens.near = Math.max(10, distance * 0.01)
    lens.far = distance * 12 + 50_000
    lens.updateProjectionMatrix()
  })

  return null
}

/** How many CSS px of the canvas's right side `cover` hides (0 with none). */
function coveredRight(canvas: HTMLElement, cover: HTMLElement | null): number {
  if (!cover) return 0
  const canvasBox = canvas.getBoundingClientRect()
  const coverBox = cover.getBoundingClientRect()
  return Math.min(Math.max(canvasBox.right - coverBox.left, 0), canvasBox.width / 2)
}

/**
 * Keeps each Strait marker (DOM, over the canvas) on its Strait's centre, hidden when that centre
 * is behind the camera or off screen.
 */
function StraitMarkers({ markersRef }: { markersRef: RefObject<Map<StraitId, HTMLElement>> }) {
  const points = useMemo(
    () =>
      STRAITS.map((strait) => {
        const at = toScene(strait.centre.x, strait.centre.y)
        return { id: strait.id, point: seaLevelPoint(at.x, at.y) }
      }),
    [],
  )
  const projected = useMemo(() => new Vector3(), [])

  useFrame(({ camera, size }) => {
    for (const { id, point } of points) {
      const marker = markersRef.current.get(id)
      if (!marker) continue
      projected.copy(point).project(camera)
      const onScreen =
        projected.z < 1 && Math.abs(projected.x) <= 1.05 && Math.abs(projected.y) <= 1.05
      marker.style.visibility = onScreen ? 'visible' : 'hidden'
      if (!onScreen) continue
      const x = (projected.x * 0.5 + 0.5) * size.width
      const y = (-projected.y * 0.5 + 0.5) * size.height
      marker.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
    }
  })

  return null
}
