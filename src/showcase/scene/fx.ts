import * as THREE from 'three';
import { FOG_GLSL, fxU } from './fog';
import { flameSheet, smokeSheet, softDotTexture } from '../../game/art3d/kit/textures';
import { mulberry32 } from '../../game/art3d/kit/noise';

let _smoke: THREE.CanvasTexture | undefined;
let _flame: THREE.CanvasTexture | undefined;
let _dot: THREE.CanvasTexture | undefined;

const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  const base = new THREE.PlaneGeometry(1, 1);
  g.index = base.index;
  g.setAttribute('position', base.getAttribute('position'));
  g.setAttribute('uv', base.getAttribute('uv'));
  return g;
};

export interface SmokeColumnOpts {
  base: THREE.Vector3;
  height: number;
  wind: THREE.Vector3; // horizontal displacement at the top of the column
  radius: number; // base radius of a puff
  grow: number; // top size multiplier
  count: number;
  speed: number;
  seed: number;
  fireLit: THREE.ColorRepresentation;
  body: THREE.ColorRepresentation;
  top: THREE.ColorRepresentation;
  alpha: number;
  spread?: number;
}

/** Animated, looping smoke columns drawn as camera-facing instanced sprites sampling a procedural sheet. */
export function makeSmoke(columns: SmokeColumnOpts[], cam: THREE.Vector3): THREE.Mesh {
  _smoke ??= smokeSheet();
  const geo = quad();
  const N = columns.reduce((a, c) => a + c.count, 0);
  const A = {
    base: new Float32Array(N * 3),
    wind: new Float32Array(N * 3),
    p: new Float32Array(N * 4), // t0, seed, size0, grow
    q: new Float32Array(N * 4), // height, speed, alpha, spread
    cf: new Float32Array(N * 3),
    cb: new Float32Array(N * 3),
    ct: new Float32Array(N * 3),
  };
  const items: { i: number; d: number }[] = [];
  const order: { col: SmokeColumnOpts; k: number; t0: number; d: number }[] = [];
  for (const col of columns) {
    const R = mulberry32(col.seed);
    for (let k = 0; k < col.count; k++) {
      const t0 = k / col.count + R() * 0.02;
      const mid = col.base
        .clone()
        .add(new THREE.Vector3(col.wind.x * t0, col.height * t0, col.wind.z * t0));
      order.push({ col, k, t0, d: mid.distanceTo(cam) });
    }
  }
  order.sort((a, b) => b.d - a.d);
  void items;
  order.forEach((o, i) => {
    const c = o.col;
    const R = mulberry32(c.seed * 131 + o.k * 7919);
    A.base.set([c.base.x, c.base.y, c.base.z], i * 3);
    A.wind.set([c.wind.x, 0, c.wind.z], i * 3);
    A.p.set([o.t0, R(), c.radius * (0.7 + R() * 0.6), c.grow], i * 4);
    A.q.set(
      [c.height, c.speed * (0.9 + R() * 0.2), c.alpha * (0.7 + R() * 0.5), c.spread ?? 1],
      i * 4,
    );
    const fl = new THREE.Color(c.fireLit);
    const bo = new THREE.Color(c.body);
    const tp = new THREE.Color(c.top);
    A.cf.set([fl.r, fl.g, fl.b], i * 3);
    A.cb.set([bo.r, bo.g, bo.b], i * 3);
    A.ct.set([tp.r, tp.g, tp.b], i * 3);
  });
  geo.setAttribute('aBase', new THREE.InstancedBufferAttribute(A.base, 3));
  geo.setAttribute('aWind', new THREE.InstancedBufferAttribute(A.wind, 3));
  geo.setAttribute('aP', new THREE.InstancedBufferAttribute(A.p, 4));
  geo.setAttribute('aQ', new THREE.InstancedBufferAttribute(A.q, 4));
  geo.setAttribute('aCf', new THREE.InstancedBufferAttribute(A.cf, 3));
  geo.setAttribute('aCb', new THREE.InstancedBufferAttribute(A.cb, 3));
  geo.setAttribute('aCt', new THREE.InstancedBufferAttribute(A.ct, 3));
  geo.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...fxU, uSheet: { value: _smoke } },
    vertexShader: /* glsl */ `
      attribute vec3 aBase, aWind, aCf, aCb, aCt; attribute vec4 aP, aQ;
      uniform float uTime;
      varying vec2 vUv; varying vec3 vCol; varying float vA; varying vec3 vWp; varying float vFrame; varying vec3 vFire;
      float hh(float n){ return fract(sin(n)*43758.5453); }
      void main(){
        float t = fract(aP.x + uTime * aQ.y * 0.012);
        float H = aQ.x;
        vec3 c = aBase + vec3(0.0, t * H, 0.0) + aWind * (t*t*0.6 + t*0.4);
        float s = aP.y * 6.2831;
        float sp = aQ.w * (1.0 + t * 2.0) * aP.z * 0.7;
        c.x += cos(s) * sp * (0.4 + 0.6*hh(aP.y*91.0)) + sin(uTime*0.08 + s*3.0) * sp * 0.15;
        c.z += sin(s*1.7) * sp * 0.6 * (0.4 + 0.6*hh(aP.y*17.0));
        float size = aP.z * mix(1.0, aP.w, pow(t, 0.8));
        vec4 mv = viewMatrix * vec4(c, 1.0);
        float rot = aP.y * 6.2831 + uTime * 0.03 * (aP.y - 0.5);
        vec2 q = position.xy * size;
        q = mat2(cos(rot), sin(rot), -sin(rot), cos(rot)) * q;
        mv.xy += q;
        vWp = c;
        gl_Position = projectionMatrix * mv;
        vUv = uv;
        vFrame = floor(aP.y * 16.0);
        float fireK = 1.0 - smoothstep(0.0, 0.3, t);
        vec3 col = mix(aCb, aCt, smoothstep(0.25, 0.95, t));
        vCol = col; vFire = aCf * fireK;
        vA = aQ.z * smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.62, 1.0, t)) * smoothstep(0.3, 1.5, -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uSheet;
      varying vec2 vUv; varying vec3 vCol; varying float vA; varying vec3 vWp; varying float vFrame; varying vec3 vFire;
      ${FOG_GLSL}
      void main(){
        float f = vFrame; vec2 cell = vec2(mod(f, 4.0), floor(f / 4.0));
        vec4 s = texture2D(uSheet, (vUv + cell) * 0.25);
        float a = s.a * vA;
        if (a < 0.003) discard;
        vec3 col = vCol * (0.3 + 1.05 * s.r) + vFire * (0.4 + s.r);
        col = applyFog(col, vWp);
        gl_FragColor = vec4(col, a);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 10;
  m.userData.noAO = true;
  return m;
}

export interface FlameOpts {
  pos: THREE.Vector3;
  w: number;
  h: number;
  seed?: number;
}
/** additive flame billboards (animated frame flipping) */
export function makeFlames(list: FlameOpts[], intensity = 3): THREE.Mesh {
  _flame ??= flameSheet();
  const geo = quad();
  const n = list.length;
  const P = new Float32Array(n * 3);
  const S = new Float32Array(n * 3);
  list.forEach((f, i) => {
    P.set([f.pos.x, f.pos.y, f.pos.z], i * 3);
    S.set([f.w, f.h, f.seed ?? i * 0.37], i * 3);
  });
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(P, 3));
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(S, 3));
  geo.instanceCount = n;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { ...fxU, uSheet: { value: _flame }, uI: { value: intensity } },
    vertexShader: /* glsl */ `
      attribute vec3 aPos, aS; uniform float uTime;
      varying vec2 vUv; varying float vF; varying vec3 vWp;
      void main(){
        float fr = floor(mod(uTime * 0.9 * 12.0 + aS.z * 8.0, 8.0));
        vF = fr;
        float flick = 0.9 + 0.2 * sin(uTime*0.7*7.0 + aS.z*40.0);
        vec3 c = aPos;
        vec4 mv = viewMatrix * vec4(c, 1.0);
        // cylindrical billboard: grows upward in view space
        vec2 q = vec2(position.x * aS.x, (position.y + 0.5) * aS.y * flick);
        mv.xy += q;
        vWp = c;
        gl_Position = projectionMatrix * mv; vUv = uv;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uSheet; uniform float uI;
      varying vec2 vUv; varying float vF; varying vec3 vWp;
      void main(){
        vec2 cell = vec2(mod(vF, 4.0), floor(vF / 4.0));
        vec4 s = texture2D(uSheet, (vUv + cell) * vec2(0.25, 0.5));
        gl_FragColor = vec4(s.rgb * s.a * uI, s.a);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 12;
  m.userData.noAO = true;
  return m;
}

export interface ParticleOpts {
  count: number;
  center: THREE.Vector3;
  extent: THREE.Vector3; // half extents of spawn volume
  rise: number; // meters traveled over life (y)
  drift: THREE.Vector3; // meters traveled over life (xz)
  size: number; // px*m-ish
  life: number; // seconds
  color: THREE.ColorRepresentation;
  intensity: number;
  seed: number;
  flicker?: number;
  additive?: boolean;
  turbulence?: number;
}
export function makeParticles(o: ParticleOpts): THREE.Points {
  _dot ??= softDotTexture();
  const R = mulberry32(o.seed);
  const pos = new Float32Array(o.count * 3);
  const rnd = new Float32Array(o.count * 3);
  for (let i = 0; i < o.count; i++) {
    pos[i * 3] = o.center.x + (R() * 2 - 1) * o.extent.x;
    pos[i * 3 + 1] = o.center.y + (R() * 2 - 1) * o.extent.y;
    pos[i * 3 + 2] = o.center.z + (R() * 2 - 1) * o.extent.z;
    rnd[i * 3] = R();
    rnd[i * 3 + 1] = R();
    rnd[i * 3 + 2] = R();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aR', new THREE.BufferAttribute(rnd, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: {
      ...fxU,
      uMap: { value: _dot },
      uRise: { value: o.rise },
      uDrift: { value: o.drift },
      uSize: { value: o.size },
      uLife: { value: o.life },
      uColor: { value: new THREE.Color(o.color) },
      uI: { value: o.intensity },
      uFlick: { value: o.flicker ?? 0 },
      uTurb: { value: o.turbulence ?? 0.5 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aR; uniform float uTime, uPx, uRise, uSize, uLife, uFlick, uTurb; uniform vec3 uDrift;
      varying float vA; varying vec3 vWp;
      void main(){
        float t = fract(aR.x + uTime / uLife);
        vec3 p = position;
        p.y += t * uRise * (0.5 + aR.y);
        p.xz += uDrift.xz * t * (0.6 + aR.z * 0.8);
        p.x += sin(uTime * (0.6 + aR.y) + aR.z * 40.0) * uTurb * t;
        p.z += cos(uTime * (0.5 + aR.z) + aR.y * 40.0) * uTurb * t;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float fl = 1.0 - uFlick * (0.5 + 0.5 * sin(uTime * (6.0 + aR.y * 10.0) + aR.z * 90.0));
        vA = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.55, 1.0, t)) * fl;
        gl_PointSize = clamp(uSize * (0.4 + aR.y) * uPx / max(-mv.z, 0.1), 1.0, 64.0);
        vWp = p;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; uniform sampler2D uMap; uniform vec3 uColor; uniform float uI;
      varying float vA; varying vec3 vWp;
      void main(){
        vec4 s = texture2D(uMap, gl_PointCoord);
        float a = s.a * vA;
        gl_FragColor = vec4(uColor * uI * a, a);
      }`,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  p.renderOrder = 11;
  p.userData.noAO = true;
  return p;
}

/** Additive vertical light beam (gradient cylinder). */
export function makeBeam(
  r: number,
  h: number,
  color: THREE.ColorRepresentation,
  intensity: number,
): THREE.Mesh {
  const g = new THREE.CylinderGeometry(r * 0.6, r, h, 24, 1, true);
  g.translate(0, h / 2, 0);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uC: { value: new THREE.Color(color) },
      uI: { value: intensity },
      uH: { value: h },
      uTime: fxU.uTime,
    },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `precision highp float; uniform vec3 uC; uniform float uI, uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float band = 0.75 + 0.25 * sin(vUv.y * 40.0 - uTime * 0.6*3.0 + vUv.x * 12.0);
        float a = f * (1.0 - vUv.y * 0.85) * band; gl_FragColor = vec4(uC * uI * a, a); }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.userData.noAO = true;
  mesh.renderOrder = 13;
  return mesh;
}
