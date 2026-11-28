'use client'

import { SCENE_ORIGIN, type LandShape } from '@strait-watch/ais'
import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, type IUniform, type Vector4 } from 'three'
import { COAST_GLOW, LAND, SEA } from '../scene/colours.ts'
import { glowMaterial, landMaterial } from '../scene/land-material.ts'
import { sceneBox } from '../scene/space.ts'
import { coastGlow, landPositions } from './land.ts'

/** The sea, then the land, drawn before everything standing on them. */
export const SEA_ORDER = -3
const LAND_ORDER = -2
/** The glow is see-through: first of those, under the Vessels' shadows (-1) and picked ring (-2). */
const GLOW_ORDER = -3
/** A Close-up's land is see-through too: over the Overview's glow, under the ring and shadows. */
const CLOSE_UP_PATCH_ORDER = -2.9
const CLOSE_UP_LAND_ORDER = -2.8
const CLOSE_UP_GLOW_ORDER = -2.7

/**
 * One Land Shape file as a flat mesh on the sea, with a glow `glowWidth` metres wide along its
 * coast, both fading out over the last `edgeFade` metres towards the file's edge. Raw three
 * geometry (ADR 0003): React never touches a vertex.
 *
 * A Close-up passes its `fade` (0–1): its land then lies over the Overview's, on a patch of sea
 * that covers the Overview's coarser coast across its extent, all drawn at that share, so the fine
 * coast takes the coarse one's place without a jump.
 */
export function LandLayer({
  land,
  edgeFade,
  glowWidth,
  glowOpacity,
  fade,
}: {
  land: LandShape
  edgeFade: number
  glowWidth: number
  glowOpacity: number
  fade?: IUniform<number>
}) {
  const parts = useMemo(() => {
    const edge = sceneBox(land.header.extent, SCENE_ORIGIN)
    const fill = new BufferGeometry()
    fill.setAttribute('position', new BufferAttribute(landPositions(land), 3))
    fill.setIndex(new BufferAttribute(land.triangles, 1))
    const glow = coastGlow(land, glowWidth)
    const ribbons = new BufferGeometry()
    ribbons.setAttribute('position', new BufferAttribute(glow.positions, 3))
    ribbons.setAttribute('strength', new BufferAttribute(glow.strength, 1))
    return {
      fill,
      ribbons,
      fillMaterial: landMaterial({ edge, edgeFade, colour: LAND, sea: SEA, fade }),
      glowMaterial: glowMaterial({
        edge,
        edgeFade,
        colour: COAST_GLOW,
        sea: SEA,
        opacity: glowOpacity,
        fade,
      }),
      patch: fade
        ? {
            geometry: rectangle(edge),
            material: landMaterial({ edge, edgeFade, colour: SEA, sea: SEA, fade }),
          }
        : null,
    }
  }, [land, edgeFade, glowWidth, glowOpacity, fade])

  useEffect(
    () => () => {
      parts.fill.dispose()
      parts.ribbons.dispose()
      parts.fillMaterial.dispose()
      parts.glowMaterial.dispose()
      parts.patch?.geometry.dispose()
      parts.patch?.material.dispose()
    },
    [parts],
  )

  return (
    <>
      {parts.patch ? (
        <mesh
          geometry={parts.patch.geometry}
          material={parts.patch.material}
          renderOrder={CLOSE_UP_PATCH_ORDER}
          frustumCulled={false}
        />
      ) : null}
      <mesh
        geometry={parts.fill}
        material={parts.fillMaterial}
        renderOrder={fade ? CLOSE_UP_LAND_ORDER : LAND_ORDER}
        frustumCulled={false}
      />
      <mesh
        geometry={parts.ribbons}
        material={parts.glowMaterial}
        renderOrder={fade ? CLOSE_UP_GLOW_ORDER : GLOW_ORDER}
        frustumCulled={false}
      />
    </>
  )
}

/** A flat rectangle on the sea over `edge` (scene space minX, minZ, maxX, maxZ). */
function rectangle(edge: Vector4): BufferGeometry {
  const { x: minX, y: minZ, z: maxX, w: maxZ } = edge
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new BufferAttribute(
      Float32Array.of(minX, 0, minZ, maxX, 0, minZ, maxX, 0, maxZ, minX, 0, maxZ),
      3,
    ),
  )
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}
