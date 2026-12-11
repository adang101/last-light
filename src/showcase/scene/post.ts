import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export interface GradeCfg {
  lift: [number, number, number];
  gamma: [number, number, number];
  gain: [number, number, number];
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
  splitAmount: number;
  contrast: number;
  saturation: number;
  vignette: number;
  grain: number;
  aberration: number;
}

export interface PostCfg {
  grade: GradeCfg;
  exposure: number;
  bloom: { strength: number; radius: number; threshold: number };
  ao: { radius: number; intensity: number; thickness?: number };
  godrays?: {
    strength: number;
    threshold: number;
    decay?: number;
    density?: number;
    tint?: THREE.ColorRepresentation;
  };
  bokeh?: { focus: number; aperture: number; maxblur: number };
  sunDir?: THREE.Vector3;
}

export type Quality = 'high' | 'medium' | 'low';

const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uLift: { value: new THREE.Vector3() },
    uGamma: { value: new THREE.Vector3(1, 1, 1) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uShadowTint: { value: new THREE.Vector3() },
    uHighTint: { value: new THREE.Vector3() },
    uSplit: { value: 0.5 },
    uContrast: { value: 1 },
    uSat: { value: 1 },
    uVig: { value: 0.3 },
    uGrain: { value: 0.03 },
    uAb: { value: 0.001 },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1920, 1080) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse; uniform vec3 uLift, uGamma, uGain, uShadowTint, uHighTint;
    uniform float uSplit, uContrast, uSat, uVig, uGrain, uAb, uTime; uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    void main(){
      vec2 d = vUv - 0.5;
      float r2 = dot(d, d);
      vec2 ab = d * r2 * uAb * 14.0;
      vec3 c = vec3(texture2D(tDiffuse, vUv + ab).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - ab).b);
      c = (c - 0.5) * uContrast + 0.5;
      c = c * uGain + uLift;
      c = pow(max(c, 0.0), 1.0 / uGamma);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float sh = 1.0 - smoothstep(0.0, uSplit * 1.2 + 0.05, l);
      float hi = smoothstep(uSplit * 0.6, 1.0, l);
      c += uShadowTint * sh + uHighTint * hi;
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat);
      float vig = smoothstep(0.85, 0.2, length(d * vec2(1.0, 0.92)) * (1.0 + uVig * 0.9));
      c *= mix(1.0 - uVig, 1.0, vig);
      float g = hash(vUv * uRes + fract(uTime) * 61.0) - 0.5;
      c += g * uGrain * (1.0 - l * 0.6);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

