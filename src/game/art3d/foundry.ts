/**
 * The foundry: one offscreen WebGL renderer that turns three.js scenes into lit, tone-mapped,
 * bloomed images with proper alpha. Everything the game shows from 3D is made here at boot (or loaded
 * from the IndexedDB cache) and then handed to Phaser as plain textures; the renderer is disposed
 * afterwards.
 *
 * Pipeline per image: scene -> MSAA half-float target (premultiplied alpha, HDR) ; a second pass
 * draws only the emissive materials (everything else black) into a bloom target which UnrealBloomPass
 * blurs ; a composite shader adds the glow, tone-maps (ACES filmic), converts to sRGB, adds film grain
 * and writes premultiplied alpha to the canvas, which is then downsampled to the requested size.
 */
import { getArtBiome } from '../art/biome';
import { getLightMood } from '../art/lightMood';
import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  FloatType,
  Group,
  HalfFloatType,
  HemisphereLight,
  LinearSRGBColorSpace,
  Material,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { isoView, type WorldRect } from './camera';
import { bakeEnv, makeSky } from './kit/sky';
import { cameraHorizontal, cameraRight, ELEVATION } from './camera';
import type { Rotation } from '../battle/iso';

export interface RenderOptions {
  /** Output size in pixels. */
  width: number;
  height: number;
  /** Supersampling factor (render at width*ss, then downscale). */
  ss?: number;
  bloom?: { strength: number; radius: number; threshold: number };
  /** Film grain amplitude (0 = none). */
  grain?: number;
  /** Exposure multiplier ahead of tone mapping. */
  exposure?: number;
  /** Opaque clear colour (null = transparent). */
  background?: number | null;
  /** Cast and receive shadows from the key light. */
  shadows?: boolean;
  seed?: number;
  /** Image-based light strength (default 1.5). */
  envIntensity?: number;
  /** Screen-space ambient occlusion from a world-position pass (opt-in: it costs a second scene pass). */
  ao?: { radius: number; intensity: number };
}

/** True when this browser can create a WebGL2 context (the bake needs it). */
export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

