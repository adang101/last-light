// Geometry toolkit for the character showcase: lofts, bent/bevelled armour plates, tubes,
// surface patches, deformers and a part collector. Everything outputs non-indexed geometry with
// the same attribute set (position, normal, uv, wear) so parts can be merged per material.
import * as THREE from 'three';
import {
  mergeGeometries,
  mergeVertices,
  toCreasedNormals,
} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const V3 = THREE.Vector3;

export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Global detail multiplier (1 = showcase quality, <1 = in-game bake budget). Read at build time. */
export const lod = { d: 1 };
export const lodN = (n: number, min = 3): number => Math.max(min, Math.round(n * lod.d));

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Normalise any geometry to non-indexed position/normal/uv/wear. */
export function finish(g: THREE.BufferGeometry, wear = 0): THREE.BufferGeometry {
  let out = g.index ? g.toNonIndexed() : g;
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  const n = out.getAttribute('position').count;
  if (!out.getAttribute('uv'))
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  if (!out.getAttribute('wear')) {
    const w = new Float32Array(n).fill(wear);
    out.setAttribute('wear', new THREE.BufferAttribute(w, 1));
  }
  for (const k of Object.keys(out.attributes)) {
    if (!['position', 'normal', 'uv', 'wear'].includes(k)) out.deleteAttribute(k);
  }
  out.clearGroups();
  if (out === g) out = g;
  return out;
}

export function merge(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(
    list.map((g) => finish(g)),
    false,
  );
}

export function transformGeo(
  g: THREE.BufferGeometry,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: number | [number, number, number],
): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]), 'YXZ'));
  const s = typeof scale === 'number' ? [scale, scale, scale] : (scale ?? [1, 1, 1]);
  m.compose(new V3(...(pos ?? [0, 0, 0])), q, new V3(s[0], s[1], s[2]));
  g.applyMatrix4(m);
  return g;
}

/** Mirror across the X=0 plane with correct winding (non-indexed geometry). */
export function mirrorX(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = finish(src.clone());
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const nr = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    p.setX(i, -p.getX(i));
    nr.setX(i, -nr.getX(i));
  }
  const swap = (a: THREE.BufferAttribute) => {
    const sz = a.itemSize;
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < sz; k++) {
        const t = a.array[(i + 1) * sz + k];
        a.array[(i + 1) * sz + k] = a.array[(i + 2) * sz + k];
        a.array[(i + 2) * sz + k] = t;
      }
    }
  };
  swap(p);
  swap(nr);
  swap(g.getAttribute('uv') as THREE.BufferAttribute);
  swap(g.getAttribute('wear') as THREE.BufferAttribute);
  return g;
}

export function deform(
  g: THREE.BufferGeometry,
  fn: (v: THREE.Vector3, i: number) => void,
  renormal = true,
): THREE.BufferGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    fn(v, i);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  p.needsUpdate = true;
  if (renormal) smoothNormals(g);
  return g;
}

/** Recompute smooth normals welding coincident positions (even if the geo is non-indexed). */
export function smoothNormals(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const map = new Map<string, number[]>();
  const key = (i: number) =>
    `${Math.round(p.getX(i) * 1e5)}|${Math.round(p.getY(i) * 1e5)}|${Math.round(p.getZ(i) * 1e5)}`;
  const acc = new Float32Array(p.count * 3);
  const a = new V3();
  const b = new V3();
  const c = new V3();
  const fn = new V3();
  const idx = g.index;
  const triCount = idx ? idx.count / 3 : p.count / 3;
  const vi = (t: number, k: number) => (idx ? idx.getX(t * 3 + k) : t * 3 + k);
  for (let t = 0; t < triCount; t++) {
    const i0 = vi(t, 0);
    const i1 = vi(t, 1);
    const i2 = vi(t, 2);
    a.fromBufferAttribute(p, i0);
    b.fromBufferAttribute(p, i1);
    c.fromBufferAttribute(p, i2);
    fn.subVectors(c, b).cross(a.clone().sub(b));
    for (const i of [i0, i1, i2]) {
      const k = key(i);
      let l = map.get(k);
      if (!l) map.set(k, (l = []));
      if (!l.includes(i)) l.push(i);
      acc[i * 3] += fn.x;
      acc[i * 3 + 1] += fn.y;
      acc[i * 3 + 2] += fn.z;
    }
  }
  const n = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  const out = n ?? new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  for (const l of map.values()) {
    let x = 0;
    let y = 0;
    let z = 0;
    for (const i of l) {
      x += acc[i * 3];
      y += acc[i * 3 + 1];
      z += acc[i * 3 + 2];
    }
    const len = Math.hypot(x, y, z) || 1;
    for (const i of l) out.setXYZ(i, x / len, y / len, z / len);
  }
  if (!n) g.setAttribute('normal', out);
  out.needsUpdate = true;
}

