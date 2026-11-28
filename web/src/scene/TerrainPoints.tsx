'use client'

import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, type Vector3 } from 'three'
import type { Terrain } from '../terrain/terrain.ts'
import { beadMaterial, type CloseUpCrossfade } from './bead-material.ts'
import { sceneBox } from './space.ts'

/** The prototype's bead width: a touch wider than the spacing, so beads close up on flat land. */
const BEAD_WIDTH = 1.05

/**
 * One terrain file as one raw `THREE.Points` (ADR 0003): the buffers come straight from the
 * worker, and React never touches a point. `edgeFade` is how many metres it fades out over
 * towards its extent's edge; `fade` ties it to the Close-up crossfade.
 */
export function TerrainPoints({
  terrain,
  paper,
  edgeFade,
  fade,
}: {
  terrain: Terrain
  paper: Vector3
  edgeFade: number
  fade?: { as: 'reveal' | 'hide'; crossfade: CloseUpCrossfade }
}) {
  const { geometry, material } = useMemo(() => {
    const points = new BufferGeometry()
    points.setAttribute('position', new BufferAttribute(terrain.positions, 3))
    points.setAttribute('shade', new BufferAttribute(terrain.shade, 1))
    const { extent, origin, spacing } = terrain.header
    const edge = sceneBox(extent, origin)
    return {
      geometry: points,
      material: beadMaterial({ beadSize: spacing * BEAD_WIDTH, edge, edgeFade, paper, fade }),
    }
  }, [terrain, paper, edgeFade, fade])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
