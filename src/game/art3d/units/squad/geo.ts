/**
 * Chunky hard-surface primitives for the squad: chamfered, optionally tapered boxes (flat-shaded convex
 * hulls, a few dozen triangles each) and a small part builder on top of the kit's merging Builder.
 * Nothing here is round: crisp chamfers are what make the kit read as one art set.
 */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { Builder } from '../../kit/builder';

export interface BoxOpts {
  /** Chamfer size in metres. */
  c?: number;
  /** Top face scale (x, z) relative to the box; bottom is 1 unless `bw`/`bd` are given. */
  tw?: number;
  td?: number;
  bw?: number;
  bd?: number;
  /** Shear the top face along z / x (metres). */
  sz?: number;
  sx?: number;
}

const cache = new Map<string, THREE.BufferGeometry>();

/** Chamfered box centred on the origin, width x height x depth. */
export function cbox(w: number, h: number, d: number, o: BoxOpts = {}): THREE.BufferGeometry {
  const key = [w, h, d, o.c, o.tw, o.td, o.bw, o.bd, o.sz, o.sx].map((v) => v ?? '-').join(',');
  const hit = cache.get(key);
  if (hit) return hit;
  const c = Math.min(o.c ?? 0.015, w / 2.5, h / 2.5, d / 2.5);
  const pts: THREE.Vector3[] = [];
  for (const sy of [-1, 1])
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const k = sy > 0;
        const hx = (w / 2) * (k ? (o.tw ?? 1) : (o.bw ?? 1));
        const hz = (d / 2) * (k ? (o.td ?? 1) : (o.bd ?? 1));
        const ox = k ? (o.sx ?? 0) : 0;
        const oz = k ? (o.sz ?? 0) : 0;
        const y = (sy * h) / 2;
        pts.push(
          new THREE.Vector3(sx * (hx - c) + ox, y, sz * hz + oz),
          new THREE.Vector3(sx * hx + ox, y - sy * c, sz * hz + oz),
          new THREE.Vector3(sx * hx + ox, y, sz * (hz - c) + oz),
        );
      }
  const g = new ConvexGeometry(pts);
  cache.set(key, g);
  return g;
}

/** Convex hull of arbitrary points (for helmets, wedges, hoods). */
export function hull(pts: [number, number, number][]): THREE.BufferGeometry {
  return new ConvexGeometry(pts.map((p) => new THREE.Vector3(...p)));
}

/** Low-poly prism along z (barrels, optics, lenses): `seg` sides. */
export function prism(r0: number, r1: number, len: number, seg = 8): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.rotateX(Math.PI / 2);
  g.rotateZ(Math.PI / seg);
  return g;
}

type V3 = [number, number, number];

/** A part collects boxes per material in a bone's local frame. */
export class Part {
  readonly b = new Builder();
  /** Chamfered box with centre p, euler rotation r. */
  box(m: THREE.Material, size: V3, p: V3, o: BoxOpts = {}, r: V3 = [0, 0, 0]): this {
    this.b.add(m, cbox(size[0], size[1], size[2], o), { p, r });
    return this;
  }
  hull(m: THREE.Material, pts: V3[], p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]): this {
    this.b.add(m, hull(pts), { p, r });
    return this;
  }
  /** Prism along z starting at p, length len. */
  bar(
    m: THREE.Material,
    r0: number,
    r1: number,
    len: number,
    p: V3,
    seg = 8,
    r: V3 = [0, 0, 0],
  ): this {
    this.b.add(m, prism(r0, r1, len, seg), { p, r });
    return this;
  }
  build(): THREE.Group {
    return this.b.build(true);
  }
}
