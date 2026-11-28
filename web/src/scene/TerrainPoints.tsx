'use client'

import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Vector3, Vector4 } from 'three'
import type { Terrain } from '../terrain/terrain.ts'
import { beadMaterial } from './bead-material.ts'

/** The prototype's bead width: a touch wider than the spacing, so beads close up on flat land. */
const BEAD_WIDTH = 1.05

/**
 * One terrain file as one raw `THREE.Points` (ADR 0003): the buffers come straight from the
 * worker, and React never touches a point.
 */
export function TerrainPoints({ terrain, paper }: { terrain: Terrain; paper: Vector3 }) {
  const { geometry, material } = useMemo(() => {
    const points = new BufferGeometry()
    points.setAttribute('position', new BufferAttribute(terrain.positions, 3))
    points.setAttribute('shade', new BufferAttribute(terrain.shade, 1))
    const { extent, origin, spacing } = terrain.header
    const edge = new Vector4(
      extent.minX - origin.x,
      -(extent.maxY - origin.y),
      extent.maxX - origin.x,
      -(extent.minY - origin.y),
    )
    return { geometry: points, material: beadMaterial(spacing * BEAD_WIDTH, edge, paper) }
  }, [terrain, paper])

  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
