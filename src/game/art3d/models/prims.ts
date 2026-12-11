/**
 * Hard-surface helpers. Everything is FACETED: chamfered boxes, tapered boxes, wedges, low-sided prisms,
 * extruded polygons and low-poly icosahedra. Materials render with flat shading, so each plane reads as
 * a cut plate. (Legacy names such as sphere/torus/lathe/capsule now return low-poly faceted solids.)
 */
import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  LatheGeometry,
  Material,
  Mesh,
  OctahedronGeometry,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  CatmullRomCurve3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function mesh(geo: BufferGeometry, mat: Material, shadow = true): Mesh {
  const m = new Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}

/** Chamfered box (w x h x d), one-segment bevel of size r: flat planes with a cut edge. */
export function box(w: number, h: number, d: number, r: number, mat: Material, _seg = 1): Mesh {
  void _seg;
  const rr = Math.min(r, w / 2 - 0.0005, h / 2 - 0.0005, d / 2 - 0.0005);
  return mesh(rr > 0.0008 ? new RoundedBoxGeometry(w, h, d, 1, rr) : boxGeo(w, h, d), mat);
}

function boxGeo(w: number, h: number, d: number): BufferGeometry {
  return frustumGeo(w, d, w, d, h);
}

/**
 * Tapered box: width/depth `wTop`x`dTop` at +y and `wBot`x`dBot` at -y, centred. Non-indexed with per
 * face normals (hard facets). `shear` shifts the top in z (for raked plates).
 */
