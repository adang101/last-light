/**
 * Sculpting helpers for the Vael: smooth lofted shells (superellipse sections along an axis), tapered
 * blades and bevelled plates. Everything is built once per unit and kept deliberately low-poly: the
 * silhouette is what the player reads, the bevel/clearcoat sells it.
 */
import * as THREE from 'three';

export interface Sec {
  /** Position along the loft axis (y). */
  y: number;
  rx: number;
  rz: number;
  cx?: number;
  cz?: number;
  /** Superellipse exponent: 2 = ellipse, 3-4 = soft rounded box. */
  n?: number;
}

/** Smooth loft along +y through superellipse sections; ends are capped with crisp flat discs. */
export function loft(secs: Sec[], seg = 16): THREE.BufferGeometry {
  const rings: Sec[] = [];
  const first = secs[0]!;
  const last = secs[secs.length - 1]!;
  const closeFirst = first.rx > 0.002 || first.rz > 0.002;
  const closeLast = last.rx > 0.002 || last.rz > 0.002;
  if (closeFirst) rings.push({ ...first, rx: 0.0005, rz: 0.0005 });
  rings.push(...secs);
  if (closeLast) rings.push({ ...last, rx: 0.0005, rz: 0.0005 });
  const pos: number[] = [];
  const idx: number[] = [];
  const uvs: number[] = [];
  const stride = seg + 1;
  let vAcc = 0;
  rings.forEach((s, i) => {
    if (i > 0) vAcc += Math.abs(s.y - rings[i - 1]!.y) + 0.001;
    const n = s.n ?? 2.4;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const ex = 2 / n;
      pos.push(
        (s.cx ?? 0) + s.rx * Math.sign(c) * Math.pow(Math.abs(c), ex),
        s.y,
        (s.cz ?? 0) + s.rz * Math.sign(sn) * Math.pow(Math.abs(sn), ex),
      );
      uvs.push((j / seg) * 2, vAcc * 2);
    }
  });
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Weld the shading across the uv seam.
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < rings.length; i++) {
    const a = i * stride;
    const b = a + seg;
    const nx = nor.getX(a) + nor.getX(b);
    const ny = nor.getY(a) + nor.getY(b);
    const nz = nor.getZ(a) + nor.getZ(b);
    const l = Math.hypot(nx, ny, nz) || 1;
    nor.setXYZ(a, nx / l, ny / l, nz / l);
    nor.setXYZ(b, nx / l, ny / l, nz / l);
  }
  return g;
}

/** Body of revolution-like shell along y from 0 to len; radius functions of t in [0,1]; ends rounded. */
export function body(
  len: number,
  fn: (t: number) => { rx: number; rz: number; cx?: number; cz?: number; n?: number },
  o: { round0?: number; round1?: number; steps?: number; seg?: number } = {},
): THREE.BufferGeometry {
  const steps = o.steps ?? 10;
  const r0 = (o.round0 ?? 0.25) * len;
  const r1 = (o.round1 ?? 0.25) * len;
  const secs: Sec[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = (1 - Math.cos(Math.PI * u)) / 2;
    const y = t * len;
    const s = fn(t);
    let k = 1;
    if (y < r0) k = Math.sqrt(Math.max(0, 1 - Math.pow((r0 - y) / r0, 2)));
    if (len - y < r1)
      k = Math.min(k, Math.sqrt(Math.max(0, 1 - Math.pow((r1 - (len - y)) / r1, 2))));
    secs.push({ y, ...s, rx: s.rx * k, rz: s.rz * k });
  }
  return loft(secs, o.seg ?? 16);
}

/** Ellipsoid (optionally boxy via n), centred on the origin. */
export function ell(
  rx: number,
  ry: number,
  rz: number,
  n = 2,
  seg = 14,
  steps = 7,
): THREE.BufferGeometry {
  const g = body(ry * 2, () => ({ rx, rz, n }), { round0: 1, round1: 1, steps, seg });
  g.translate(0, -ry, 0);
  return g;
}

/** A limb segment hanging down from its joint at the origin: r0 at the top, r1 at the bottom. */
export function limb(
  len: number,
  r0: number,
  r1: number,
  o: { flat?: number; bulge?: number; n?: number; round?: number } = {},
): THREE.BufferGeometry {
  const f = o.flat ?? 1;
  const g = body(
    len,
    (t) => {
      const r = (r0 + (r1 - r0) * t) * (1 + (o.bulge ?? 0) * Math.sin(Math.PI * t));
      return { rx: r, rz: r * f, n: o.n ?? 2.4 };
    },
    { round0: o.round ?? 0.18, round1: o.round ?? 0.2, steps: 6, seg: 10 },
  );
  g.rotateX(Math.PI);
  g.translate(0, 0, 0);
  return g;
}

/** Catmull-Rom through points. */
export function spline(pts: [number, number][], per = 6): [number, number][] {
  const out: [number, number][] = [];
  const P = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))]!;
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < per; k++) {
      const t = k / per;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const p0 = P(i - 1);
      const p1 = P(i);
      const p2 = P(i + 1);
      const p3 = P(i + 2);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  out.push(pts[pts.length - 1]!);
  return out;
}

/**
 * A tapered curved blade: the path (x,y) is widened by w0 -> w1 (a point at the tip), extruded `thick`
 * with a crisp bevel. `plane` "zy" lays the profile in the side view (path = [z,y]).
 */
export function blade(
  path: [number, number][],
  w0: number,
  w1: number,
  thick: number,
  o: { plane?: 'xy' | 'zy'; bevel?: number; per?: number; ease?: number } = {},
): THREE.BufferGeometry {
  const p = spline(path, o.per ?? 4);
  const L: [number, number][] = [];
  const R: [number, number][] = [];
  const ease = o.ease ?? 1;
  for (let i = 0; i < p.length; i++) {
    const a = p[Math.max(0, i - 1)]!;
    const b = p[Math.min(p.length - 1, i + 1)]!;
    let tx = b[0] - a[0];
    let ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    const t = i / (p.length - 1);
    const w =
      (w0 + (w1 - w0) * Math.pow(t, ease)) * 0.5 * (t > 0.88 ? 1 - ((t - 0.88) / 0.12) * 0.9 : 1);
    L.push([p[i]![0] - ty * w, p[i]![1] + tx * w]);
    R.push([p[i]![0] + ty * w, p[i]![1] - tx * w]);
  }
  const pts = [...L, ...R.reverse()];
  const shape = new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1])));
  const bevel = Math.min(o.bevel ?? thick * 0.28, thick * 0.45);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, thick - bevel * 2),
    bevelEnabled: bevel > 0.001,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments: 1,
    curveSegments: 1,
  });
  g.translate(0, 0, -(thick - bevel * 2) / 2);
  g.computeVertexNormals();
  if (o.plane === 'zy') g.rotateY(-Math.PI / 2);
  return g;
}

/** Convex polygon plate with bevel; pts in the xy plane. */
export function plate(pts: [number, number][], thick: number, bevel = 0.02): THREE.BufferGeometry {
  const shape = new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1])));
  const b = Math.min(bevel, thick * 0.45);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, thick - b * 2),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments: 4,
  });
  g.translate(0, 0, -(thick - b * 2) / 2);
  return g;
}

/** Turn a y-axis loft into a z-axis one (head, torso lying forward). */
export function alongZ(g: THREE.BufferGeometry): THREE.BufferGeometry {
  g.rotateX(Math.PI / 2);
  return g;
}