const COMPOSITE_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const COMPOSITE_FRAG = /* glsl */ `
#include <common>
#include <tonemapping_pars_fragment>
uniform sampler2D tMain;
uniform sampler2D tBloom;
uniform sampler2D tBloom2;
uniform float uBloom;
uniform float uGrain;
uniform float uSeed;
uniform vec3 uBg;
uniform float uBgOn;
uniform sampler2D tPos;
uniform float uAO;
uniform float uAORadius;
uniform float uAOPx;
uniform vec2 uTexel;
uniform vec3 uToCam;
varying vec2 vUv;
float aoAt(vec2 uv, vec2 fc) {
  vec4 p0 = texture2D(tPos, uv);
  if (p0.a < 0.5) return 1.0;
  vec3 P = p0.xyz;
  vec4 a = texture2D(tPos, uv + vec2(uTexel.x, 0.0));
  vec4 b = texture2D(tPos, uv - vec2(uTexel.x, 0.0));
  vec4 c = texture2D(tPos, uv + vec2(0.0, uTexel.y));
  vec4 d = texture2D(tPos, uv - vec2(0.0, uTexel.y));
  vec3 dx = (a.a > 0.5 && (b.a < 0.5 || length(a.xyz - P) < length(P - b.xyz))) ? a.xyz - P : (b.a > 0.5 ? P - b.xyz : vec3(1.0, 0.0, 0.0));
  vec3 dy = (c.a > 0.5 && (d.a < 0.5 || length(c.xyz - P) < length(P - d.xyz))) ? c.xyz - P : (d.a > 0.5 ? P - d.xyz : vec3(0.0, 0.0, 1.0));
  vec3 N = normalize(cross(dx, dy));
  if (dot(N, uToCam) < 0.0) N = -N;
  float rot = fract(52.9829189 * fract(dot(fc, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float occ = 0.0;
  for (int i = 0; i < 20; i++) {
    float fi = float(i) + 0.5;
    float r = sqrt(fi / 20.0);
    float ang = rot + fi * 2.3999632;
    vec2 off = vec2(cos(ang), sin(ang)) * r * uAOPx;
    vec4 s = texture2D(tPos, uv + off * uTexel);
    if (s.a < 0.5) continue;
    vec3 V = s.xyz - P;
    float dist = length(V);
    if (dist < 0.0001 || dist > uAORadius * 1.7) continue;
    float h = dot(N, V) / dist;
    occ += max(h - 0.12, 0.0) * (1.0 - dist / (uAORadius * 1.7));
  }
  return clamp(1.0 - occ / 20.0 * 2.6 * uAO, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
void main() {
  vec4 m = texture2D(tMain, vUv);
  if (uAO > 0.0) m.rgb *= aoAt(vUv, gl_FragCoord.xy);
  vec3 b = min((texture2D(tBloom, vUv).rgb * 0.55 + texture2D(tBloom2, vUv).rgb * 0.9) * uBloom, vec3(1.1));
  vec3 hdr = m.rgb + b;
  float a = max(m.a, clamp(dot(b, vec3(0.3, 0.55, 0.15)) * 1.1, 0.0, 0.85));
  if (uBgOn > 0.5) a = 1.0;
  vec3 straight = a > 0.0001 ? hdr / a : vec3(0.0);
  if (uBgOn > 0.5) straight = hdr + uBg * (1.0 - m.a);
  vec3 c = ACESFilmicToneMapping(straight);
  c = toSRGB(c);
  // Shared colour grade (matches the showcase): cool shadows, warm highlights, gentle S-curve and saturation.
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, c * vec3(0.93, 0.99, 1.08), (1.0 - smoothstep(0.0, 0.5, lum)) * 0.55);
  c = mix(c, c * vec3(1.06, 1.0, 0.92), smoothstep(0.45, 1.0, lum) * 0.5);
  c = mix(vec3(lum), c, 1.1);
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.28);
  float g = (hash12(gl_FragCoord.xy + uSeed) - 0.5) * uGrain;
  c += g * (0.35 + 0.65 * (1.0 - dot(c, vec3(0.333))));
  c = clamp(c, 0.0, 1.0);
  gl_FragColor = vec4(c * a, a);
}
`;

export class Foundry {
  readonly renderer: WebGLRenderer;
  private envTexture: Texture | null = null;
  private pmrem: PMREMGenerator;
  private mainRT: WebGLRenderTarget | null = null;
  private bloomRT: WebGLRenderTarget | null = null;
  private blur: WebGLRenderTarget[] = [];
  private readonly blurMat: ShaderMaterial;
  private rtSize = new Vector2();
  private posRT: WebGLRenderTarget | null = null;
  private readonly posMat: ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private readonly composite: ShaderMaterial;
  private readonly black = new MeshBasicMaterial({ color: 0x000000 });
  /** Cumulative GPU render calls, for reporting. */
  renders = 0;

