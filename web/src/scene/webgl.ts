/**
 * Whether this browser can draw the scene: a fresh canvas gives a WebGL 2 or WebGL 1 context.
 * The context is let go at once, so it doesn't count against the browser's limit.
 */
export function hasWebGL(canvas: HTMLCanvasElement = document.createElement('canvas')): boolean {
  try {
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}
