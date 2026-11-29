import {
  Color,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  type IUniform,
  type Vector4,
} from 'three'

/**
 * The flat land's materials. Colours are sRGB 0–1 and written to the screen as is (the canvas is
 * `flat`). Both fade into the sea (`sea`) with the scene's fog, and towards the edge of their file over
 * `edgeFade` metres, so the straight cut at the file's extent never shows.
 *
 * A Close-up's land lies over the Overview's, so it passes a `fade`: the share of it drawn, which
 * the scene moves as the camera arrives and leaves. Faded, it turns see-through rather than to sea,
 * at its file's edge too, so the Overview's land shows through it there.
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

const fadingFragment = /* glsl */ `
  uniform vec3 uColour;
  uniform float uFade;
  ${edgeChunk}

  void main() {
    float fog = smoothstep(fogNear, fogFar, vDist);
    gl_FragColor = vec4(mix(uColour, uSea, fog), uFade * inside());
  }
`

const glowFragment = /* glsl */ `
  uniform vec3 uColour;
  uniform float uOpacity;
  varying float vStrength;
  ${edgeChunk}

  uniform float uFade;

  void main() {
    // Strongest on the coast, easing out to nothing at the ribbon's seaward edge.
    float glow = vStrength * vStrength * uOpacity * uFade * inside();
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
  /** The sea they fade into: the theme's map palette. */
  sea: string
  /** A Close-up's share drawn, 0–1, shared with the scene; the Overview's land has none. */
  fade?: IUniform<number>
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

/**
 * The land's flat fill, never writing depth: it lies on the sea. The Overview's is opaque and tests
 * no depth either. A Close-up's (`fade`) is see-through, so it draws after the Vessels and tests
 * depth to stay under them.
 */
export function landMaterial(options: Options): ShaderMaterial {
  const { fade } = options
  const material = new ShaderMaterial({
    uniforms: uniforms(options),
    vertexShader,
    fragmentShader: fade ? fadingFragment : landFragment,
    fog: true,
    transparent: fade !== undefined,
    depthTest: fade !== undefined,
    depthWrite: false,
  })
  // Shared, not merged: merging copies, and the material must see the fade move.
  if (fade) material.uniforms.uFade = fade
  return material
}

/** The coast glow's ribbons, at `opacity` on the coast. Hidden under anything drawn over the sea. */
export function glowMaterial(options: Options & { opacity: number }): ShaderMaterial {
  const material = new ShaderMaterial({
    uniforms: UniformsUtils.merge([
      uniforms(options),
      { uOpacity: { value: options.opacity }, uFade: { value: 1 } },
    ]),
    vertexShader,
    fragmentShader: glowFragment,
    fog: true,
    transparent: true,
    depthWrite: false,
  })
  if (options.fade) material.uniforms.uFade = options.fade
  return material
}
