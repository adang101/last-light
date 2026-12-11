import * as THREE from 'three';
import { dustSet, ashSet, rockSet } from '../../game/art3d/kit/textures';
import { fbm, ridged, smoothstep } from '../../game/art3d/kit/noise';

export interface TerrainOpts {
  size: [number, number];
  center: [number, number];
  seg: [number, number];
  height: (x: number, z: number) => number;
  /** returns [ash 0..1, scorch 0..1, glow 0..1] */
  mask?: (x: number, z: number, y: number, slope: number) => [number, number, number];
}

export interface TerrainTone {
  dust: THREE.ColorRepresentation;
  ash: THREE.ColorRepresentation;
  rockTint: THREE.ColorRepresentation;
  rockTile?: number;
  dustTile?: number;
  emberColor?: THREE.ColorRepresentation;
}

/** Tri-planar PBR ground/rock material (rock on slopes, dust on flats, ash/scorch via vertex mask). */
export function makeTerrainMaterial(tone: TerrainTone): THREE.MeshStandardMaterial {
  const rock = rockSet();
  const dust = dustSet();
  const ash = ashSet();
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const uni = {
    uRock: { value: rock.map },
    uRockN: { value: rock.normalMap },
    uRockO: { value: rock.orm },
    uDust: { value: dust.map },
    uDustN: { value: dust.normalMap },
    uDustO: { value: dust.orm },
    uAsh: { value: ash.map },
    uDustC: { value: new THREE.Color(tone.dust) },
    uAshC: { value: new THREE.Color(tone.ash) },
    uRockC: { value: new THREE.Color(tone.rockTint) },
    uEmber: { value: new THREE.Color(tone.emberColor ?? 0xff5a10) },
    uRockTile: { value: tone.rockTile ?? rock.tile },
    uDustTile: { value: tone.dustTile ?? dust.tile * 1.7 },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         attribute vec3 mask; varying vec3 vMask; varying vec3 vWP; varying vec3 vWN;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vMask = mask; vWP = (modelMatrix * vec4(position,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * normal);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vMask; varying vec3 vWP; varying vec3 vWN;
         uniform sampler2D uRock, uRockN, uRockO, uDust, uDustN, uDustO, uAsh;
         uniform vec3 uDustC, uAshC, uRockC, uEmber; uniform float uRockTile, uDustTile;`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec3 wn0 = normalize(vWN);
        vec3 bw = pow(abs(wn0), vec3(5.0)); bw /= (bw.x + bw.y + bw.z);
        float rs = 1.0 / uRockTile; float ds = 1.0 / uDustTile;
        vec2 uvx = vWP.zy * rs, uvy = vWP.xz * rs, uvz = vWP.xy * rs;
        vec3 rA = texture2D(uRock, uvx).rgb * bw.x + texture2D(uRock, uvy).rgb * bw.y + texture2D(uRock, uvz).rgb * bw.z;
        vec3 rO = texture2D(uRockO, uvx).rgb * bw.x + texture2D(uRockO, uvy).rgb * bw.y + texture2D(uRockO, uvz).rgb * bw.z;
        vec3 rN1 = texture2D(uRockN, uvx).xyz * 2.0 - 1.0, rN2 = texture2D(uRockN, uvy).xyz * 2.0 - 1.0, rN3 = texture2D(uRockN, uvz).xyz * 2.0 - 1.0;
        vec3 rPert = vec3(0.0, rN1.y, rN1.x) * bw.x + vec3(rN2.x, 0.0, rN2.y) * bw.y + vec3(rN3.x, rN3.y, 0.0) * bw.z;
        vec2 duv = vWP.xz * ds; vec2 duv2 = vWP.xz * ds * 0.23;
        vec3 dA = texture2D(uDust, duv).rgb * (0.55 + 0.9 * texture2D(uDust, duv2).g);
        vec3 dO = texture2D(uDustO, duv).rgb;
        vec3 dN = texture2D(uDustN, duv).xyz * 2.0 - 1.0;
        vec3 aA = texture2D(uAsh, vWP.xz * ds * 0.8).rgb;
        float slope = 1.0 - wn0.y;
        float wRock = smoothstep(0.16, 0.42, slope + (rA.g - 0.35) * 0.25);
        vec3 groundA = mix(dA * uDustC * 2.2, aA * uAshC * 8.0, vMask.x);
        groundA *= 1.0 - vMask.y * 0.65;
        vec3 albedo = mix(groundA, rA * uRockC * 1.25, wRock);
        diffuseColor.rgb *= albedo;
        float tRough = mix(dO.g, rO.g, wRock);
        vec3 pert = mix(vec3(dN.x, 0.0, dN.y) * 0.55, rPert * 1.0, wRock);
        `,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * tRough;')
      .replace(
        '#include <normal_fragment_maps>',
        `
        vec3 wn2 = normalize(wn0 + pert * 0.9);
        normal = normalize((viewMatrix * vec4(wn2, 0.0)).xyz);
        `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
         { float cr = smoothstep(0.55, 0.85, texture2D(uRockO, vWP.xz * rs * 0.7).r * 0.5 + texture2D(uAsh, vWP.xz * 0.11).g * 6.0 - 0.9);
           totalEmissiveRadiance += uEmber * vMask.z * (0.15 + cr * 1.6); }`,
      );
  };
  mat.customProgramCacheKey = () => 'terrain-tri';
  return mat;
}

export function makeTerrain(o: TerrainOpts, mat: THREE.Material): THREE.Mesh {
  const [sx, sz] = o.size;
  const [nx, nz] = o.seg;
  const g = new THREE.PlaneGeometry(sx, sz, nx, nz);
  g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const mask = new Float32Array(pos.count * 3);
  const tmp: number[] = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + o.center[0];
    const z = pos.getZ(i) + o.center[1];
    const y = o.height(x, z);
    pos.setXYZ(i, x, y, z);
    tmp[i] = y;
  }
  g.setAttribute('mask', new THREE.BufferAttribute(mask, 3));
  g.computeVertexNormals();
  if (o.mask) {
    const nor = g.getAttribute('normal');
    for (let i = 0; i < pos.count; i++) {
      const m = o.mask(pos.getX(i), pos.getZ(i), tmp[i], 1 - nor.getY(i));
      mask[i * 3] = m[0];
      mask[i * 3 + 1] = m[1];
      mask[i * 3 + 2] = m[2];
    }
  }
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  m.castShadow = true;
  return m;
}

/** angular displaced rock (shares terrain material). */
export function makeRockGeometry(seed: number, detail = 4): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  const sx = 0.8 + ((seed * 7) % 5) * 0.12;
  const sz = 0.8 + ((seed * 13) % 5) * 0.12;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const n1 = fbm(v.x * 1.6 + seed * 3.1 + 10, v.y * 1.6 + v.z * 1.3 + 10, 4, 4096, seed);
    const rd = ridged(v.x * 1.1 + seed + 5, v.z * 1.1 + v.y * 0.9 + 5, 3, 4096, seed + 4);
    let r = 0.78 + (n1 - 0.5) * 0.7 + rd * 0.28;
    // flatten facets
    r = (Math.round(r * 9) / 9) * 0.3 + r * 0.7;
    v.multiplyScalar(r);
    v.x *= sx;
    v.z *= sz;
    if (v.y < -0.25) v.y = -0.25 + (v.y + 0.25) * 0.2; // flat base
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('mask', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
  g.computeVertexNormals();
  return g;
}

export { smoothstep };