  constructor() {
    const canvas = document.createElement('canvas');
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = LinearSRGBColorSpace; // the composite shader does sRGB itself
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);
    this.pmrem = new PMREMGenerator(this.renderer);
    this.composite = new ShaderMaterial({
      vertexShader: COMPOSITE_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tMain: { value: null },
        tBloom: { value: null },
        tBloom2: { value: null },
        uBloom: { value: 1 },
        uGrain: { value: 0 },
        uSeed: { value: 0 },
        uBg: { value: new Color(0, 0, 0) },
        uBgOn: { value: 0 },
        toneMappingExposure: { value: 1 },
        tPos: { value: null },
        uAO: { value: 0 },
        uAORadius: { value: 0.4 },
        uAOPx: { value: 10 },
        uTexel: { value: new Vector2(1, 1) },
        uToCam: { value: new Vector3(0, 1, 0) },
      },
      defines: { ACES_FILMIC_TONE_MAPPING: '' },
      depthTest: false,
      depthWrite: false,
      transparent: false,
    });
    this.blurMat = new ShaderMaterial({
      vertexShader: COMPOSITE_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tSrc; uniform vec2 uDir; uniform float uThr; varying vec2 vUv;
        void main() {
          vec3 acc = vec3(0.0);
          float wsum = 0.0;
          for (int i = -4; i <= 4; i++) {
            float w = exp(-0.5 * float(i * i) / 5.0);
            vec3 c = texture2D(tSrc, vUv + uDir * float(i)).rgb;
            c = max(c - vec3(uThr), vec3(0.0));
            acc += c * w; wsum += w;
          }
          gl_FragColor = vec4(acc / wsum, 1.0);
        }`,
      uniforms: { tSrc: { value: null }, uDir: { value: new Vector2() }, uThr: { value: 0 } },
      depthTest: false,
      depthWrite: false,
    });
    this.posMat = new ShaderMaterial({
      vertexShader: `varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `varying vec3 vP; void main() { gl_FragColor = vec4(vP, 1.0); }`,
      depthTest: true,
      depthWrite: true,
    });
    this.quad = new FullScreenQuad(this.composite);
    // ACESFilmicToneMapping() is defined by the chunk; make sure it is the filmic curve.
    this.composite.toneMapped = false;
  }

  /** Image-based lighting: the showcase's golden-hour daylight sky (blue zenith, warm hazy horizon), prefiltered once. */
  get environment(): Texture {
    if (!this.envTexture) this.envTexture = bakeEnv(this.renderer, makeSky(DAY_SKY), 0.04);
    return this.envTexture;
  }

  private ensureTargets(w: number, h: number): void {
    if (this.mainRT && this.rtSize.x === w && this.rtSize.y === h) return;
    this.mainRT?.dispose();
    this.bloomRT?.dispose();
    this.posRT?.dispose();
    this.posRT = null;
    for (const t of this.blur) t.dispose();
    this.mainRT = new WebGLRenderTarget(w, h, {
      type: HalfFloatType,
      samples: 4,
      depthBuffer: true,
    });
    this.bloomRT = new WebGLRenderTarget(w, h, { type: HalfFloatType, depthBuffer: true });
    this.blur = [];
    for (const k of [2, 2, 4, 4]) {
      this.blur.push(
        new WebGLRenderTarget(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)), {
          type: HalfFloatType,
        }),
      );
    }
    this.rtSize.set(w, h);
  }

  /** Separable gaussian blur ladder (1/2 and 1/4 resolution) of the emissive buffer. */
  private blurEmissive(src: WebGLRenderTarget, threshold: number, radius: number): void {
    const r = this.renderer;
    const m = this.blurMat;
    const run = (
      from: WebGLRenderTarget,
      to: WebGLRenderTarget,
      dx: number,
      dy: number,
      thr: number,
    ) => {
      m.uniforms.tSrc!.value = from.texture;
      (m.uniforms.uDir!.value as Vector2).set(
        (dx * radius) / from.width,
        (dy * radius) / from.height,
      );
      m.uniforms.uThr!.value = thr;
      this.quad.material = m;
      r.setRenderTarget(to);
      r.setClearColor(0x000000, 0);
      r.clear();
      this.quad.render(r);
    };
    const [a0, b0, a1, b1] = this.blur as [
      WebGLRenderTarget,
      WebGLRenderTarget,
      WebGLRenderTarget,
      WebGLRenderTarget,
    ];
    run(src, a0, 1, 0, threshold);
    run(a0, b0, 0, 1, 0);
    run(b0, a1, 1, 0, 0);
    run(a1, b1, 0, 1, 0);
    this.quad.material = this.composite;
  }

  /** Render `scene` through `camera` and return an RGBA canvas of the requested size. */
  render(
    scene: Scene,
    camera: OrthographicCamera | PerspectiveCamera,
    o: RenderOptions,
  ): HTMLCanvasElement {
    const ss = o.ss ?? 1;
    const W = Math.max(2, Math.round(o.width * ss));
    const H = Math.max(2, Math.round(o.height * ss));
    const r = this.renderer;
    r.setPixelRatio(1);
    r.setSize(W, H, false);
    this.ensureTargets(W, H);
    const main = this.mainRT as WebGLRenderTarget;
    const bloomRT = this.bloomRT as WebGLRenderTarget;
    scene.environment = this.environment;
    scene.environmentIntensity = o.envIntensity ?? 1.5;
    r.shadowMap.enabled = o.shadows !== false;

    // 1. Beauty pass.
    r.setRenderTarget(main);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(scene, camera);

    // 1b. World-position pass for ambient occlusion.
    let aoOn = false;
    if (o.ao && r.extensions.has('EXT_color_buffer_float')) {
      aoOn = true;
      if (!this.posRT || this.posRT.width !== W || this.posRT.height !== H) {
        this.posRT?.dispose();
        this.posRT = new WebGLRenderTarget(W, H, { type: FloatType, depthBuffer: true });
      }
      const hidden: Object3D[] = [];
      scene.traverse((obj) => {
        const mesh = obj as Mesh;
        const mat = mesh.material as Material | undefined;
        const skip =
          (obj as unknown as { isLine?: boolean }).isLine ||
          (obj as unknown as { isSprite?: boolean }).isSprite ||
          (mesh.isMesh && mat && (mat.transparent || mat.alphaTest > 0 || mat.userData.noAO));
        if (skip && obj.visible) {
          obj.visible = false;
          hidden.push(obj);
        }
      });
      const autoUpdate = r.shadowMap.autoUpdate;
      r.shadowMap.autoUpdate = false;
      const env = scene.environment;
      scene.environment = null;
      scene.overrideMaterial = this.posMat;
      r.setRenderTarget(this.posRT);
      r.setClearColor(0x000000, 0);
      r.clear();
      r.render(scene, camera);
      scene.overrideMaterial = null;
      scene.environment = env;
      r.shadowMap.autoUpdate = autoUpdate;
      for (const ob of hidden) ob.visible = true;
    }

    // 2. Emissive-only pass for the glow.
    const bloom = o.bloom;
    if (bloom && bloom.strength > 0) {
      const swapped: [Mesh, Material | Material[]][] = [];
      const hidden: Object3D[] = [];
      scene.traverse((obj) => {
        if ((obj as unknown as { isLine?: boolean }).isLine && obj.visible) {
          // Edge-highlight lines must not feed the bloom buffer.
          obj.visible = false;
          hidden.push(obj);
          return;
        }
        const mesh = obj as Mesh;
        if (mesh.isMesh) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          if (!mats.some((m) => m.userData.glow)) {
            swapped.push([mesh, mesh.material]);
            mesh.material = this.black;
          }
        }
      });
      const envBackup = scene.environment;
      scene.environment = null;
      const autoUpdate = r.shadowMap.autoUpdate;
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(bloomRT);
      r.setClearColor(0x000000, 1);
      r.clear();
      r.render(scene, camera);
      r.shadowMap.autoUpdate = autoUpdate;
      scene.environment = envBackup;
      for (const [m, mat] of swapped) m.material = mat;
      for (const o of hidden) o.visible = true;
      this.blurEmissive(bloomRT, bloom.threshold, 1 + bloom.radius * 3);
    }

    // 3. Composite to the canvas.
    const u = this.composite.uniforms;
    u.tMain!.value = main.texture;
    u.uAO!.value = aoOn && o.ao ? o.ao.intensity : 0;
    if (aoOn && o.ao) {
      u.tPos!.value = this.posRT?.texture;
      u.uAORadius!.value = o.ao.radius;
      const ortho = camera as OrthographicCamera;
      const worldW = (ortho.right - ortho.left) / (ortho.zoom || 1);
      u.uAOPx!.value = (o.ao.radius * W) / worldW;
      (u.uTexel!.value as Vector2).set(1 / W, 1 / H);
      const camDir = new Vector3();
      camera.getWorldDirection(camDir);
      (u.uToCam!.value as Vector3).copy(camDir).negate();
    }
    u.tBloom!.value = this.blur[1]?.texture;
    u.tBloom2!.value = this.blur[3]?.texture;
    u.uBloom!.value = bloom && bloom.strength > 0 ? bloom.strength : 0;
    u.uGrain!.value = o.grain ?? 0;
    u.uSeed!.value = (o.seed ?? 0) * 17.31;
    u.toneMappingExposure!.value = o.exposure ?? 1;
    r.toneMappingExposure = o.exposure ?? 1;
    u.uBgOn!.value = o.background == null ? 0 : 1;
    if (o.background != null) {
      const c = new Color(o.background);
      (u.uBg!.value as Color).copy(c);
    }
    r.setRenderTarget(null);
    r.setClearColor(0x000000, 0);
    r.clear();
    this.quad.render(r);
    this.renders++;

    const out = document.createElement('canvas');
    out.width = Math.round(o.width);
    out.height = Math.round(o.height);
    const ctx = out.getContext('2d', { willReadFrequently: false }) as CanvasRenderingContext2D;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(r.domElement, 0, 0, W, H, 0, 0, out.width, out.height);
    return out;
  }

  /** Release every GPU resource. The foundry is unusable afterwards. */
  dispose(): void {
    this.mainRT?.dispose();
    this.bloomRT?.dispose();
    this.posRT?.dispose();
    this.posMat.dispose();
    for (const t of this.blur) t.dispose();
    this.blurMat.dispose();
    this.envTexture?.dispose();
    this.pmrem.dispose();
    this.composite.dispose();
    this.black.dispose();
    this.quad.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** Disposes geometries, materials and textures of a model graph that are not marked shared. */
export function disposeTree(root: Object3D): void {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    if (!m.geometry.userData.shared) m.geometry.dispose();
  });
}

