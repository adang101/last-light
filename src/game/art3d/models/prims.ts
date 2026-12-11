/** Small helpers for building hard-surface models from bevelled primitives. */
import {
  CapsuleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Material,
  Mesh,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  CatmullRomCurve3,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function mesh(geo: BufferGeometry, mat: Material, shadow = true): Mesh {
  const m = new Mesh(geo, mat);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}

/** Bevelled box (w x h x d), radius r. */
export function box(w: number, h: number, d: number, r: number, mat: Material, seg = 3): Mesh {
  return mesh(
    new RoundedBoxGeometry(
      w,
      h,
      d,
      seg,
      Math.min(r, w / 2 - 0.0005, h / 2 - 0.0005, d / 2 - 0.0005),
    ),
    mat,
  );
}

/** Capsule from its centre; `len` is the straight segment (total length = len + 2r). */
export function capsule(r: number, len: number, mat: Material, seg = 14): Mesh {
  return mesh(new CapsuleGeometry(r, len, 6, seg), mat);
}

export function cyl(rTop: number, rBot: number, h: number, mat: Material, seg = 18): Mesh {
  return mesh(new CylinderGeometry(rTop, rBot, h, seg, 1), mat);
}

export function sphere(r: number, mat: Material, sx = 1, sy = 1, sz = 1, seg = 20): Mesh {
  const m = mesh(new SphereGeometry(r, seg, Math.ceil(seg * 0.7)), mat);
  m.scale.set(sx, sy, sz);
  return m;
}

/** Partial sphere shell (dome, visor band, shoulder cap). */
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
      28,
      16,
      o.phiStart ?? 0,
      o.phiLen ?? Math.PI * 2,
      o.thetaStart ?? 0,
      o.thetaLen ?? Math.PI,
    ),
    mat,
  );
  m.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  (m.material as Material).side = (mat as Material).side;
  return m;
}

export function torus(r: number, tube: number, mat: Material, arc = Math.PI * 2): Mesh {
  return mesh(new TorusGeometry(r, tube, 8, 28, arc), mat);
}

/** Lathe around y from (radius, y) points. */
export function lathe(points: [number, number][], mat: Material, seg = 24): Mesh {
  return mesh(
    new LatheGeometry(
      points.map(([x, y]) => new Vector2(x, y)),
      seg,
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
    bevelSegments: 2,
    curveSegments: 6,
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
  return mesh(new TubeGeometry(curve, seg, r, 6, false), mat, shadow);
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
 * A tapered, rounded-ended limb or garment (a lathe about y, centred, elliptical via `sz`), with
 * optional cloth folds. `rTop` is the radius at +y.
 */
export function taper(
  rTop: number,
  rBot: number,
  len: number,
  mat: Material,
  o: { folds?: number; seg?: number; sz?: number; phase?: number } = {},
): Mesh {
  const n = 9;
  const folds = o.folds ?? 0;
  const phase = o.phase ?? 0;
  const pts: [number, number][] = [
    [0.0001, -len / 2],
    [rBot * 0.62, -len / 2 + rBot * 0.12],
    [rBot * 0.93, -len / 2 + rBot * 0.42],
  ];
  const y0 = -len / 2 + rBot * 0.42;
  const y1 = len / 2 - rTop * 0.42;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const r = (rBot + (rTop - rBot) * t) * (1 + folds * Math.sin(t * 11 + phase));
    pts.push([r, y0 + (y1 - y0) * t]);
  }
  pts.push(
    [rTop * 0.93, len / 2 - rTop * 0.42],
    [rTop * 0.62, len / 2 - rTop * 0.12],
    [0.0001, len / 2],
  );
  const m = lathe(pts, mat, o.seg ?? 14);
  if (o.sz) m.scale.z = o.sz;
  return m;
}
