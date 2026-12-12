import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PBRSet } from './textures';

export interface PbrOpts {
  color?: THREE.ColorRepresentation;
  rough?: number;
  metal?: number;
  normal?: number;
  env?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  side?: THREE.Side;
}

/** Standard PBR material from a procedural texture set. userData.tile = meters per UV repeat. */
export function pbr(set: PBRSet, o: PbrOpts = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: set.map,
    normalMap: set.normalMap,
    normalScale: new THREE.Vector2(o.normal ?? 1, o.normal ?? 1),
    aoMap: set.orm,
    aoMapIntensity: 1,
    roughnessMap: set.orm,
    metalnessMap: set.orm,
    roughness: o.rough ?? 1,
    metalness: o.metal ?? 1,
    color: o.color ?? 0xffffff,
    envMapIntensity: o.env ?? 1,
    side: o.side ?? THREE.FrontSide,
  });
  if (o.emissive !== undefined) {
    m.emissive = new THREE.Color(o.emissive);
    m.emissiveIntensity = o.emissiveIntensity ?? 1;
  }
  m.userData.tile = set.tile;
  return m;
}

export function plain(color: THREE.ColorRepresentation, rough = 0.6, metal = 0, env = 1) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: rough,
    metalness: metal,
    envMapIntensity: env,
  });
}

export function glow(color: THREE.ColorRepresentation, intensity = 4) {
  const m = new THREE.MeshStandardMaterial({
    color: 0x000000,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 1,
  });
  m.userData.glow = true;
  return m;
}

export function glass(tint: THREE.ColorRepresentation = 0x0c1b26, opacity = 0.55) {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    roughness: 0.04,
    metalness: 0.0,
    transparent: true,
    opacity,
    envMapIntensity: 2.2,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    reflectivity: 0.9,
    depthWrite: false,
  });
}

/** Replace uv by box-projected world-space uv (meters / tile). */
export function worldUV(g: THREE.BufferGeometry, tile: number, seed = 0) {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  const ox = ((seed * 0.6180339) % 1) * 1.0;
  const oy = ((seed * 0.7548776) % 1) * 1.0;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let u: number;
    let v: number;
    if (nx >= ny && nx >= nz) {
      u = z;
      v = y;
    } else if (ny >= nz) {
      u = x;
      v = z;
    } else {
      u = x;
      v = y;
    }
    uv[i * 2] = u / tile + ox;
    uv[i * 2 + 1] = v / tile + oy;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export type Xform =
  | THREE.Matrix4
  | {
      p?: [number, number, number];
      r?: [number, number, number];
      s?: number | [number, number, number];
    };

export function mat4(x?: Xform): THREE.Matrix4 {
  if (!x) return new THREE.Matrix4();
  if (x instanceof THREE.Matrix4) return x;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(x.r ?? [0, 0, 0]), 'YXZ'));
  const s = x.s === undefined ? [1, 1, 1] : typeof x.s === 'number' ? [x.s, x.s, x.s] : x.s;
  m.compose(new THREE.Vector3(...(x.p ?? [0, 0, 0])), q, new THREE.Vector3(...s));
  return m;
}

/** Collects geometry per material, bakes transforms and merges => very few draw calls. */
export class Builder {
  private buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private n = 0;
  readonly parent = new THREE.Matrix4();

  add(mat: THREE.Material, geo: THREE.BufferGeometry, x?: Xform) {
    let g = geo.clone();
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(mat4(x));
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const tile = mat.userData.tile as number | undefined;
    if (tile) worldUV(g, tile, this.n++);
    else if (!g.getAttribute('uv'))
      g.setAttribute(
        'uv',
        new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2),
      );
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    g.clearGroups();
    let arr = this.buckets.get(mat);
    if (!arr) this.buckets.set(mat, (arr = []));
    arr.push(g);
    return this;
  }

  box(mat: THREE.Material, w: number, h: number, d: number, x?: Xform, r = 0.015) {
    return this.add(mat, rbox(w, h, d, r), x);
  }

  build(shadows = true): THREE.Group {
    const grp = new THREE.Group();
    for (const [mat, arr] of this.buckets) {
      const g = mergeGeometries(arr, false);
      const m = new THREE.Mesh(g, mat);
      m.castShadow =
        shadows && !mat.userData.glow && !(mat as THREE.MeshPhysicalMaterial).transparent;
      m.receiveShadow = true;
      if ((mat as THREE.MeshPhysicalMaterial).transparent) m.renderOrder = 5;
      grp.add(m);
    }
    return grp;
  }
}

const rboxCache = new Map<string, THREE.BufferGeometry>();
export function rbox(w: number, h: number, d: number, r = 0.015): THREE.BufferGeometry {
  const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const key = [w, h, d, rr].map((v) => v.toFixed(3)).join(',');
  let g = rboxCache.get(key);
  if (!g) {
    g = rr <= 0.002 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, rr);
    rboxCache.set(key, g);
  }
  return g;
}

export function cyl(rt: number, rb: number, h: number, seg = 16): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(rt, rb, h, seg, 1);
}

/** Extrude a closed 2D profile (x,y) along z by depth, centered on z, with small bevel. */
export function extrude(
  pts: [number, number][],
  depth: number,
  bevel = 0.03,
): THREE.BufferGeometry {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}
