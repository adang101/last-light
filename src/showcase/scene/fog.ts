import * as THREE from 'three';

/**
 * Global exponential *height* fog. Re-uses THREE.Fog uniforms:
 *   fogNear -> base density d0 (at y=0), fogFar -> height falloff k (1/m), fogColor -> inscatter color.
 * density(y) = d0 * exp(-k*y); optical depth is integrated analytically along the view ray.
 */
export function installHeightFog() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorld;
#endif`;
  C.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorld = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`;
  C.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorld;
  uniform float fogNear;
  uniform float fogFar;
#endif`;
  C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  {
    vec3 fv = vFogWorld - cameraPosition;
    float fl = length(fv);
    float fk = max(fogFar, 1e-5);
    float fe = clamp(fk * fv.y, -20.0, 20.0);
    float ft = abs(fe) > 1e-4 ? (1.0 - exp(-fe)) / fe : 1.0;
    float fod = fogNear * exp(clamp(-fk * cameraPosition.y, -9.0, 9.0)) * fl * ft;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(1.0 - exp(-fod), 0.0, 1.0));
  }
#endif`;
}

export const FOG_GLSL = /* glsl */ `
uniform vec3 uFogColor; uniform vec2 uFogP; // x=d0 y=k
vec3 applyFog(vec3 c, vec3 wp){
  vec3 fv = wp - cameraPosition; float fl = length(fv);
  float fk = max(uFogP.y, 1e-5);
  float fe = clamp(fk * fv.y, -20.0, 20.0);
  float ft = abs(fe) > 1e-4 ? (1.0 - exp(-fe)) / fe : 1.0;
  float fod = uFogP.x * exp(clamp(-fk * cameraPosition.y, -9.0, 9.0)) * fl * ft;
  return mix(c, uFogColor, clamp(1.0 - exp(-fod), 0.0, 1.0));
}`;

/** shared uniforms for the custom particle shaders */
export const fxU = {
  uTime: { value: 0 },
  uPx: { value: 800 },
  uFogColor: { value: new THREE.Color(0x000000) },
  uFogP: { value: new THREE.Vector2(0, 0.05) },
};

export function setFog(
  scene: THREE.Scene,
  color: THREE.ColorRepresentation,
  d0: number,
  k: number,
) {
  scene.fog = new THREE.Fog(color, d0, k);
  fxU.uFogColor.value.set(color);
  fxU.uFogP.value.set(d0, k);
}
