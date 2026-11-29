'use client'

import {
  STRAITS,
  WATCH_AREA,
  boxCentre,
  straitById,
  type LandShape,
  type Mmsi,
  type StraitId,
} from '@strait-watch/ais'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { Fog, Vector3 } from 'three'
import type { InstancedMesh, PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { VesselStore } from '../feed/vessel-store.ts'
import { LandLayer } from '../land/LandLayer.tsx'
import { CloseUpFade } from '../land/fade.ts'
import { overviewEdgeFade } from '../land/land.ts'
import { PlaceLabelPlacer } from '../places/PlaceLabelPlacer.tsx'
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
import { CLOSE_UP_MIN_PIXELS, OVERVIEW_MIN_PIXELS } from '../vessels/vessel-meshes.ts'
import { VesselLayer } from '../vessels/VesselLayer.tsx'
import {
  closeUpPose,
  flightAt,
  overviewPose,
  planFlight,
  poseOf,
  positionOf,
  type Flight,
} from './flight.ts'
import { centreInFree } from './frame.ts'
import { followAim, followShift } from './follow.ts'
import { limitCloseUpOrbit, limitOrbit, stepOrbit } from './orbit.ts'
import { overviewCamera, placeCamera } from './overview-camera.ts'
import type { MapPalette } from './colours.ts'
import { RENDER_ORDER } from './render-order.ts'
import { screenPoint } from './screen-anchor.ts'
import { scenePoint } from './space.ts'

const { minX, minY, maxX, maxY } = WATCH_AREA.utm
const SEA_CENTRE = scenePoint(boxCentre(WATCH_AREA.utm)).toArray()
/** The sea reaches far past the Watch Area, so its edge is lost in the fog from any allowed view. */
const SEA_SIZE: [number, number] = [(maxX - minX) * 20, (maxY - minY) * 20]

/** The Overview's coast glow: 1.5 km out to sea, a few pixels from the Overview's distance. */
const OVERVIEW_GLOW_WIDTH = 1_500
const OVERVIEW_GLOW_OPACITY = 0.35
/** A Close-up's land fades out over its last 2 km; the Overview's over its margin (land.ts). */
const CLOSE_UP_EDGE_FADE = 2_000
/** A Close-up's glow: 120 m, a few pixels from its framing distance; brighter on its finer coast. */
const CLOSE_UP_GLOW_WIDTH = 120
const CLOSE_UP_GLOW_OPACITY = 0.45

export type SceneProps = {
  className?: string
  /** The theme's map colours: the sea, land, coast glow and wakes. */
  palette: MapPalette
  /** The Overview's land, once loaded; the sea alone without it. */
  land: LandShape | null
  /** The land of the Strait being entered, shown or left, once loaded; the Overview's alone without it. */
  closeUp: LandShape | null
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
  /** The Vessel table beside the scene (null where there is none): the Overview is framed in the
   * part of the canvas it leaves uncovered, so nothing on the map sits under it. */
  overviewCoverRef?: RefObject<HTMLElement | null> | null
}

/**
 * The 3D scene: the Overview's flat land (once loaded) on the theme's sea that fades into mist, the
 * Close-up being viewed fading in over it, the Vessels, and the camera rig that orbits and flies.
 */
export function Scene({
  className,
  palette,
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
  overviewCoverRef = null,
}: SceneProps) {
  const meshes = useRef<readonly InstancedMesh[] | null>(null)
  // Removed Vessels stay drawn while they fade out; only those the store still holds can be picked.
  const pickable = useCallback((mmsi: Mmsi) => vessels.get(mmsi) !== undefined, [vessels])
  const picked = pickedVessel(view)
  const closeUpFade = useMemo(() => new CloseUpFade(), [])

  return (
    <Canvas className={className} dpr={[1, 2]} gl={{ antialias: true }} flat>
      <color attach="background" args={[palette.sea]} />
      <fog attach="fog" args={[palette.sea, 1, 2]} />
      <CameraRig
        view={view}
        onViewEvent={onViewEvent}
        reducedMotion={reducedMotion}
        veilRef={veilRef}
        closeUpFade={closeUpFade}
        meshesRef={meshes}
        coverRef={coverRef}
        overviewCoverRef={overviewCoverRef}
      />
      <StraitMarkers markersRef={markersRef} />
      <PlaceLabelPlacer labelsRef={placesRef} />
      <mesh position={SEA_CENTRE} rotation-x={-Math.PI / 2} renderOrder={RENDER_ORDER.sea}>
        <planeGeometry args={SEA_SIZE} />
        <meshBasicMaterial color={palette.sea} depthTest={false} depthWrite={false} />
      </mesh>
      {land ? (
        <LandLayer
          land={land}
          edgeFade={overviewEdgeFade(land.header.extent)}
          glowWidth={OVERVIEW_GLOW_WIDTH}
          glowOpacity={OVERVIEW_GLOW_OPACITY}
          palette={palette}
        />
      ) : null}
      {closeUp ? (
        <CloseUpLand
          // A new Close-up starts its fade from nothing.
          key={viewedStrait(view)}
          land={closeUp}
          shown={view.kind === 'closeUp'}
          reducedMotion={reducedMotion}
          fade={closeUpFade}
          palette={palette}
        />
      ) : null}
      <VesselLayer
        store={vessels}
        minPixels={view.kind === 'closeUp' ? CLOSE_UP_MIN_PIXELS : OVERVIEW_MIN_PIXELS}
        picked={picked}
        meshesRef={meshes}
        wakeColour={palette.wake}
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
 * A Close-up's fine land. It fades in over the Overview's once the camera has arrived, and out as
 * the camera leaves (fade.ts).
 */
function CloseUpLand({
  land,
  shown,
  reducedMotion,
  fade,
  palette,
}: {
  land: LandShape
  shown: boolean
  reducedMotion: boolean
  fade: CloseUpFade
  palette: MapPalette
}) {
  useEffect(() => {
    fade.reset()
    return () => fade.reset()
  }, [fade])

  useFrame((_state, delta) => fade.step(delta, { shown, reducedMotion }))

  return (
    <LandLayer
      land={land}
      edgeFade={CLOSE_UP_EDGE_FADE}
      glowWidth={CLOSE_UP_GLOW_WIDTH}
      glowOpacity={CLOSE_UP_GLOW_OPACITY}
      fade={fade.uniform}
      palette={palette}
    />
  )
}

/**
 * Starts the camera on the Overview, framed in the canvas the Vessel table leaves uncovered with the
 * lens shifted there (centreInFree) while the table shows, and lets the visitor orbit, pan and zoom within the limits of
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
  closeUpFade,
  meshesRef,
  coverRef,
  overviewCoverRef,
}: {
  view: ViewState
  onViewEvent: (event: ViewEvent) => void
  reducedMotion: boolean
  veilRef: RefObject<HTMLElement | null>
  closeUpFade: CloseUpFade
  meshesRef: RefObject<readonly InstancedMesh[] | null>
  coverRef: RefObject<HTMLElement | null> | null
  overviewCoverRef: RefObject<HTMLElement | null> | null
}) {
  const followed = useMemo(
    () => ({ at: new Vector3(), aim: new Vector3(), shift: new Vector3() }),
    [],
  )
  const camera = useThree((state) => state.camera)
  const element = useThree((state) => state.gl.domElement)
  const orbit = useRef<OrbitControls | null>(null)
  const aspect = useRef(0)
  /** The lens's shift beside the Vessel table, as a share of the canvas's width (centreInFree). */
  const lensShift = useRef(0)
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
    /** The share of the canvas's width the Vessel table hides, which the view centres beside. */
    const tableCovers = coveredRight(element, overviewCoverRef?.current ?? null) / size.width
    // Frame the Overview once the canvas has a size; after that a resize only moves the limits.
    // The lens centres the view beside the table, easing over when the table comes or goes (a
    // Card replaces it), straight there on the first frame.
    lensShift.current =
      aspect.current === 0
        ? tableCovers
        : lensShift.current + (tableCovers - lensShift.current) * (1 - Math.exp(-delta * 6))
    if (Math.abs(lensShift.current - tableCovers) < 1e-4) lensShift.current = tableCovers
    centreInFree(lens, lensShift.current)
    if (aspect.current !== viewAspect) {
      if (aspect.current === 0) {
        const overview = overviewCamera(viewAspect, tableCovers)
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
          : overviewPose(viewAspect, tableCovers)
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
    const close = closeUpFade.value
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
    () => STRAITS.map((strait) => ({ id: strait.id, point: scenePoint(strait.centre) })),
    [],
  )
  const screen = useMemo(() => ({ x: 0, y: 0 }), [])

  useFrame(({ camera, size }) => {
    for (const { id, point } of points) {
      const marker = markersRef.current.get(id)
      if (!marker) continue
      const at = screenPoint(point, camera, size, screen)
      marker.style.visibility = at ? 'visible' : 'hidden'
      if (!at) continue
      const { x, y } = at
      marker.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
    }
  })

  return null
}
