import {
  MathUtils,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import type { PerspectiveCamera } from 'three'

/**
 * The prototype's bead shader (home-repo PR 5), in metres: each point is a sprite shaded as a
 * little sphere, with a soft highlight and a darker rim, sized in world units over view depth.
 * Its grey comes from the `shade` attribute, its size jitters by a hash of its position. Beads
 * fade into the paper with distance (the scene's fog) and towards the edge of their file.
 */
const vertexShader = /* glsl */ `
  attribute float shade;
  uniform float uScale;
  uniform float uSize;
  uniform vec4 uEdge;
  varying float vShade;
  varying float vDist;
  varying float vEdge;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDist = -mv.z;
    vShade = shade;
    vEdge = smoothstep(0.0, ${(22_000).toFixed(1)}, min(
      min(position.x - uEdge.x, uEdge.z - position.x),
      min(position.z - uEdge.y, uEdge.w - position.z)
    ));
    float size = 0.8 + 0.3 * hash(position.xz * 0.001);
    gl_PointSize = clamp(size * uSize * uScale / -mv.z, 1.0, 48.0);
    gl_Position = projectionMatrix * mv;
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uPaper;
  uniform float fogNear;
  uniform float fogFar;
  varying float vShade;
  varying float vDist;
  varying float vEdge;

  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    p.y = -p.y;
    float r2 = dot(p, p);
    if (r2 > 1.0) discard;
    vec3 n = vec3(p, sqrt(1.0 - r2));
    float light = 0.55 + 0.45 * max(dot(n, normalize(vec3(-0.45, 0.55, 0.7))), 0.0);
    float spec = pow(max(dot(n, normalize(vec3(-0.3, 0.45, 0.85))), 0.0), 18.0) * 0.35;
    vec3 c = vec3(vShade, vShade, vShade * 1.01) * light + spec;
    c *= mix(0.78, 1.0, smoothstep(1.0, 0.55, r2));
    gl_FragColor = vec4(mix(c, uPaper, max(smoothstep(fogNear, fogFar, vDist), 1.0 - vEdge)), 1.0);
  }
`

/**
 * A bead material for beads `beadSize` metres across, fading out towards the edges of `edge`
 * (minX, minZ, maxX, maxZ in scene space). `paper` is the page colour as sRGB 0–1, written to the
 * screen as is, like the shade.
 */
export function beadMaterial(beadSize: number, edge: Vector4, paper: Vector3): ShaderMaterial {
  const material = new ShaderMaterial({
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uScale: { value: 1 },
        uSize: { value: beadSize },
        uEdge: { value: edge },
        uPaper: { value: paper },
      },
    ]),
    vertexShader,
    fragmentShader,
    fog: true,
  })
  // Point sizes are in pixels, so they follow the drawing buffer's height and the lens.
  const buffer = new Vector2()
  material.onBeforeRender = (renderer, _scene, camera) => {
    const { fov } = camera as PerspectiveCamera
    material.uniforms.uScale!.value =
      renderer.getDrawingBufferSize(buffer).y / (2 * Math.tan(MathUtils.degToRad(fov / 2)))
  }
  return material
}