// ---------------------------------------------------------------- loft

export interface Ring {
  y: number;
  rx: number;
  /** front (+Z) radius; defaults to rx */
  rf?: number;
  /** back (-Z) radius; defaults to rf */
  rb?: number;
  cx?: number;
  cz?: number;
  /** super-ellipse exponent: 2 ellipse, 3-5 rounded square */
  p?: number;
}

function cr(p0: number, p1: number, p2: number, p3: number, t: number) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleRings(keys: Ring[], count: number): Required<Ring>[] {
  const out: Required<Ring>[] = [];
  const n = keys.length;
  const get = (i: number, f: keyof Ring) => {
    const k = keys[Math.max(0, Math.min(n - 1, i))];
    const rf = k.rf ?? k.rx;
    if (f === 'rf') return rf;
    if (f === 'rb') return k.rb ?? rf;
    return (k[f] ?? (f === 'p' ? 2 : 0)) as number;
  };
  for (let r = 0; r < count; r++) {
    const f = (r / (count - 1)) * (n - 1);
    const i = Math.min(n - 2, Math.floor(f));
    const t = f - i;
    const o = {} as Required<Ring>;
    for (const fld of ['y', 'rx', 'rf', 'rb', 'cx', 'cz', 'p'] as const) {
      o[fld] = cr(get(i - 1, fld), get(i, fld), get(i + 1, fld), get(i + 2, fld), t);
    }
    // y must stay linear to keep ring spacing predictable
    o.y = lerp(keys[i].y, keys[i + 1].y, t);
    out.push(o);
  }
  return out;
}

export interface LoftOpts {
  seg?: number;
  rings?: number;
  capBottom?: boolean;
  capTop?: boolean;
  /** uv metres: u wraps with perimeter, v = y */
  wear?: number;
}

/** Smooth lofted solid of super-elliptic cross-sections stacked along +Y. */
export function loft(keys: Ring[], o: LoftOpts = {}): THREE.BufferGeometry {
  const seg = lodN(o.seg ?? 48, 8);
  const rc = lodN(o.rings ?? Math.max(keys.length * 4, 12), Math.min(keys.length * 2, 8));
  const rings = sampleRings(keys, rc);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r < rc; r++) {
    const k = rings[r];
    const per = Math.PI * (k.rx + Math.max(k.rf, k.rb)) * 1.0;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2 + Math.PI;
      const s = Math.sin(a);
      const c = Math.cos(a);
      const e = 2 / Math.max(1.2, k.p);
      const x = k.cx + k.rx * Math.sign(s) * Math.pow(Math.abs(s), e);
      const z = k.cz + (c >= 0 ? k.rf : k.rb) * Math.sign(c) * Math.pow(Math.abs(c), e);
      pos.push(x, k.y, z);
      uv.push((i / seg) * per, k.y);
    }
  }
  const row = seg + 1;
  for (let r = 0; r < rc - 1; r++) {
    for (let i = 0; i < seg; i++) {
      const a = r * row + i;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  // orientation: ensure outward
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // flip if inward
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute;
  const mid = rc >> 1;
  const probe = mid * row + (seg >> 1); // front
  const pp = g.getAttribute('position') as THREE.BufferAttribute;
  const out = new V3(pp.getX(probe) - rings[mid].cx, 0, pp.getZ(probe) - rings[mid].cz);
  if (out.dot(new V3(nrm.getX(probe), 0, nrm.getZ(probe))) < 0) {
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1];
      idx[i + 1] = idx[i + 2];
      idx[i + 2] = t;
    }
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  // weld seam normals
  const n2 = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let r = 0; r < rc; r++) {
    const i0 = r * row;
    const i1 = i0 + seg;
    const x = n2.getX(i0) + n2.getX(i1);
    const y = n2.getY(i0) + n2.getY(i1);
    const z = n2.getZ(i0) + n2.getZ(i1);
    const l = Math.hypot(x, y, z) || 1;
    n2.setXYZ(i0, x / l, y / l, z / l);
    n2.setXYZ(i1, x / l, y / l, z / l);
  }
  const parts: THREE.BufferGeometry[] = [finish(g, o.wear ?? 0)];
  const cap = (r: number, up: boolean) => {
    const k = rings[r];
    const cp: number[] = [k.cx, k.y, k.cz];
    const cu: number[] = [0, 0];
    const ci: number[] = [];
    for (let i = 0; i < seg; i++) {
      cp.push(pp.getX(r * row + i), pp.getY(r * row + i), pp.getZ(r * row + i));
      cu.push(pp.getX(r * row + i), pp.getZ(r * row + i));
      const a = 1 + i;
      const b = 1 + ((i + 1) % seg);
      if (up) ci.push(0, b, a);
      else ci.push(0, a, b);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    cg.setAttribute('uv', new THREE.Float32BufferAttribute(cu, 2));
    cg.setIndex(ci);
    cg.computeVertexNormals();
    parts.push(finish(cg, o.wear ?? 0));
  };
  if (o.capTop) cap(rc - 1, true);
  if (o.capBottom) cap(0, false);
  return parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
}

