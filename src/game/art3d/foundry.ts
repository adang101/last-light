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
import {
  ACESFilmicToneMapping,
  AmbientLight,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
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
  SphereGeometry,
  Texture,
  Vector2,
  WebGLRenderTarget,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { isoView, type WorldRect } from './camera';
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
varying vec2 vUv;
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
    this.quad = new FullScreenQuad(this.composite);
    // ACESFilmicToneMapping() is defined by the chunk; make sure it is the filmic curve.
    this.composite.toneMapped = false;
  }

  /** Image-based lighting: a natural low-sun sky (pale blue zenith, dusty warm horizon) with a few softboxes. */
  get environment(): Texture {
    if (!this.envTexture)
      this.envTexture = this.pmrem.fromScene(makeSkyEnvironment(), 0.02).texture;
    return this.envTexture;
  }

  private ensureTargets(w: number, h: number): void {
    if (this.mainRT && this.rtSize.x === w && this.rtSize.y === h) return;
    this.mainRT?.dispose();
    this.bloomRT?.dispose();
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

function makeSkyEnvironment(): Scene {
  const scene = new Scene();
  const geo = new SphereGeometry(50, 48, 24);
  const pos = geo.attributes.position as BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const zenith = new Color(0x6a84a6);
  const mid = new Color(0xa4b0bc);
  const horizon = new Color(0xd9ccb4);
  const ground = new Color(0x6a5b4a);
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50; // -1 .. 1
    if (y > 0.25) c.copy(mid).lerp(zenith, Math.min(1, (y - 0.25) / 0.7));
    else if (y > -0.02) c.copy(horizon).lerp(mid, (y + 0.02) / 0.27);
    else c.copy(ground).lerp(horizon, Math.max(0, 1 + y * 8) * 0.3);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new BufferAttribute(col, 3));
  scene.add(new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide })));
  // Softboxes: low sun (warm but near white), big cool sky panel, a thin rim strip, so metal and lenses get shapes.
  const box = (
    w: number,
    h: number,
    color: number,
    intensity: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const g = new BufferGeometry();
    const hw = w / 2;
    const hh = h / 2;
    g.setAttribute(
      'position',
      new BufferAttribute(
        new Float32Array([-hw, -hh, 0, hw, -hh, 0, hw, hh, 0, -hw, -hh, 0, hw, hh, 0, -hw, hh, 0]),
        3,
      ),
    );
    const m = new Mesh(
      g,
      new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity), side: 2 }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  box(14, 10, 0xffe0b8, 10, -34, 16, 12);
  box(26, 8, 0xbcd0ea, 2.4, 8, 34, -10);
  box(3, 28, 0xe4eefa, 3.5, 32, 10, -22);
  box(18, 6, 0xe8dcc8, 1.6, 0, 6, 40);
  return scene;
}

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
  opts: { keyIntensity?: number; ambient?: number; rim?: number; neutral?: boolean } = {},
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
  const el = Math.tan((42 * Math.PI) / 180);
  const keyV = dir(-1, -0.18, 0);
  keyV.y = el * Math.hypot(keyV.x, keyV.z);
  const key = new DirectionalLight(0xffd9ac, opts.keyIntensity ?? 7.0);
  place(key, keyV);
  key.castShadow = true;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 6;
  key.shadow.blurSamples = 12;
  group.add(key);
  group.add(key.target);

  const fill = new DirectionalLight(opts.neutral ? 0xc4cbd6 : 0xa6bad6, opts.neutral ? 1.5 : 1.6);
  place(fill, dir(0.9, 0.55, 0.55));
  group.add(fill);

  const rim = new DirectionalLight(0xe6eefa, opts.rim ?? 3.4);
  place(rim, dir(0.55, -0.85, 0.5));
  group.add(rim);

  group.add(new HemisphereLight(0xc6d2e2, 0x86745e, (opts.ambient ?? 0.55) * 0.6));
  group.add(new AmbientLight(0x8c8c88, (opts.ambient ?? 0.55) * 0.25));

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