export function frustumGeo(
  wTop: number,
  dTop: number,
  wBot: number,
  dBot: number,
  h: number,
  shear = 0,
): BufferGeometry {
  const t = h / 2;
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const A = [
    v(-wTop / 2, t, -dTop / 2 + shear),
    v(wTop / 2, t, -dTop / 2 + shear),
    v(wTop / 2, t, dTop / 2 + shear),
    v(-wTop / 2, t, dTop / 2 + shear),
  ];
  const B = [
    v(-wBot / 2, -t, -dBot / 2),
    v(wBot / 2, -t, -dBot / 2),
    v(wBot / 2, -t, dBot / 2),
    v(-wBot / 2, -t, dBot / 2),
  ];
  const quads: [Vector3, Vector3, Vector3, Vector3][] = [
    [A[3]!, A[2]!, A[1]!, A[0]!], // top
    [B[0]!, B[1]!, B[2]!, B[3]!], // bottom
    [B[3]!, B[2]!, A[2]!, A[3]!], // +z
    [B[1]!, B[0]!, A[0]!, A[1]!], // -z
    [B[2]!, B[1]!, A[1]!, A[2]!], // +x
    [B[0]!, B[3]!, A[3]!, A[0]!], // -x
  ];
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const tri = new Vector3();
  const e1 = new Vector3();
  for (const q of quads) {
    e1.subVectors(q[1], q[0]);
    tri.subVectors(q[3], q[0]);
    const n = new Vector3().crossVectors(e1, tri).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const p = q[i]!;
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      uv.push(i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  return g;
}

/** Tapered box mesh (see frustumGeo). Optional `edge` adds a chamfer-like inset by using a bevel box when untapered. */
export function tbox(
  wTop: number,
  dTop: number,
  wBot: number,
  dBot: number,
  h: number,
  mat: Material,
  shear = 0,
): Mesh {
  return mesh(frustumGeo(wTop, dTop, wBot, dBot, h, shear), mat);
}

/** Triangular prism: a ramp rising from -z (zero height) to +z (full height h), width w, depth d. */
export function wedge(w: number, h: number, d: number, mat: Material): Mesh {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  // Vertices: bottom front/back, top back.
  const P = [
    [-hw, -hh, -hd],
    [hw, -hh, -hd],
    [hw, -hh, hd],
    [-hw, -hh, hd],
    [-hw, hh, hd],
    [hw, hh, hd],
  ];
  const faces: number[][] = [
    [0, 1, 2, 3], // bottom (faces down)
    [3, 2, 5, 4], // back (+z)
    [0, 3, 4], // -x side
    [1, 5, 2], // +x side
    [0, 4, 5, 1], // slope
  ];
  const pos: number[] = [];
  const uv: number[] = [];
  const nor: number[] = [];
  const add = (a: number[], b: number[], c: number[]) => {
    const A = new Vector3(...(a as [number, number, number]));
    const B = new Vector3(...(b as [number, number, number]));
    const C = new Vector3(...(c as [number, number, number]));
    const n = new Vector3().crossVectors(B.clone().sub(A), C.clone().sub(A)).normalize();
    for (const [p, u] of [
      [A, [0, 0]],
      [B, [1, 0]],
      [C, [1, 1]],
    ] as [Vector3, number[]][]) {
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      uv.push(u[0]!, u[1]!);
    }
  };
  // Wind each face so normals point outward (checked against centroid).
  for (const f of faces) {
    const pts = f.map((i) => P[i]!);
    const c = new Vector3();
    for (const p of pts) c.add(new Vector3(...(p as [number, number, number])));
    c.divideScalar(pts.length);
    const n = new Vector3().crossVectors(
      new Vector3(...(pts[1]! as [number, number, number])).sub(
        new Vector3(...(pts[0]! as [number, number, number])),
      ),
      new Vector3(...(pts[2]! as [number, number, number])).sub(
        new Vector3(...(pts[0]! as [number, number, number])),
      ),
    );
    const flip = n.dot(c) < 0;
    const ordered = flip ? [...pts].reverse() : pts;
    for (let i = 1; i < ordered.length - 1; i++) add(ordered[0]!, ordered[i]!, ordered[i + 1]!);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  return mesh(g, mat);
}

/** Low-sided prism / cone along y (default 6 sides). */
export function cyl(rTop: number, rBot: number, h: number, mat: Material, seg = 6): Mesh {
  return mesh(new CylinderGeometry(rTop, rBot, h, Math.min(seg, 8), 1), mat);
}

/** Legacy "capsule": a hex prism of the same overall length (straight segment + 2r). */
export function capsule(r: number, len: number, mat: Material, _seg = 6): Mesh {
  void _seg;
  return mesh(new CylinderGeometry(r, r, len + 2 * r, 6, 1), mat);
}

/** Legacy "sphere": a low-poly icosahedron (20 faces) scaled to an ellipsoid-ish gem. */
export function sphere(r: number, mat: Material, sx = 1, sy = 1, sz = 1, _seg = 0): Mesh {
  void _seg;
  const m = mesh(new IcosahedronGeometry(r, 0), mat);
  m.scale.set(sx, sy, sz);
  return m;
}

/** Octahedral crystal (8 faces), stretchable. */
export function crystal(r: number, mat: Material, sx = 1, sy = 1, sz = 1): Mesh {
  const m = mesh(new OctahedronGeometry(r, 0), mat);
  m.scale.set(sx, sy, sz);
  return m;
}

/** Faceted rock: low-poly icosahedron, vertices jittered deterministically for an irregular cut. */
export function rock(r: number, mat: Material, seed = 1, detail = 0): Mesh {
  const g = new IcosahedronGeometry(r, detail);
  const p = g.attributes.position as BufferAttribute;
  // Jitter shared vertices consistently (same position -> same offset).
  const cache = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let k = cache.get(key);
    if (k === undefined) {
      k =
        0.72 + 0.5 * Math.abs(Math.sin(i * 12.9898 + seed * 78.233 + p.getX(i) * 43.7) * 0.5 + 0.5);
      cache.set(key, k);
    }
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return mesh(g, mat);
}

/** Low-poly ring (replaces smooth tori): 8 segments, 4-sided tube. */
export function torus(r: number, tube: number, mat: Material, arc = Math.PI * 2): Mesh {
  return mesh(new TorusGeometry(r, tube, 4, 8, arc), mat);
}

/** Lathe around y from (radius, y) points, cut to at most 12 facets. */
export function lathe(points: [number, number][], mat: Material, seg = 8): Mesh {
  return mesh(
    new LatheGeometry(
      points.map(([x, y]) => new Vector2(x, y)),
      Math.min(seg, 12),
    ),
    mat,
  );
}

/** Extruded polygon (in the xy plane, extruded along +z by `depth`, centred in z) with a bevel. */
export function plate(pts: [number, number][], depth: number, bevel: number, mat: Material): Mesh {
  const s = new Shape();
  pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();
  const g = new ExtrudeGeometry(s, {
    depth: Math.max(0.0005, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 1,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return mesh(g, mat);
}

export function tube(
  pts: [number, number, number][],
  r: number,
  mat: Material,
  seg = 24,
  shadow = false,
): Mesh {
  const curve = new CatmullRomCurve3(pts.map(([x, y, z]) => new Vector3(x, y, z)));
  return mesh(new TubeGeometry(curve, Math.min(seg, 7), r, 4, false), mat, shadow);
}

export function at<T extends { position: Vector3 }>(o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  return o;
}

export function group(...children: (Mesh | Group)[]): Group {
  const g = new Group();
  for (const c of children) g.add(c);
  return g;
}

const DOWN = new Vector3(0, -1, 0);

/**
 * Two-bone IK in the parent space of `upper` (whose position is the shoulder/hip joint). The limb
 * hangs along -Y in its rest pose; `lower` is a child of `upper` at (0, -l1, 0).
 */
export function solveLimb(
  upper: Group,
  lower: Group,
  l1: number,
  l2: number,
  target: Vector3,
  pole: Vector3,
): Vector3 {
  const s = upper.position;
  const d = target.clone().sub(s);
  const dist = Math.min(Math.max(d.length(), Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.001);
  const dir = d.normalize();
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const p = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
  if (p.lengthSq() < 1e-6) p.set(0, 0, 1).sub(dir.clone().multiplyScalar(dir.z));
  p.normalize();
  const elbow = s.clone().add(dir.clone().multiplyScalar(a)).add(p.multiplyScalar(h));
  const wrist = s.clone().add(dir.clone().multiplyScalar(dist));
  const q1 = new Quaternion().setFromUnitVectors(DOWN, elbow.clone().sub(s).normalize());
  const q2 = new Quaternion().setFromUnitVectors(DOWN, wrist.clone().sub(elbow).normalize());
  upper.quaternion.copy(q1);
  lower.quaternion.copy(q1.clone().invert().multiply(q2));
  return wrist;
}

/**
 * Tapered limb / garment block, centred, along y. `rTop`/`rBot` are half-widths; `sz` scales depth.
 * Four-sided (boxy) by default; `o.sides` > 4 gives a hex/octagonal prism for vael limbs.
 */
export function taper(
  rTop: number,
  rBot: number,
  len: number,
  mat: Material,
  o: { folds?: number; seg?: number; sz?: number; phase?: number; sides?: number } = {},
): Mesh {
  const sz = o.sz ?? 1;
  if ((o.sides ?? 4) <= 4) return tbox(rTop * 2, rTop * 2 * sz, rBot * 2, rBot * 2 * sz, len, mat);
  const m = mesh(new CylinderGeometry(rTop, rBot, len, o.sides, 1), mat);
  m.scale.z = sz;
  return m;
}

/** Faceted dome / partial shell (legacy callers): a 8-sided, 2-ring cap, thetaLen of a hemisphere = PI/2. */
export function shell(
  r: number,
  mat: Material,
  o: {
    phiStart?: number;
    phiLen?: number;
    thetaStart?: number;
    thetaLen?: number;
    sx?: number;
    sy?: number;
    sz?: number;
  },
): Mesh {
  const m = mesh(
    new SphereGeometry(
      r,
      8,
      3,
      o.phiStart ?? 0,
      o.phiLen ?? Math.PI * 2,
      o.thetaStart ?? 0,
      o.thetaLen ?? Math.PI,
    ),
    mat,
  );
  m.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  return m;
}

export interface Ring {
  /** Height of the ring along y. */
  y: number;
  /** Half-width (x) and half-depth (z). */
  rx: number;
  rz: number;
  /** Centre offset of the ring. */
  cx?: number;
  cz?: number;
}

/**
 * Lofted faceted solid through a stack of elliptical rings (bottom to top), with flat per-face
 * normals: the building block for torsos, limbs, heads and boots so the body is shaped like a person
 * rather than a stack of boxes. `sides` is the facet count around the ring; capped ends.
 */
export function loft(rings: Ring[], mat: Material, sides = 8, o: { rot?: number } = {}): Mesh {
  const rot = o.rot ?? Math.PI / sides;
  const pts = rings.map((r) => {
    const row: Vector3[] = [];
    for (let k = 0; k < sides; k++) {
      const a = rot + (k / sides) * Math.PI * 2;
      row.push(
        new Vector3((r.cx ?? 0) + Math.sin(a) * r.rx, r.y, (r.cz ?? 0) + Math.cos(a) * r.rz),
      );
    }
    return row;
  });
  const pos: number[] = [];
  const uv: number[] = [];
  const tri = (a: Vector3, b: Vector3, c: Vector3) => {
    for (const p of [a, b, c]) {
      pos.push(p.x, p.y, p.z);
      uv.push(p.x + p.z, p.y);
    }
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const A = pts[i] as Vector3[];
    const B = pts[i + 1] as Vector3[];
    for (let k = 0; k < sides; k++) {
      const k2 = (k + 1) % sides;
      tri(A[k] as Vector3, A[k2] as Vector3, B[k] as Vector3);
      tri(A[k2] as Vector3, B[k2] as Vector3, B[k] as Vector3);
    }
  }
  const cap = (row: Vector3[], y: number, up: boolean) => {
    const c = new Vector3(0, y, 0);
    for (const p of row) {
      c.x += p.x / sides;
      c.z += p.z / sides;
    }
    for (let k = 0; k < sides; k++) {
      const a = row[k] as Vector3;
      const b = row[(k + 1) % sides] as Vector3;
      if (up) tri(c, a, b);
      else tri(c, b, a);
    }
  };
  cap(pts[0] as Vector3[], (rings[0] as Ring).y, false);
  cap(pts[pts.length - 1] as Vector3[], (rings[rings.length - 1] as Ring).y, true);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  return mesh(g, mat);
}