/** Surface of revolution (circular loft) from [radius, y] profile points. */
export function lathe(
  profile: [number, number][],
  seg = 64,
  opts: LoftOpts = {},
): THREE.BufferGeometry {
  return loft(
    profile.map(([r, y]) => ({ y, rx: Math.max(r, 1e-4) })),
    { seg, rings: Math.max(profile.length * 3, 16), ...opts },
  );
}

// ---------------------------------------------------------------- tube

/** Tapered rounded-end tube along a polyline. radius(t) in metres, optional elliptical squash. */
export function tube(
  pts: THREE.Vector3[],
  radius: (t: number) => number,
  o: { radial?: number; tubular?: number; round?: number; flat?: number; wear?: number } = {},
): THREE.BufferGeometry {
  const radial = o.radial ?? 14;
  const tubular = o.tubular ?? 28;
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const frames = curve.computeFrenetFrames(tubular, false);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const len = curve.getLength();
  const round = o.round ?? 0;
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    let r = radius(t);
    if (round > 0) {
      const d = Math.min(t * len, (1 - t) * len);
      const e = Math.min(1, d / round);
      r *= Math.sqrt(Math.max(0.0004, 1 - (1 - e) * (1 - e)));
    }
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const cx = Math.cos(a) * r;
      const cy = Math.sin(a) * r * (o.flat ?? 1);
      pos.push(p.x + N.x * cx + B.x * cy, p.y + N.y * cx + B.y * cy, p.z + N.z * cx + B.z * cy);
      uv.push((j / radial) * r * 6.28, t * len);
    }
  }
  const row = radial + 1;
  for (let i = 0; i < tubular; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * row + j;
      idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  smoothNormals(g);
  return finish(g, o.wear ?? 0);
}

// ---------------------------------------------------------------- plate (extrude + tessellate + bend)