const RAYS_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uStrength: { value: 0 },
    uThr: { value: 1.5 },
    uDecay: { value: 0.96 },
    uDensity: { value: 0.9 },
    uTint: { value: new THREE.Color(1, 0.7, 0.4) },
    uAspect: { value: 1.78 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uStrength, uThr, uDecay, uDensity, uAspect; uniform vec3 uTint;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      if (uStrength <= 0.0) { gl_FragColor = base; return; }
      const int N = 56;
      vec2 delta = (uSun - vUv) * uDensity / float(N);
      vec2 uv = vUv + delta * hash(vUv * 931.0);
      float illum = 1.0; vec3 acc = vec3(0.0);
      for (int i = 0; i < N; i++) {
        uv += delta;
        vec3 s = texture2D(tDiffuse, uv).rgb;
        float l = dot(s, vec3(0.333));
        s *= smoothstep(uThr, uThr * 3.0, l) / max(l, 0.001) * min(l, 6.0);
        acc += s * illum;
        illum *= uDecay;
      }
      float fall = 1.0 / (1.0 + 3.0 * length((vUv - uSun) * vec2(uAspect, 1.0)));
      gl_FragColor = vec4(base.rgb + acc / float(N) * uStrength * uTint * (0.35 + fall), base.a);
    }`,
};

type Hideable = THREE.Object3D;

function withHidden<T>(scene: THREE.Scene, fn: () => T): T {
  const hidden: Hideable[] = [];
  scene.traverse((o) => {
    if (o.userData.noAO && o.visible) {
      o.visible = false;
      hidden.push(o);
    }
  });
  try {
    return fn();
  } finally {
    for (const o of hidden) o.visible = true;
  }
}

class SafeGTAO extends GTAOPass {
  override render(...a: Parameters<GTAOPass['render']>) {
    withHidden(this.scene as THREE.Scene, () => super.render(...a));
  }
}
class SafeBokeh extends BokehPass {
  override render(...a: Parameters<BokehPass['render']>) {
    withHidden(this.scene as THREE.Scene, () => super.render(...a));
  }
}

export class Post {
  readonly composer: EffectComposer;
  private renderPass: RenderPass;
  private ao: SafeGTAO;
  private bokeh: SafeBokeh;
  private rays: ShaderPass;
  private bloom: UnrealBloomPass;
  private out: OutputPass;
  private smaa: SMAAPass;
  private grade: ShaderPass;
  private cfg!: PostCfg;
  private camera: THREE.Camera;
  quality: Quality = 'high';
  private w: number;
  private h: number;

  constructor(
    private renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    w: number,
    h: number,
  ) {
    this.camera = camera;
    this.w = w;
    this.h = h;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0 });
    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(scene, camera);
    this.ao = new SafeGTAO(scene, camera, w, h);
    this.ao.output = GTAOPass.OUTPUT.Default;
    this.bokeh = new SafeBokeh(scene, camera, { focus: 8, aperture: 0.00012, maxblur: 0.012 });
    this.rays = new ShaderPass(RAYS_SHADER);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.6, 0.6, 1.0);
    this.out = new OutputPass();
    this.smaa = new SMAAPass();
    this.grade = new ShaderPass(GRADE_SHADER);
    for (const p of [
      this.renderPass,
      this.ao,
      this.bokeh,
      this.rays,
      this.bloom,
      this.out,
      this.smaa,
      this.grade,
    ]) {
      this.composer.addPass(p);
    }
  }

  setShot(scene: THREE.Scene, camera: THREE.Camera, cfg: PostCfg) {
    this.camera = camera;
    this.cfg = cfg;
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.ao.scene = scene;
    this.ao.camera = camera;
    this.bokeh.scene = scene;
    this.bokeh.camera = camera;
    this.renderer.toneMappingExposure = cfg.exposure;
    const g = cfg.grade;
    const u = this.grade.uniforms;
    u.uLift.value.set(...g.lift);
    u.uGamma.value.set(...g.gamma);
    u.uGain.value.set(...g.gain);
    u.uShadowTint.value.set(...g.shadowTint).multiplyScalar(g.splitAmount);
    u.uHighTint.value.set(...g.highlightTint).multiplyScalar(g.splitAmount);
    u.uContrast.value = g.contrast;
    u.uSat.value = g.saturation;
    u.uVig.value = g.vignette;
    u.uGrain.value = g.grain;
    u.uAb.value = g.aberration;
    this.bloom.strength = cfg.bloom.strength;
    this.bloom.radius = cfg.bloom.radius;
    this.bloom.threshold = cfg.bloom.threshold;
    this.ao.blendIntensity = cfg.ao.intensity;
    this.ao.updateGtaoMaterial({
      radius: cfg.ao.radius,
      distanceExponent: 1.4,
      thickness: cfg.ao.thickness ?? 1.2,
      scale: 1.0,
      samples: 16,
      distanceFallOff: 1.0,
    });
    this.ao.updatePdMaterial({
      lumaPhi: 10,
      depthPhi: 2,
      normalPhi: 3,
      radius: 6,
      radiusExponent: 1,
      rings: 2,
      samples: 16,
    });
    if (cfg.bokeh) {
      const b = this.bokeh.uniforms as Record<string, { value: number }>;
      b.focus.value = cfg.bokeh.focus;
      b.aperture.value = cfg.bokeh.aperture;
      b.maxblur.value = cfg.bokeh.maxblur;
    }
    this.rays.uniforms.uThr.value = cfg.godrays?.threshold ?? 1.5;
    this.rays.uniforms.uDecay.value = cfg.godrays?.decay ?? 0.96;
    this.rays.uniforms.uDensity.value = cfg.godrays?.density ?? 0.9;
    if (cfg.godrays?.tint) this.rays.uniforms.uTint.value.set(cfg.godrays.tint);
    this.applyQuality();
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.applyQuality();
  }

  private applyQuality() {
    const q = this.quality;
    const c = this.cfg;
    if (!c) return;
    this.ao.enabled = q !== 'low';
    this.bloom.enabled = true;
    this.bokeh.enabled = !!c.bokeh && q === 'high';
    this.rays.enabled = !!c.godrays && q !== 'low';
    this.smaa.enabled = true;
  }

  setSize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.composer.setSize(w, h);
    this.grade.uniforms.uRes.value.set(w, h);
    this.rays.uniforms.uAspect.value = w / h;
  }

  render(time: number) {
    const cam = this.camera as THREE.PerspectiveCamera;
    const sd = this.cfg?.sunDir;
    if (sd && this.cfg.godrays) {
      const p = cam.position.clone().add(sd.clone().multiplyScalar(1000));
      const view = p.clone().applyMatrix4(cam.matrixWorldInverse);
      p.project(cam);
      this.rays.uniforms.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
      const facing = view.z < 0 ? 1 : 0;
      const edge = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(p.x), Math.abs(p.y)), 1.0, 2.2);
      this.rays.uniforms.uStrength.value = this.cfg.godrays.strength * facing * edge;
    }
    this.grade.uniforms.uTime.value = time;
    this.composer.render();
  }

  get size() {
    return [this.w, this.h];
  }
}
