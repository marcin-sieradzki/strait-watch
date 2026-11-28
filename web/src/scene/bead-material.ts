import {
  MathUtils,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import type { IUniform, PerspectiveCamera } from 'three'

/**
 * The prototype's bead shader (home-repo PR 5), in metres: each point is a sprite shaded as a
 * little sphere, with a soft highlight and a darker rim, sized in world units over view depth.
 * Its grey comes from the `shade` attribute, its size jitters by a hash of its position. Beads
 * fade into the paper with distance (the scene's fog), and towards the edge of their file they
 * fade, thin out and sink to the sea, so a file's straight edge never shows as a cliff.
 *
 * A Close-up fades in bead by bead over the Overview's flat land: `uReveal` is the share of its
 * beads drawn, picked by a hash of each bead's position.
 */
const vertexShader = /* glsl */ `
  attribute float shade;
  uniform float uScale;
  uniform float uSize;
  uniform vec4 uEdge;
  uniform float uEdgeFade;
  uniform float uReveal;
  varying float vShade;
  varying float vDist;
  varying float vEdge;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  void main() {
    // Kept small before the hash, so it stays well inside float precision on any GPU.
    float pick = hash(mod(position.xz, 997.0) * 0.1);
    // 1 inside the file, falling to 0 at the edge of its extent over uEdgeFade metres.
    float edge = uEdgeFade > 0.0 ? smoothstep(0.0, uEdgeFade, min(
      min(position.x - uEdge.x, uEdge.z - position.x),
      min(position.z - uEdge.y, uEdge.w - position.z)
    )) : 1.0;
    // Towards the edge the beads thin out, so the cut dissolves instead of reading as a block.
    if (pick >= uReveal || pick >= edge) {
      gl_PointSize = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    // ...and the land sinks to the sea, so the cut leaves no cliff.
    vec3 at = vec3(position.x, position.y * edge, position.z);
    vec4 mv = modelViewMatrix * vec4(at, 1.0);
    vDist = -mv.z;
    vShade = shade;
    vEdge = edge;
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
    float pale = max(smoothstep(fogNear, fogFar, vDist), 1.0 - vEdge);
    gl_FragColor = vec4(mix(c, uPaper, pale), 1.0);
  }
`

/**
 * How far a Close-up has faded in: one uniform its material shares with the camera rig, which
 * pushes the fog out as it rises.
 */
export class CloseUpCrossfade {
  /** Share of the Close-up drawn, 0–1. */
  readonly amount: IUniform<number> = { value: 0 }

  get value(): number {
    return this.amount.value
  }

  set(amount: number): void {
    this.amount.value = MathUtils.clamp(amount, 0, 1)
  }
}

/**
 * A bead material for beads `beadSize` metres across, fading out over the last `edgeFade` metres
 * towards the edges of `edge` (minX, minZ, maxX, maxZ in scene space; 0 for no fade). `paper` is
 * the colour beads fade into (the sea) as sRGB 0–1, written to the screen as is, like the shade.
 * A Close-up passes its `fade`.
 */
export function beadMaterial(options: {
  beadSize: number
  edge: Vector4
  edgeFade: number
  paper: Vector3
  fade?: CloseUpCrossfade
}): ShaderMaterial {
  const { beadSize, edge, edgeFade, paper, fade } = options
  const material = new ShaderMaterial({
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uScale: { value: 1 },
        uSize: { value: beadSize },
        uEdge: { value: edge },
        uEdgeFade: { value: edgeFade },
        uPaper: { value: paper },
        uReveal: { value: 1 },
      },
    ]),
    vertexShader,
    fragmentShader,
    fog: true,
  })
  // Shared, not merged: merging copies, and the rig must see the fade move.
  if (fade) material.uniforms.uReveal = fade.amount
  // Point sizes are in pixels, so they follow the drawing buffer's height and the lens.
  const buffer = new Vector2()
  material.onBeforeRender = (renderer, _scene, camera) => {
    const { fov } = camera as PerspectiveCamera
    material.uniforms.uScale!.value =
      renderer.getDrawingBufferSize(buffer).y / (2 * Math.tan(MathUtils.degToRad(fov / 2)))
  }
  return material
}