// ---------------------------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------------------------

const DAY_SKY = {
  zenith: 0x2f67b8,
  mid: 0x6fa0dc,
  horizon: 0xf2dcc0,
  ground: 0xa89a86,
  sunDir: new Vector3(-0.62, 0.62, 0.48),
  sunColor: 0xfff0d6,
  sunIntensity: 90,
  glow: 0.8,
  cloudLit: 0xffffff,
  cloudShade: 0xb4c4dc,
  cloudCover: 0.3,
  cloudScale: 1.6,
  cloudOpacity: 0.8,
};

// ---------------------------------------------------------------------------------------------
// Rigs
// ---------------------------------------------------------------------------------------------

export interface Rig {
  group: Group;
  key: DirectionalLight;
  /** Fit the key light's shadow frustum around a centre and radius (model units). */
  fitShadow(cx: number, cy: number, cz: number, radius: number, mapSize?: number): void;
}

/**
 * The lighting rig, attached to the CAMERA (so every sprite and every board rotation is lit the
 * same way on screen): a low sun from the left (warm, near-neutral white balance), a cool sky fill from
 * the right-front, a rim from behind-right, plus a hemisphere bounce. Tuned for ACES + the sky environment.
 */
export function createRig(
  rot: Rotation,
  opts: {
    keyIntensity?: number;
    ambient?: number;
    rim?: number;
    fill?: number;
    neutral?: boolean;
    /** Mood overrides (day leaves them unset, so day looks exactly as before). */
    elevationDeg?: number;
    keyColor?: number;
    fillColor?: number;
    rimColor?: number;
    hemiSky?: number;
    hemiGround?: number;
    ambientColor?: number;
    /** Warm low bounce from the opposite side (fires, lamps), 0 = none. */
    warm?: number;
  } = {},
): Rig {
  const group = new Group();
  const c = cameraHorizontal(rot);
  const rt = cameraRight(rot);
  const dir = (r: number, cc: number, up: number) => ({
    x: rt.x * r + c.x * cc,
    y: up,
    z: rt.z * r + c.z * cc,
  });
  const D = 40;
  const place = (light: DirectionalLight, v: { x: number; y: number; z: number }) => {
    const len = Math.hypot(v.x, v.y, v.z);
    light.position.set((v.x / len) * D, (v.y / len) * D, (v.z / len) * D);
  };
  const el = Math.tan(((opts.elevationDeg ?? 42) * Math.PI) / 180);
  const keyV = dir(-1, -0.18, 0);
  keyV.y = el * Math.hypot(keyV.x, keyV.z);
  const key = new DirectionalLight(opts.keyColor ?? 0xffe2bc, opts.keyIntensity ?? 5.6);
  place(key, keyV);
  key.castShadow = true;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 6;
  key.shadow.blurSamples = 12;
  group.add(key);
  group.add(key.target);

  const fill = new DirectionalLight(
    opts.fillColor ?? (opts.neutral ? 0xc4cbd6 : 0xa6bad6),
    opts.fill ?? (opts.neutral ? 1.5 : 1.6),
  );
  place(fill, dir(0.9, 0.55, 0.55));
  group.add(fill);

  const rim = new DirectionalLight(opts.rimColor ?? 0xe6eefa, opts.rim ?? 3.4);
  place(rim, dir(0.55, -0.85, 0.5));
  group.add(rim);

  if (opts.warm) {
    const warm = new DirectionalLight(0xff9a50, opts.warm);
    place(warm, dir(-0.3, 0.9, 0.35));
    group.add(warm);
  }
  group.add(
    new HemisphereLight(
      opts.hemiSky ?? 0xc6d2e2,
      opts.hemiGround ?? 0x86745e,
      (opts.ambient ?? 0.55) * 0.6,
    ),
  );
  group.add(new AmbientLight(opts.ambientColor ?? 0x8c8c88, (opts.ambient ?? 0.55) * 0.25));

  const rig: Rig = {
    group,
    key,
    fitShadow(cx, cy, cz, radius, mapSize = 2048) {
      const s = key.shadow;
      key.target.position.set(cx, cy, cz);
      const dirv = key.position.clone().normalize();
      key.position.set(cx + dirv.x * D, cy + dirv.y * D, cz + dirv.z * D);
      s.camera.left = -radius;
      s.camera.right = radius;
      s.camera.top = radius;
      s.camera.bottom = -radius;
      s.camera.near = 1;
      s.camera.far = D * 2 + radius;
      s.camera.updateProjectionMatrix();
      s.mapSize.set(mapSize, mapSize);
      s.map?.dispose();
      s.map = null;
    },
  };
  return rig;
}