function tessellate(g: THREE.BufferGeometry, maxEdge: number): THREE.BufferGeometry {
  let pos = Array.from((g.getAttribute('position') as THREE.BufferAttribute).array);
  let idx = Array.from(g.index!.array);
  const me2 = maxEdge * maxEdge;
  for (let pass = 0; pass < 7; pass++) {
    const mids = new Map<number, number>();
    const key = (a: number, b: number) => (a < b ? a * 4194304 + b : b * 4194304 + a);
    const d2 = (a: number, b: number) =>
      (pos[a * 3] - pos[b * 3]) ** 2 +
      (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 +
      (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
    let any = false;
    for (let t = 0; t < idx.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const a = idx[t + k];
        const b = idx[t + ((k + 1) % 3)];
        const kk = key(a, b);
        if (!mids.has(kk) && d2(a, b) > me2) {
          const m = pos.length / 3;
          pos.push(
            (pos[a * 3] + pos[b * 3]) / 2,
            (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2,
            (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2,
          );
          mids.set(kk, m);
          any = true;
        }
      }
    }
    if (!any) break;
    const out: number[] = [];
    for (let t = 0; t < idx.length; t += 3) {
      const v = [idx[t], idx[t + 1], idx[t + 2]];
      const m = [mids.get(key(v[0], v[1])), mids.get(key(v[1], v[2])), mids.get(key(v[2], v[0]))];
      const n = m.filter((x) => x !== undefined).length;
      if (n === 0) out.push(...v);
      else if (n === 3) {
        out.push(v[0], m[0]!, m[2]!, m[0]!, v[1], m[1]!, m[2]!, m[1]!, v[2], m[0]!, m[1]!, m[2]!);
      } else if (n === 1) {
        const k = m.findIndex((x) => x !== undefined);
        const a = v[k];
        const b = v[(k + 1) % 3];
        const c = v[(k + 2) % 3];
        const mm = m[k]!;
        out.push(a, mm, c, mm, b, c);
      } else {
        // two splits: rotate so the unsplit edge is k=2 (c->a): edges (a,b)->m0, (b,c)->m1
        const k = m.findIndex((x) => x === undefined);
        const a = v[(k + 1) % 3];
        const b = v[(k + 2) % 3];
        const c = v[k];
        const m0 = m[(k + 1) % 3]!;
        const m1 = m[(k + 2) % 3]!;
        out.push(m0, b, m1, a, m0, m1, a, m1, c);
      }
    }
    idx = out;
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  r.setIndex(idx);
  pos = [];
  return r;
}

export interface PlateOpts {
  depth?: number;
  bevel?: number;
  bevelSegs?: number;
  maxEdge?: number;
  wearWidth?: number;
  crease?: number;
  map?: (v: THREE.Vector3) => void;
  holes?: boolean;
  curveSegs?: number;
}

/** Flat outline (metres, XY) -> bevelled extrusion -> tessellated -> bent by map() -> creased normals. */
export function plate(shape: THREE.Shape, o: PlateOpts = {}): THREE.BufferGeometry {
  const depth = o.depth ?? 0.02;
  const bevel = o.bevel ?? 0.006;
  const ex = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: lodN(o.bevelSegs ?? 3, 1),
    curveSegments: lodN(o.curveSegs ?? 6, 2),
    steps: 1,
  });
  ex.deleteAttribute('normal');
  ex.deleteAttribute('uv');
  let g = mergeVertices(ex, 1e-5);
  g = tessellate(g, (o.maxEdge ?? 0.02) / Math.max(lod.d, 0.2));
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const outline = shape.extractPoints(8);
  const loops = [outline.shape, ...outline.holes];
  const uv = new Float32Array(p.count * 2);
  const wear = new Float32Array(p.count);
  const ww = o.wearWidth ?? 0.025;
  const v = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    uv[i * 2] = v.x;
    uv[i * 2 + 1] = v.y;
    let best = 1e9;
    for (const l of loops) {
      for (let k = 0; k < l.length; k++) {
        const a = l[k];
        const b = l[(k + 1) % l.length];
        const abx = b.x - a.x;
        const aby = b.y - a.y;
        const t = clamp(((v.x - a.x) * abx + (v.y - a.y) * aby) / (abx * abx + aby * aby + 1e-12));
        const d = Math.hypot(v.x - (a.x + abx * t), v.y - (a.y + aby * t));
        if (d < best) best = d;
      }
    }
    // distance along outline plus the cap-vs-wall height contributes: wall verts have wear 1
    const zEdge = Math.min(Math.abs(v.z + bevel), Math.abs(v.z - depth - bevel * 0));
    wear[i] = clamp(1 - best / ww) * (0.55 + 0.45 * clamp(1 - zEdge / (bevel * 2 + 1e-4)));
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('wear', new THREE.BufferAttribute(wear, 1));
  if (o.map) {
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      o.map(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
  }
  const ni = g.toNonIndexed();
  const c = toCreasedNormals(ni, o.crease ?? 0.75);
  return finish(c);
}

export const bendY = (R: number) => (v: THREE.Vector3) => {
  const th = v.x / R;
  const r = R + v.z;
  v.x = r * Math.sin(th);
  v.z = r * Math.cos(th) - R;
};
export const bendX = (R: number) => (v: THREE.Vector3) => {
  const th = v.y / R;
  const r = R + v.z;
  v.y = r * Math.sin(th);
  v.z = r * Math.cos(th) - R;
};
export const dome = (k: number, w: number, h: number) => (v: THREE.Vector3) => {
  const d = (v.x / w) ** 2 + (v.y / h) ** 2;
  v.z += k * Math.max(0, 1 - d);
};
export function compose(...fns: ((v: THREE.Vector3) => void)[]) {
  return (v: THREE.Vector3) => {
    for (const f of fns) f(v);
  };
}
export const xform = (
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
  scale: number | [number, number, number] = 1,
) => {
  const m = new THREE.Matrix4().compose(
    new V3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')),
    typeof scale === 'number' ? new V3(scale, scale, scale) : new V3(...scale),
  );
  return (v: THREE.Vector3) => {
    v.applyMatrix4(m);
  };
};

/** Shape helpers (metres). */
export function polyShape(pts: [number, number][], r = 0): THREE.Shape {
  const s = new THREE.Shape();
  if (r <= 0) {
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    return s;
  }
  // rounded corners with quadratic curves
  const n = pts.length;
  const pt = (i: number) => pts[(i + n) % n];
  const mix = (a: [number, number], b: [number, number], d: number): [number, number] => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const t = Math.min(0.5, d / L);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  const start = mix(pt(0), pt(1), r);
  s.moveTo(start[0], start[1]);
  for (let i = 1; i <= n; i++) {
    const c = pt(i);
    const a = mix(c, pt(i - 1), r);
    const b = mix(c, pt(i + 1), r);
    s.lineTo(a[0], a[1]);
    s.quadraticCurveTo(c[0], c[1], b[0], b[1]);
  }
  return s;
}

export function rrect(w: number, h: number, r: number, cx = 0, cy = 0): THREE.Shape {
  const s = new THREE.Shape();
  const x = cx - w / 2;
  const y = cy - h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Rounded box built from a bevelled extrusion (no hard box edges). */
export function rbox(
  w: number,
  h: number,
  d: number,
  r = 0.006,
  cornerR?: number,
): THREE.BufferGeometry {
  const rr = Math.min(r, w / 2.2, h / 2.2, d / 2.2);
  const g = plate(rrect(w - rr * 2, h - rr * 2, cornerR ?? rr * 1.5), {
    depth: d - rr * 2,
    bevel: rr,
    bevelSegs: 2,
    maxEdge: 10,
    wearWidth: rr * 3,
    curveSegs: 3,
  });
  g.translate(0, 0, -(d - rr * 2) / 2);
  return g;
}

/** Cylinder along an axis with rounded/bevelled ends. axis: 'x'|'y'|'z' */
export function cyl(
  r: number,
  len: number,
  axis: 'x' | 'y' | 'z' = 'y',
  bevel = 0.004,
  seg = 24,
  r2?: number,
): THREE.BufferGeometry {
  const b = Math.min(bevel, r * 0.5, len * 0.4);
  const rb = r2 ?? r;
  const g = lathe(
    [
      [0.0001, -len / 2],
      [rb - b, -len / 2],
      [rb - b * 0.3, -len / 2 + b * 0.3],
      [rb, -len / 2 + b],
      [(r + rb) / 2, 0],
      [r, len / 2 - b],
      [r - b * 0.3, len / 2 - b * 0.3],
      [r - b, len / 2],
      [0.0001, len / 2],
    ],
    seg,
    { rings: 18 },
  );
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return g;
}

export function sphereGeo(r: number, sx = 1, sy = 1, sz = 1, seg = 32): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, lodN(seg, 8), Math.ceil(lodN(seg, 8) * 0.75));
  g.scale(sx, sy, sz);
  return finish(g);
}

// ---------------------------------------------------------------- patch (parametric surface pillow)

export interface PatchOpts {
  surf: (a: number, b: number) => THREE.Vector3;
  a: [number, number];
  b: [number, number];
  /** per-b override of the a-range, e.g. for tapering outlines */
  aRange?: (b: number) => [number, number];
  na?: number;
  nb?: number;
  height: number;
  bevel: number;
  /** push outward along base normal; 1 = default */
  flip?: boolean;
  wear?: number;
  uvScale?: number;
}

export function patch(o: PatchOpts): THREE.BufferGeometry {
  const na = o.na ?? 28;
  const nb = o.nb ?? 24;
  const pos: number[] = [];
  const uv: number[] = [];
  const wearA: number[] = [];
  const idx: number[] = [];
  const eps = 1e-3;
  const dense = (t: number) => {
    // denser towards edges
    const s = t * 2 - 1;
    return (Math.sign(s) * Math.pow(Math.abs(s), 1.6) + 1) / 2;
  };
  const sgn = o.flip ? -1 : 1;
  for (let j = 0; j <= nb; j++) {
    const bb = lerp(o.b[0], o.b[1], dense(j / nb));
    const [a0, a1] = o.aRange ? o.aRange(bb) : o.a;
    for (let i = 0; i <= na; i++) {
      const aa = lerp(a0, a1, dense(i / na));
      const p = o.surf(aa, bb);
      const da = o
        .surf(aa + eps, bb)
        .sub(o.surf(aa - eps, bb))
        .divideScalar(2 * eps);
      const db = o
        .surf(aa, bb + eps)
        .sub(o.surf(aa, bb - eps))
        .divideScalar(2 * eps);
      const n = da.clone().cross(db).normalize().multiplyScalar(sgn);
      const dA = Math.min(aa - a0, a1 - aa) * da.length();
      const dB = Math.min(bb - o.b[0], o.b[1] - bb) * db.length();
      const d = Math.max(0, Math.min(dA, dB));
      const e = Math.min(1, d / o.bevel);
      const prof = Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e)));
      const h = o.height * prof;
      pos.push(p.x + n.x * h, p.y + n.y * h, p.z + n.z * h);
      uv.push(aa * (o.uvScale ?? 1) * da.length(), bb * (o.uvScale ?? 1) * db.length());
      wearA.push(o.wear ?? clamp(1 - d / (o.bevel * 2.2)));
    }
  }
  const row = na + 1;
  for (let j = 0; j < nb; j++) {
    for (let i = 0; i < na; i++) {
      const a = j * row + i;
      if (o.flip) idx.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
      else idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('wear', new THREE.Float32BufferAttribute(wearA, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return finish(g);
}

// ---------------------------------------------------------------- box UV projection

export function boxUV(g: THREE.BufferGeometry, scale = 1): THREE.BufferGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i) * scale, p.getY(i) * scale);
    else if (ay >= az) uv.setXY(i, p.getX(i) * scale, p.getZ(i) * scale);
    else uv.setXY(i, p.getX(i) * scale, p.getY(i) * scale);
  }
  return g;
}

