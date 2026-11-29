'use client'

import type { LandShape } from '@strait-watch/ais'
import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, type IUniform, type Vector4 } from 'three'
import type { MapPalette } from '../scene/colours.ts'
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
  palette,
}: {
  land: LandShape
  edgeFade: number
  glowWidth: number
  glowOpacity: number
  fade?: IUniform<number>
  /** The theme's map colours; a new palette builds new materials. */
  palette: MapPalette
}) {
  const shapes = useMemo(() => {
    const fill = new BufferGeometry()
    fill.setAttribute('position', new BufferAttribute(landPositions(land), 3))
    fill.setIndex(new BufferAttribute(land.triangles, 1))
    const glow = coastGlow(land, glowWidth)
    const ribbons = new BufferGeometry()
    ribbons.setAttribute('position', new BufferAttribute(glow.positions, 3))
    ribbons.setAttribute('strength', new BufferAttribute(glow.strength, 1))
    const edge = sceneBox(land.header.extent)
    return { edge, fill, ribbons, patch: fade ? rectangle(edge) : null }
  }, [land, glowWidth, fade])

  // Apart from the shapes, so switching the theme builds only new materials.
  const materials = useMemo(() => {
    const { edge } = shapes
    const { sea } = palette
    return {
      fill: landMaterial({ edge, edgeFade, colour: palette.land, sea, fade }),
      glow: glowMaterial({
        edge,
        edgeFade,
        colour: palette.coastGlow,
        sea,
        opacity: glowOpacity,
        fade,
      }),
      patch: fade ? landMaterial({ edge, edgeFade, colour: sea, sea, fade }) : null,
    }
  }, [shapes, edgeFade, glowOpacity, fade, palette])

  useEffect(
    () => () => {
      shapes.fill.dispose()
      shapes.ribbons.dispose()
      shapes.patch?.dispose()
    },
    [shapes],
  )
  useEffect(
    () => () => {
      materials.fill.dispose()
      materials.glow.dispose()
      materials.patch?.dispose()
    },
    [materials],
  )

  return (
    <>
      {shapes.patch && materials.patch ? (
        <mesh
          geometry={shapes.patch}
          material={materials.patch}
          renderOrder={RENDER_ORDER.closeUpPatch}
          frustumCulled={false}
        />
      ) : null}
      <mesh
        geometry={shapes.fill}
        material={materials.fill}
        renderOrder={fade ? RENDER_ORDER.closeUpLand : RENDER_ORDER.land}
        frustumCulled={false}
      />
      <mesh
        geometry={shapes.ribbons}
        material={materials.glow}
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
