import { PerspectiveCamera } from 'three'
import type { VesselView } from '../glyph-placement.ts'

/**
 * A 28° lens 800 px tall, `height` metres straight above the scene origin, for tests. From 1 km
 * up it sees about 0.62 m a pixel, so every test Vessel is far longer than any minimum.
 */
export function testView(height = 1_000, minPixels = 0): VesselView {
  const camera = new PerspectiveCamera(28, 1, 1, 1e7)
  camera.position.set(0, height, 0)
  camera.updateMatrixWorld()
  return { camera, viewportHeight: 800, minPixels }
}
