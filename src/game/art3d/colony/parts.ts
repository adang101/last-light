/** Small placement helpers over the shared geometry Builder: positions are bottom-centre, in model units. */
import * as THREE from 'three';
import { Builder, cyl } from '../kit/builder';

export class Parts {
  readonly b = new Builder();

  /** Box with its bottom centre at (cx, y0, cz). */
  box(
    m: THREE.Material,
    cx: number,
    y0: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    o: { rx?: number; ry?: number; rz?: number; r?: number } = {},
  ): this {
    this.b.box(
      m,
      w,
      h,
      d,
      { p: [cx, y0 + h / 2, cz], r: [o.rx ?? 0, o.ry ?? 0, o.rz ?? 0] },
      o.r ?? 0.012,
    );
    return this;
  }

  /** Box between two corners (x0..x1, y0..y1, z0..z1). */
  span(
    m: THREE.Material,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    r = 0.01,
  ): this {
    return this.box(m, (x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, { r });
  }

  /** Upright cylinder. */
  tube(
    m: THREE.Material,
    cx: number,
    y0: number,
    cz: number,
    r: number,
    h: number,
    seg = 10,
    rTop = r,
  ): this {
    this.b.add(m, cyl(rTop, r, h, seg), { p: [cx, y0 + h / 2, cz] });
    return this;
  }

  /** Cylinder lying along x, centred at (cx, cy, cz). */
  pipeX(
    m: THREE.Material,
    cx: number,
    cy: number,
    cz: number,
    r: number,
    len: number,
    seg = 8,
  ): this {
    this.b.add(m, cyl(r, r, len, seg), { p: [cx, cy, cz], r: [0, 0, Math.PI / 2] });
    return this;
  }

  /** Cylinder lying along z (towards the camera), centred at (cx, cy, cz). */
  pipeZ(
    m: THREE.Material,
    cx: number,
    cy: number,
    cz: number,
    r: number,
    len: number,
    seg = 8,
  ): this {
    this.b.add(m, cyl(r, r, len, seg), { p: [cx, cy, cz], r: [Math.PI / 2, 0, 0] });
    return this;
  }

  cone(m: THREE.Material, cx: number, y0: number, cz: number, r: number, h: number, seg = 6): this {
    this.b.add(m, new THREE.ConeGeometry(r, h, seg), { p: [cx, y0 + h / 2, cz] });
    return this;
  }

  /** Low-poly rock / blob. */
  blob(
    m: THREE.Material,
    cx: number,
    cy: number,
    cz: number,
    r: number,
    sy = 1,
    detail = 0,
    ry = 0,
  ): this {
    this.b.add(m, new THREE.IcosahedronGeometry(r, detail), {
      p: [cx, cy, cz],
      s: [1, sy, 1],
      r: [0, ry, 0],
    });
    return this;
  }

  build(shadows = true): THREE.Group {
    return this.b.build(shadows);
  }
}
