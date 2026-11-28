'use client'

import { SCENE_ORIGIN, type LandShape } from '@strait-watch/ais'
import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry } from 'three'
import { COAST_GLOW, LAND, SEA } from '../scene/colours.ts'
import { glowMaterial, landMaterial } from '../scene/land-material.ts'
import { sceneBox } from '../scene/space.ts'
import { coastGlow, landPositions } from './land.ts'

/** The sea, then the land, drawn before everything standing on them. */
export const SEA_ORDER = -3
const LAND_ORDER = -2
/** The glow is see-through: first of those, under the Vessels' shadows (-1) and picked ring (-2). */
const GLOW_ORDER = -3

/**
 * One Land Shape file as a flat mesh on the sea, with a glow `glowWidth` metres wide along its
 * coast, both fading out over the last `edgeFade` metres towards the file's edge. Raw three
 * geometry (ADR 0003): React never touches a vertex.
 */
export function LandLayer({
  land,
  edgeFade,
  glowWidth,
  glowOpacity,
}: {
  land: LandShape
  edgeFade: number
  glowWidth: number
  glowOpacity: number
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
      fillMaterial: landMaterial({ edge, edgeFade, colour: LAND, sea: SEA }),
      glowMaterial: glowMaterial({
        edge,
        edgeFade,
        colour: COAST_GLOW,
        sea: SEA,
        opacity: glowOpacity,
      }),
    }
  }, [land, edgeFade, glowWidth, glowOpacity])

  useEffect(
    () => () => {
      parts.fill.dispose()
      parts.ribbons.dispose()
      parts.fillMaterial.dispose()
      parts.glowMaterial.dispose()
    },
    [parts],
  )

  return (
    <>
      <mesh
        geometry={parts.fill}
        material={parts.fillMaterial}
        renderOrder={LAND_ORDER}
        frustumCulled={false}
      />
      <mesh
        geometry={parts.ribbons}
        material={parts.glowMaterial}
        renderOrder={GLOW_ORDER}
        frustumCulled={false}
      />
    </>
  )
}
