import { Color, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, type Vector4 } from 'three'

/**
 * The flat land's materials. Colours are sRGB 0–1 and written to the screen as is (the canvas is
 * `flat`), like the beads'. Both fade into the sea with the scene's fog, and towards the edge of
 * their file over `edgeFade` metres, so the straight cut at the file's extent never shows.
 */
const edgeChunk = /* glsl */ `
  uniform vec4 uEdge;
  uniform float uEdgeFade;
  uniform vec3 uSea;
  uniform float fogNear;
  uniform float fogFar;
  varying vec2 vGround;
  varying float vDist;

  // 1 inside the file, falling to 0 at the edge of its extent over uEdgeFade metres.
  float inside() {
    return uEdgeFade > 0.0 ? smoothstep(0.0, uEdgeFade, min(
      min(vGround.x - uEdge.x, uEdge.z - vGround.x),
      min(vGround.y - uEdge.y, uEdge.w - vGround.y)
    )) : 1.0;
  }

  vec3 intoSea(vec3 colour) {
    float sea = max(smoothstep(fogNear, fogFar, vDist), 1.0 - inside());
    return mix(colour, uSea, sea);
  }
`

const vertexShader = /* glsl */ `
  attribute float strength;
  varying vec2 vGround;
  varying float vDist;
  varying float vStrength;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vGround = position.xz;
    vDist = -mv.z;
    vStrength = strength;
    gl_Position = projectionMatrix * mv;
  }
`

const landFragment = /* glsl */ `
  uniform vec3 uColour;
  ${edgeChunk}

  void main() {
    gl_FragColor = vec4(intoSea(uColour), 1.0);
  }
`

const glowFragment = /* glsl */ `
  uniform vec3 uColour;
  uniform float uOpacity;
  varying float vStrength;
  ${edgeChunk}

  void main() {
    // Strongest on the coast, easing out to nothing at the ribbon's seaward edge.
    float glow = vStrength * vStrength * uOpacity * inside();
    gl_FragColor = vec4(intoSea(uColour), glow);
  }
`

function srgb(colour: string): Vector3 {
  return new Vector3(...new Color(colour).convertLinearToSRGB().toArray())
}

type Options = {
  /** The file's extent in scene space: minX, minZ, maxX, maxZ. */
  edge: Vector4
  edgeFade: number
  colour: string
  sea: string
}

function uniforms({ edge, edgeFade, colour, sea }: Options) {
  return UniformsUtils.merge([
    UniformsLib.fog,
    {
      uEdge: { value: edge },
      uEdgeFade: { value: edgeFade },
      uColour: { value: srgb(colour) },
      uSea: { value: srgb(sea) },
    },
  ])
}

/** The land's flat fill. Opaque, but it neither tests nor writes depth: it lies on the sea. */
export function landMaterial(options: Options): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: uniforms(options),
    vertexShader,
    fragmentShader: landFragment,
    fog: true,
    depthTest: false,
    depthWrite: false,
  })
}

/** The coast glow's ribbons, at `opacity` on the coast. Hidden under anything drawn over the sea. */
export function glowMaterial(options: Options & { opacity: number }): ShaderMaterial {
  const material = new ShaderMaterial({
    uniforms: UniformsUtils.merge([uniforms(options), { uOpacity: { value: options.opacity } }]),
    vertexShader,
    fragmentShader: glowFragment,
    fog: true,
    transparent: true,
    depthWrite: false,
  })
  return material
}