/**
 * The battlefield's sun: strong, warm and low from the upper left, with a weak cool sky fill so the
 * shadows stay deep, and a small rim. Used by every ground chunk and cover sprite (and so lit the
 * same way regardless of the board rotation).
 */
export const BOARD_LIGHT = { keyIntensity: 6.3, fill: 0.85, rim: 0.9, ambient: 0.55 };
/** Units share the sun but get more fill and rim so they never sink into the ground. */
export const UNIT_LIGHT = { keyIntensity: 6.0, fill: 2.6, rim: 3.6, ambient: 1.2, neutral: true };

type LightRig = NonNullable<Parameters<typeof createRig>[1]>;

/** Dusk: a warm, low sun and cooler shadows. */
const BOARD_DUSK: LightRig = {
  keyIntensity: 5.4,
  fill: 0.8,
  rim: 0.8,
  ambient: 0.45,
  elevationDeg: 24,
  keyColor: 0xffa860,
  fillColor: 0x8196bc,
  hemiSky: 0x9aa6c0,
  hemiGround: 0x7a5e4a,
};
/** Night: dim cool moonlight, a faint warm bounce, dark blue-grey ambient. Units keep a bit more fill and rim. */
const BOARD_NIGHT: LightRig = {
  keyIntensity: 1.9,
  fill: 0.5,
  rim: 0.45,
  ambient: 0.3,
  elevationDeg: 50,
  keyColor: 0x93acd8,
  fillColor: 0x4a5f88,
  rimColor: 0x9db4dc,
  hemiSky: 0x56688c,
  hemiGround: 0x3a3430,
  ambientColor: 0x4a5266,
  warm: 0.35,
};
const UNIT_DUSK: LightRig = {
  ...UNIT_LIGHT,
  keyIntensity: 5.0,
  fill: 2.3,
  elevationDeg: 24,
  keyColor: 0xffb070,
  ambient: 1.0,
};
const UNIT_NIGHT: LightRig = {
  ...UNIT_LIGHT,
  keyIntensity: 2.6,
  fill: 1.5,
  rim: 3.2,
  ambient: 0.75,
  elevationDeg: 50,
  keyColor: 0x9db4dc,
  fillColor: 0x6a7ea8,
  rimColor: 0xb4c8ee,
  hemiSky: 0x62749a,
  hemiGround: 0x3e3834,
  ambientColor: 0x5a6278,
  warm: 0.45,
};

