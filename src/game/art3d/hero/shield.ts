/** The translucent hex energy-shield shell that the baker renders into the shield sprite. */
import {
  AdditiveBlending,
  BackSide,
  FrontSide,
  Group,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
} from 'three';
import { hexTexture } from '../materials';

let hex: Texture | null = null;

/** Shield shells: small (mote, skitter), tall (soldiers, warden), prime (Kel-Vas's overshield). */
export type ShieldSize = 'small' | 'tall' | 'prime';

/** Fresnel hex shell: bright at grazing angles, faint hex cells across the surface. */
export function buildShieldShell(kind: ShieldSize): Group {
  hex ??= hexTexture();
  const g = new Group();
  const mat = new ShaderMaterial({
    uniforms: { tHex: { value: hex }, uColor: { value: [0.12, 0.85, 0.78] } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0);
        vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `
      uniform sampler2D tHex; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6);
        float h = texture2D(tHex, vUv*vec2(2.4,1.5)).r;
        float a = clamp(f*0.5 + h*(0.2+0.32*f) + 0.02, 0.0, 0.62);
        vec3 c = mix(uColor*0.5, uColor*1.15, clamp(f*1.0 + h*0.5, 0.0, 1.0));
        gl_FragColor = vec4(c, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: BackSide,
  });
  mat.userData.glow = true;
  const front = mat.clone();
  front.side = FrontSide;
  front.userData.glow = true;
  const geo = new SphereGeometry(1, 48, 32);
  // Sized to the world scale (soldier ~0.95 tile, warden ~1.2; mote and skitter under 1 tile).
  const sx = kind === 'prime' ? 0.8 : kind === 'tall' ? 0.62 : 0.72;
  const sy = kind === 'prime' ? 0.98 : kind === 'tall' ? 0.76 : 0.5;
  for (const mm of [mat, front]) {
    const mesh = new Mesh(geo, mm);
    mesh.scale.set(sx, sy, sx);
    mesh.position.y = kind === 'prime' ? 1.06 : kind === 'tall' ? 0.74 : 0.42;
    g.add(mesh);
  }
  return g;
}
