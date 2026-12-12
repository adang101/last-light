import * as THREE from 'three';

export interface SkyParams {
  zenith: THREE.ColorRepresentation;
  mid: THREE.ColorRepresentation;
  horizon: THREE.ColorRepresentation;
  ground: THREE.ColorRepresentation;
  sunDir: THREE.Vector3;
  sunColor: THREE.ColorRepresentation;
  sunIntensity: number; // disc radiance
  glow: number; // halo strength
  cloudLit: THREE.ColorRepresentation;
  cloudShade: THREE.ColorRepresentation;
  cloudCover: number; // 0..1
  cloudScale: number;
  cloudOpacity: number;
  stars?: number;
}

const VERT = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position,1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w * 0.99999;
}`;

const FRAG = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uZenith, uMid, uHorizon, uGround, uSunDir, uSunColor, uCloudLit, uCloudShade;
uniform float uSunI, uGlow, uCover, uScale, uCloudOp, uStars, uTime;
float h31(vec3 p){ p = fract(p*0.3183099+vec3(.1,.2,.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){
  vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm5(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5;} return s; }
void main(){
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uMid, pow(smoothstep(0.0, 0.35, h), 0.55));
  col = mix(col, uZenith, smoothstep(0.2, 0.95, h));
  vec3 below = mix(uHorizon, uGround, smoothstep(0.0, -0.25, h));
  col = h < 0.0 ? below : col;
  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  // atmospheric glow around the sun, stronger near horizon
  float hz = exp(-abs(h) * 5.0);
  col += uSunColor * uGlow * (pow(sd, 5.0) * 0.35 + pow(sd, 24.0) * 0.6 + pow(sd, 160.0) * 1.2) * (0.35 + 0.65 * hz);
  // clouds: projected layer
  if (h > -0.02) {
    vec3 cp = vec3(d.xz / (max(h, 0.0) + 0.14) * uScale, 0.0);
    cp.z = uTime * 0.01;
    float n = fbm5(cp * 1.0 + vec3(3.0, 1.0, 0.0));
    float cov = smoothstep(1.0 - uCover, 1.0 - uCover + 0.35, n);
    float detail = fbm5(cp * 3.5 + 11.0);
    cov *= smoothstep(0.1, 0.8, detail + 0.25);
    float fadeH = smoothstep(0.0, 0.12, h);
    float thin = 1.0 - clamp(cov, 0.0, 1.0);
    // lit underside near the sun
    float rim = pow(sd, 3.0);
    vec3 cc = mix(uCloudShade, uCloudLit, clamp(rim * 1.4 + (1.0 - detail) * 0.5, 0.0, 1.0));
    cc += uSunColor * pow(sd, 12.0) * 0.8 * (1.0 - cov * 0.4);
    float a = cov * fadeH * uCloudOp;
    col = mix(col, cc, clamp(a, 0.0, 1.0));
  }
  float disc = smoothstep(0.99985, 0.99992, sd) ;
  col += uSunColor * uSunI * disc * smoothstep(-0.02, 0.01, h);
  // stars
  if (uStars > 0.0 && h > 0.0) {
    float s = step(0.9975, h31(floor(d*420.0)));
    col += vec3(s) * uStars * smoothstep(0.1, 0.5, h);
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeSky(p: SkyParams): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(p.zenith) },
      uMid: { value: new THREE.Color(p.mid) },
      uHorizon: { value: new THREE.Color(p.horizon) },
      uGround: { value: new THREE.Color(p.ground) },
      uSunDir: { value: p.sunDir.clone().normalize() },
      uSunColor: { value: new THREE.Color(p.sunColor) },
      uSunI: { value: p.sunIntensity },
      uGlow: { value: p.glow },
      uCloudLit: { value: new THREE.Color(p.cloudLit) },
      uCloudShade: { value: new THREE.Color(p.cloudShade) },
      uCover: { value: p.cloudCover },
      uScale: { value: p.cloudScale },
      uCloudOp: { value: p.cloudOpacity },
      uStars: { value: p.stars ?? 0 },
      uTime: { value: 0 },
    },
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), mat);
  m.frustumCulled = false;
  m.renderOrder = -1000;
  m.userData.noAO = true;
  m.name = 'sky';
  return m;
}

/** Bake the sky (plus optional extra env-only objects) into a PMREM environment map. */
export function bakeEnv(
  renderer: THREE.WebGLRenderer,
  sky: THREE.Mesh,
  sunScale = 0.15,
  extra?: THREE.Object3D,
): THREE.Texture {
  const u = (sky.material as THREE.ShaderMaterial).uniforms;
  const prev = u.uSunI.value as number;
  u.uSunI.value = prev * sunScale;
  const s = new THREE.Scene();
  const clone = sky.clone();
  clone.material = sky.material;
  (clone.material as THREE.ShaderMaterial).depthTest = false;
  s.add(clone);
  if (extra) s.add(extra);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0, 0.1, 1000);
  pm.dispose();
  u.uSunI.value = prev;
  return rt.texture;
}
