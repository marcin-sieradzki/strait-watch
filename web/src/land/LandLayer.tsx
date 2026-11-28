'use client'

import { SCENE_ORIGIN, type LandShape } from '@strait-watch/ais'
import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, type IUniform, type Vector4 } from 'three'
import { COAST_GLOW, LAND, SEA } from '../scene/colours.ts'
import { RENDER_ORDER } from '../scene/render-order.ts'
import { glowMaterial, landMaterial } from '../scene/land-material.ts'
import { sceneBox } from '../scene/space.ts'
import { coastGlow, landPositions } from './land.ts'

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
      fillMaterial: landMaterial({ edge, edgeFade, colour: LAND, fade }),
      glowMaterial: glowMaterial({
        edge,
        edgeFade,
        colour: COAST_GLOW,
        opacity: glowOpacity,
        fade,
      }),
      patch: fade
        ? {
            geometry: rectangle(edge),
            material: landMaterial({ edge, edgeFade, colour: SEA, fade }),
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
          renderOrder={RENDER_ORDER.closeUpPatch}
          frustumCulled={false}
        />
      ) : null}
      <mesh
        geometry={parts.fill}
        material={parts.fillMaterial}
        renderOrder={fade ? RENDER_ORDER.closeUpLand : RENDER_ORDER.land}
        frustumCulled={false}
      />
      <mesh
        geometry={parts.ribbons}
        material={parts.glowMaterial}
        renderOrder={fade ? RENDER_ORDER.closeUpGlow : RENDER_ORDER.glow}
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