/** Pull a rig's light colours toward grey, so a biome's ground is not washed in the mood's blue or orange. */
function neutralRig(r: LightRig, k: number): LightRig {
  const grey = (c: number | undefined): number | undefined => {
    if (c === undefined) return undefined;
    const rr = (c >> 16) & 255;
    const gg = (c >> 8) & 255;
    const bb = c & 255;
    const l = 0.3 * rr + 0.59 * gg + 0.11 * bb;
    const m = (v: number) => Math.round(v + (l - v) * k);
    return (m(rr) << 16) | (m(gg) << 8) | m(bb);
  };
  return {
    ...r,
    keyColor: grey(r.keyColor),
    fillColor: grey(r.fillColor),
    rimColor: grey(r.rimColor),
    hemiSky: grey(r.hemiSky),
    hemiGround: grey(r.hemiGround),
    ambientColor: grey(r.ambientColor),
  };
}

/** Board light rig for the current mood (day is exactly BOARD_LIGHT). The Vael site's board light is near neutral. */
export function boardLight(): LightRig {
  const m = getLightMood();
  const rig = m === 'night' ? BOARD_NIGHT : m === 'dusk' ? BOARD_DUSK : BOARD_LIGHT;
  const biome = getArtBiome();
  if (m === 'day') return rig;
  return biome === 'vael_site'
    ? neutralRig(rig, 0.7)
    : biome === 'canyon'
      ? neutralRig(rig, 0.3)
      : rig;
}
/** Unit light rig for the current mood: units sit in the same world but stay readable. */
export function unitLight(): LightRig {
  const m = getLightMood();
  return m === 'night' ? UNIT_NIGHT : m === 'dusk' ? UNIT_DUSK : UNIT_LIGHT;
}

/** Orthographic camera for an iso view of a world-pixel rectangle, looking at `target`. */
export function makeIsoCamera(
  rot: Rotation,
  rect: WorldRect,
  scale: number,
  target: { x: number; y: number; z: number },
): { camera: OrthographicCamera; width: number; height: number } {
  const v = isoView(rot, rect, scale);
  const cam = new OrthographicCamera(v.left, v.right, v.top, v.bottom, 0.1, 400);
  cam.position.set(target.x + v.offset.x, target.y + v.offset.y, target.z + v.offset.z);
  cam.up.set(0, 1, 0);
  cam.lookAt(target.x, target.y, target.z);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return { camera: cam, width: v.pixelW, height: v.pixelH };
}

export { ELEVATION, ACESFilmicToneMapping };