/** Instanced-look helper: place copies of a geometry using matrices, return merged geo. */
export function scatter(
  base: THREE.BufferGeometry,
  placements: {
    pos: [number, number, number];
    rot?: [number, number, number];
    scale?: number | [number, number, number];
  }[],
): THREE.BufferGeometry {
  return merge(placements.map((p) => transformGeo(finish(base.clone()), p.pos, p.rot, p.scale)));
}

// ---------------------------------------------------------------- part collector

export type Mat = THREE.Material;

export class Parts {
  private map = new Map<THREE.Object3D, Map<Mat, THREE.BufferGeometry[]>>();
  add(joint: THREE.Object3D, mat: Mat, geo: THREE.BufferGeometry, xf?: THREE.Matrix4): this {
    let m = this.map.get(joint);
    if (!m) this.map.set(joint, (m = new Map()));
    let l = m.get(mat);
    if (!l) m.set(mat, (l = []));
    const g = finish(xf ? geo.clone().applyMatrix4(xf) : geo);
    l.push(g);
    return this;
  }
  /** Add a geometry and its mirror image (geometry authored for the -X / right side) to two joints. */
  addPair(right: THREE.Object3D, left: THREE.Object3D, mat: Mat, geo: THREE.BufferGeometry): this {
    this.add(right, mat, geo);
    this.add(left, mat, mirrorX(geo));
    return this;
  }
  flush(): number {
    let tris = 0;
    for (const [joint, mats] of this.map) {
      for (const [mat, list] of mats) {
        const g = list.length === 1 ? list[0] : mergeGeometries(list, false);
        const mesh = new THREE.Mesh(g, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.name = `${joint.name || 'part'}:${mat.name || 'mat'}`;
        joint.add(mesh);
        tris += g.getAttribute('position').count / 3;
      }
    }
    this.map.clear();
    return tris;
  }
}

// ---------------------------------------------------------------- loftZ / region

/** Loft along the Z axis (z = position along the part, w = half width, top/bot = half heights above/below yc). */
export function loftZ(
  keys: { z: number; w: number; top: number; bot: number; yc?: number; p?: number }[],
  seg = 28,
  caps = true,
): THREE.BufferGeometry {
  const rings: Ring[] = keys.map((k) => ({
    y: k.z,
    rx: k.w,
    rf: k.bot,
    rb: k.top,
    cz: -(k.yc ?? 0),
    p: k.p ?? 3,
  }));
  const g = loft(rings, {
    seg,
    rings: Math.max(12, keys.length * 3),
    capTop: caps,
    capBottom: caps,
  });
  g.rotateX(Math.PI / 2);
  return g;
}

/** 2D rounded-rectangle inside-distance (positive inside), metres. */
export function rrSdf(
  px: number,
  py: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  r: number,
): number {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  return -out;
}

/**
 * Carve a raised, bevelled panel out of an existing smooth shell: keeps the triangles whose vertices are
 * inside `sdf` (metres, >0 inside) and pushes them along the vertex normal with a hard-surface edge profile.
 */
export function region(
  src: THREE.BufferGeometry,
  sdf: (p: THREE.Vector3, n: THREE.Vector3) => number,
  height: number,
  bevel = 0.006,
  slack = 0.005,
  uvFn?: (p: THREE.Vector3, n: THREE.Vector3) => [number, number],
): THREE.BufferGeometry {
  const g = finish(src);
  const P = g.getAttribute('position') as THREE.BufferAttribute;
  const N = g.getAttribute('normal') as THREE.BufferAttribute;
  const U = g.getAttribute('uv') as THREE.BufferAttribute;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const wear: number[] = [];
  const p = new V3();
  const n = new V3();
  const ds = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    n.fromBufferAttribute(N, i);
    ds[i] = sdf(p, n);
  }
  const eps = 0.0012;
  interface Vx {
    p: number[];
    n: number[];
    u: number[];
    d: number;
  }
  const emit = (v: Vx) => {
    const e = clamp((v.d - slack) / bevel);
    const h = eps + height * Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e)));
    pos.push(v.p[0] + v.n[0] * h, v.p[1] + v.n[1] * h, v.p[2] + v.n[2] * h);
    nor.push(v.n[0], v.n[1], v.n[2]);
    if (uvFn) {
      const [uu, vv] = uvFn(new V3(v.p[0], v.p[1], v.p[2]), new V3(v.n[0], v.n[1], v.n[2]));
      uv.push(uu, vv);
    } else uv.push(v.u[0], v.u[1]);
    wear.push(clamp(1 - (v.d - slack) / (bevel * 3.2)));
  };
  const mk = (i: number): Vx => ({
    p: [P.getX(i), P.getY(i), P.getZ(i)],
    n: [N.getX(i), N.getY(i), N.getZ(i)],
    u: [U.getX(i), U.getY(i)],
    d: ds[i],
  });
  const lerpV = (a: Vx, b: Vx): Vx => {
    const t = a.d / (a.d - b.d);
    const l = (x: number[], y: number[]) => x.map((v, k) => v + (y[k] - v) * t);
    return { p: l(a.p, b.p), n: l(a.n, b.n), u: l(a.u, b.u), d: 0 };
  };
  for (let t = 0; t < P.count; t += 3) {
    const d0 = ds[t];
    const d1 = ds[t + 1];
    const d2 = ds[t + 2];
    if (d0 <= 0 && d1 <= 0 && d2 <= 0) continue;
    const vs = [mk(t), mk(t + 1), mk(t + 2)];
    let poly: Vx[];
    if (d0 > 0 && d1 > 0 && d2 > 0) poly = vs;
    else {
      poly = [];
      for (let k = 0; k < 3; k++) {
        const a = vs[k];
        const b = vs[(k + 1) % 3];
        if (a.d > 0) poly.push(a);
        if (a.d > 0 !== b.d > 0) poly.push(lerpV(a, b));
      }
    }
    for (let k = 1; k + 1 < poly.length; k++) {
      emit(poly[0]);
      emit(poly[k]);
      emit(poly[k + 1]);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 1));
  if (pos.length) smoothNormals(out);
  return out;
}

export function mergeAll(list: THREE.BufferGeometry[], mirror = false): THREE.BufferGeometry {
  const m = list.length === 1 ? finish(list[0].clone()) : merge(list);
  return mirror ? mirrorX(m) : m;
}
