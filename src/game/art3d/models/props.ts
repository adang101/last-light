/**
 * Cover and props: the Cinder colony built from familiar human things. Half cover is low and
 * improvised (concrete jersey barriers, sandbag emplacements, crates, pallets and drums); full cover is
 * a shipping container, a prefab hut or a wrecked canvas-top truck. Every builder returns a Group on the
 * ground (y = 0) centred on a 1x1 tile, long axis along z (the caller turns it). Heights follow
 * iso.tileHeight via LEVEL_H: half cover ~0.5 level, full ~1 level. Surfaces are plain: flat paint,
 * concrete, wood and canvas, with rust streaks and edge chips only where they would really form.
 */
import { Group, Mesh, PlaneGeometry } from 'three';
import type { TileType } from '../../../shared/battle';
import { LEVEL_H } from '../camera';
import type { MaterialLib } from '../materials';
import { numberDecal, decalTexture, drawChevron } from '../materials';
import { at, box, cyl, plate, tbox, wedge } from './prims';

export { tileHash, variantFor, VARIANTS } from '../shared';
import { tileHash } from '../shared';

function decalQuad(
  m: MaterialLib,
  name: string,
  tex: import('three').Texture,
  w: number,
  h: number,
): Mesh {
  return new Mesh(new PlaneGeometry(w, h), m.decal(name, tex));
}

/** A standing drum with two rolling hoops and a bung. */
function drum(m: MaterialLib, color: number, x: number, z: number, h = 0.56, rot = 0): Group {
  const g = new Group();
  const mat = m.paint(color, { seed: Math.round(color % 97), wear: 0.8, streaks: 2 });
  g.add(at(cyl(0.15, 0.15, h, mat, 10), 0, h / 2, 0));
  for (const y of [0.22, h - 0.22]) g.add(at(cyl(0.157, 0.157, 0.022, mat, 10), 0, y, 0));
  g.add(at(cyl(0.14, 0.14, 0.012, m.steel(), 10), 0, h + 0.004, 0));
  g.add(at(cyl(0.022, 0.022, 0.016, m.blackMetal(), 6), 0.06, h + 0.016, -0.04));
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  return g;
}

/** A shipping pallet: three stringers and a deck of boards. */
function pallet(m: MaterialLib, x: number, z: number, ry = 0, w = 0.44, d = 0.44): Group {
  const g = new Group();
  const wood = m.wood(0x7e6644, 11);
  for (const s of [-1, 0, 1])
    g.add(at(box(0.05, 0.05, d, 0.004, wood), s * (w / 2 - 0.03), 0.025, 0));
  for (let i = 0; i < 5; i++)
    g.add(at(box(w, 0.02, 0.07, 0.003, wood), 0, 0.06, (i - 2) * (d / 4.6)));
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  return g;
}

/** A wooden crate with corner battens and a stencil. */
function crate(
  m: MaterialLib,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  ry = 0,
  marked = true,
): Group {
  const g = new Group();
  const wood = m.wood(0x8a7048, 7);
  const batten = m.wood(0x6a5434, 9);
  g.add(at(box(w, h, d, 0.008, wood), 0, h / 2, 0));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      g.add(
        at(
          box(0.026, h + 0.01, 0.026, 0.004, batten),
          sx * (w / 2 - 0.004),
          h / 2,
          sz * (d / 2 - 0.004),
        ),
      );
  g.add(at(box(w + 0.01, 0.026, d + 0.01, 0.004, batten), 0, h * 0.78, 0));
  g.add(at(box(w + 0.01, 0.026, d + 0.01, 0.004, batten), 0, h * 0.22, 0));
  if (marked) {
    const t = decalQuad(m, 'crate', numberDecal('CDC'), w * 0.5, w * 0.19);
    t.position.set(0, h * 0.5, d / 2 + 0.006);
    g.add(t);
  }
  g.position.set(x, y, z);
  g.rotation.y = ry;
  return g;
}

/** A sandbag: a soft chamfered pillow, a little off true so the wall looks hand-stacked. */
function bag(
  m: MaterialLib,
  x: number,
  y: number,
  z: number,
  ry: number,
  seed: number,
  len = 0.3,
): Mesh {
  const t = tileHash(seed, 1, 3);
  const b = box(len, 0.14, 0.2, 0.05, m.sandbag());
  b.position.set(x, y + 0.07, z);
  b.rotation.set((t - 0.5) * 0.08, ry + (t - 0.5) * 0.18, (tileHash(seed, 2, 5) - 0.5) * 0.08);
  b.scale.y = 0.94 + t * 0.14;
  return b;
}

/** Half-height cover: jersey barriers, a sandbag emplacement, or crates on a pallet with a drum. */
function halfCover(m: MaterialLib, v: number, along: boolean): Group {
  const g = new Group();
  const H = 0.5 * LEVEL_H;
  if (v === 0) {
    // Two concrete jersey barriers end to end, one knocked slightly askew, with a worn stencil.
    const profile: [number, number][] = [
      [-0.25, 0],
      [0.25, 0],
      [0.25, 0.07],
      [0.15, 0.25],
      [0.1, H],
      [-0.1, H],
      [-0.15, 0.25],
      [-0.25, 0.07],
    ];
    for (const [i, zc] of [-0.235, 0.235].entries()) {
      const b = plate(profile, 0.45, 0.012, m.concrete());
      b.position.set(i === 1 ? 0.01 : 0, 0, zc);
      b.rotation.y = i === 1 ? 0.06 : 0;
      g.add(b);
      // Forklift slots through the base.
      g.add(at(box(0.5, 0.04, 0.05, 0.004, m.blackMetal()), 0, 0.035, zc + (i === 1 ? 0.0 : 0.0)));
    }
    const num = decalQuad(m, 'jnum', numberDecal('14'), 0.2, 0.15);
    num.position.set(0.168, 0.24, -0.235);
    num.rotation.y = Math.PI / 2;
    num.rotation.z = 0.0;
    num.rotation.x = 0.0;
    g.add(num);
    // A rusty bent rebar stub and a drift of dust at the foot.
    g.add(at(cyl(0.008, 0.008, 0.16, m.rustySteel(), 5), -0.04, H + 0.07, -0.34));
    g.rotation.y = along ? 0 : Math.PI / 2;
  } else if (v === 1) {
    // Sandbag emplacement: a stacked wall with a short return at one end.
    for (let row = 0; row < 3; row++) {
      const n = row % 2 ? 3 : 4;
      for (let i = 0; i < n; i++) {
        const len = row % 2 ? 0.3 : 0.24;
        const z = (i - (n - 1) / 2) * (row % 2 ? 0.3 : 0.24);
        g.add(bag(m, 0.0, row * 0.125, z, Math.PI / 2, i * 7 + row * 3, len));
      }
    }
    for (let row = 0; row < 2; row++)
      for (let i = 0; i < 2 - row; i++)
        g.add(bag(m, 0.2 + i * 0.28 + row * 0.05, row * 0.125, 0.4, 0.0, i * 5 + row * 11 + 40));
    g.rotation.y = along ? 0 : Math.PI / 2;
  } else {
    // Crates on a pallet with a fuel drum beside them.
    g.add(pallet(m, -0.12, 0.0, 0.1, 0.5, 0.5));
    g.add(crate(m, -0.12, 0.08, 0.0, 0.4, 0.26, 0.4, 0.1));
    g.add(crate(m, -0.1, 0.34, -0.02, 0.3, 0.2, 0.34, 0.35));
    g.add(drum(m, 0x55603e, 0.27, 0.22, 0.52));
    g.add(crate(m, 0.26, 0.0, -0.26, 0.26, 0.22, 0.3, -0.25, false));
    g.rotation.y = along ? 0 : Math.PI / 2;
  }
  return g;
}

/** A corrugated prefab hut with a gable roof, door, step, window and stove pipe. */
function hut(m: MaterialLib): Group {
  const g = new Group();
  const W = 0.62;
  const L = 0.9;
  const wallH = 0.7;
  const wall = m.paint(0x9a927a, { ribs: 12, seed: 21, streaks: 3, wear: 0.6 });
  const roofMat = m.paint(0x6f7266, { ribs: 10, seed: 23, streaks: 2 });
  g.add(at(box(W, wallH, L, 0.012, wall), 0, wallH / 2 + 0.05, 0));
  // Raised timber sill.
  g.add(at(box(W + 0.03, 0.05, L + 0.03, 0.006, m.wood(0x6a5434, 9)), 0, 0.025, 0));
  // Gable roof with an overhang: a triangular prism along z.
  const roof = plate(
    [
      [-W / 2 - 0.05, 0],
      [W / 2 + 0.05, 0],
      [0.0, 0.2],
    ],
    L + 0.1,
    0.008,
    roofMat,
  );
  roof.position.set(0, wallH + 0.05, 0);
  g.add(roof);
  g.add(at(box(0.03, 0.03, L + 0.1, 0.004, m.rustySteel()), 0, wallH + 0.25, 0));
  // Door with a frame and step on the +x side, window on the -x side.
  g.add(
    at(box(0.016, 0.44, 0.22, 0.004, m.paint(0x5b5f4a, { seed: 3 })), W / 2 + 0.006, 0.3, 0.18),
  );
  g.add(at(box(0.01, 0.48, 0.25, 0.004, m.wood(0x6a5434, 9)), W / 2 + 0.002, 0.31, 0.18));
  g.add(at(box(0.1, 0.04, 0.26, 0.004, m.concrete()), W / 2 + 0.05, 0.02, 0.18));
  g.add(at(box(0.02, 0.022, 0.03, 0.003, m.steel()), W / 2 + 0.018, 0.3, 0.1));
  g.add(at(box(0.016, 0.2, 0.3, 0.004, m.wood(0x6a5434, 9)), -W / 2 - 0.006, 0.42, -0.1));
  g.add(at(box(0.012, 0.16, 0.26, 0.003, m.lens('smoke')), -W / 2 - 0.012, 0.42, -0.1));
  // Stove pipe and a roof vent.
  g.add(at(cyl(0.028, 0.028, 0.2, m.blackMetal(), 8), -0.14, wallH + 0.24, 0.28));
  g.add(at(cyl(0.04, 0.04, 0.02, m.blackMetal(), 8), -0.14, wallH + 0.35, 0.28));
  // A stencilled unit number, one of the few markings.
  const id = decalQuad(m, 'hutid', numberDecal('B-2'), 0.14, 0.09);
  id.position.set(W / 2 + 0.008, 0.52, -0.22);
  id.rotation.y = Math.PI / 2;
  g.add(id);
  return g;
}

/** A wrecked canvas-top cargo truck: cab, hood, chassis, bed with a torn tilt, one tyre flat. */
function truck(m: MaterialLib): Group {
  const g = new Group();
  const body = m.paint(0x5a6141, { seed: 31, streaks: 3, wear: 0.9 });
  const dark = m.blackMetal();
  const tire = m.rubber();
  const canvas = m.cloth('tilt', 0x8a8362, 77);
  // Chassis rails and axles.
  for (const s of [-1, 1]) g.add(at(box(0.05, 0.07, 0.92, 0.006, dark), s * 0.14, 0.2, 0.0));
  for (const z of [-0.3, 0.3]) g.add(at(box(0.5, 0.04, 0.05, 0.004, dark), 0, 0.15, z));
  // Wheels (the front right one flat and sunk).
  for (const [x, z] of [
    [-0.26, 0.3],
    [0.26, 0.3],
    [-0.26, -0.3],
    [0.26, -0.3],
  ] as const) {
    const flat = x > 0 && z > 0;
    const r = flat ? 0.14 : 0.16;
    const w = at(cyl(r, r, 0.1, tire, 10), x, r, z);
    w.rotation.z = Math.PI / 2;
    g.add(w);
    const hub = at(cyl(0.07, 0.07, 0.108, m.steel(), 8), x, r, z);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);
  }
  // Cab with a windscreen, door line, mirror and roof.
  g.add(at(box(0.46, 0.46, 0.34, 0.016, body), 0, 0.5, 0.2));
  g.add(at(box(0.44, 0.04, 0.34, 0.01, body), 0, 0.74, 0.2));
  const glass = m.blackGlass();
  g.add(at(box(0.38, 0.17, 0.012, 0.004, glass), 0, 0.6, 0.375));
  for (const s of [-1, 1]) {
    g.add(at(box(0.012, 0.15, 0.17, 0.003, glass), s * 0.234, 0.6, 0.2));
    g.add(at(box(0.012, 0.32, 0.006, 0.002, dark), s * 0.234, 0.46, 0.1));
    g.add(at(box(0.03, 0.12, 0.03, 0.005, dark), s * 0.27, 0.62, 0.36));
  }
  // Hood, grille, bumper and headlights.
  g.add(at(box(0.44, 0.2, 0.26, 0.014, body), 0, 0.4, 0.47));
  g.add(at(box(0.36, 0.14, 0.012, 0.003, dark), 0, 0.4, 0.605));
  g.add(at(box(0.52, 0.06, 0.05, 0.008, m.steel()), 0, 0.24, 0.62));
  for (const s of [-1, 1])
    g.add(at(box(0.07, 0.06, 0.02, 0.004, s > 0 ? m.lens('amber') : dark), s * 0.17, 0.46, 0.605));
  // Bed: wooden floor and sides, tailgate, and a canvas tilt over bows with a rip.
  const wood = m.wood(0x7a6240, 5);
  g.add(at(box(0.5, 0.04, 0.5, 0.004, wood), 0, 0.27, -0.2));
  for (const s of [-1, 1]) g.add(at(box(0.03, 0.14, 0.5, 0.004, body), s * 0.235, 0.34, -0.2));
  g.add(at(box(0.5, 0.14, 0.03, 0.004, body), 0, 0.34, -0.45));
  g.add(at(tbox(0.3, 0.46, 0.48, 0.5, 0.42, canvas), 0, 0.57, -0.2));
  g.add(at(tbox(0.31, 0.012, 0.49, 0.012, 0.02, m.solid(0x6a6448)), 0, 0.775, -0.2));
  // The torn corner of the tilt hangs from the rear.
  const flap = wedge(0.3, 0.2, 0.012, canvas);
  flap.position.set(0.03, 0.55, -0.455);
  flap.rotation.set(0.0, Math.PI, 0.1);
  g.add(flap);
  // Fuel tank and a spare tyre under the bed.
  const tank = at(cyl(0.07, 0.07, 0.3, m.rustySteel(), 8), -0.19, 0.2, -0.08);
  tank.rotation.x = Math.PI / 2;
  g.add(tank);
  const spare = at(cyl(0.11, 0.11, 0.07, tire, 10), 0, 0.17, -0.5);
  spare.rotation.x = Math.PI / 2;
  g.add(spare);
  // Our corps chevron on the door, small, and a stencilled number on the hood.
  const chev = decalQuad(
    m,
    'truckchev',
    decalTexture((c, w, h) => drawChevron(c, w / 2, h / 2, w * 0.36, 'rgba(226,222,204,0.9)')),
    0.1,
    0.1,
  );
  chev.position.set(0.236, 0.5, 0.22);
  chev.rotation.y = Math.PI / 2;
  g.add(chev);
  g.scale.set(1, 1, 1);
  return g;
}

/** A shipping container: corrugated sides, corner castings, door locking bars, rust streaks. */
function container(m: MaterialLib, H: number): Group {
  const g = new Group();
  const W = 0.6;
  const L = 0.94;
  const side = m.paint(0x56626a, { ribs: 14, seed: 4, streaks: 4, wear: 0.7 });
  const frame = m.paint(0x4a545b, { seed: 5, wear: 0.9, streaks: 2 });
  g.add(at(box(W - 0.04, H - 0.06, L - 0.04, 0.008, side), 0, H / 2, 0));
  // Frame: corner posts, top and bottom rails.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      g.add(
        at(box(0.05, H, 0.05, 0.008, frame), sx * (W / 2 - 0.025), H / 2, sz * (L / 2 - 0.025)),
      );
  for (const sx of [-1, 1]) {
    g.add(at(box(0.04, 0.045, L, 0.006, frame), sx * (W / 2 - 0.02), H - 0.022, 0));
    g.add(at(box(0.04, 0.045, L, 0.006, frame), sx * (W / 2 - 0.02), 0.03, 0));
  }
  for (const sz of [-1, 1]) {
    g.add(at(box(W, 0.045, 0.04, 0.006, frame), 0, H - 0.022, sz * (L / 2 - 0.02)));
    g.add(at(box(W, 0.045, 0.04, 0.006, frame), 0, 0.03, sz * (L / 2 - 0.02)));
  }
  // Door end (+z): two locking bars with handles and a hinge line.
  const bar = m.steel();
  for (const x of [-0.12, 0.12]) {
    g.add(at(box(0.014, H - 0.14, 0.012, 0.003, bar), x, H / 2, L / 2 + 0.002));
    g.add(at(box(0.05, 0.02, 0.02, 0.003, bar), x, H * 0.5, L / 2 + 0.01));
  }
  g.add(at(box(0.012, H - 0.1, 0.01, 0.002, m.blackMetal()), 0, H / 2, L / 2 + 0.002));
  // Stencils: a unit code (-x side) and our chevron (+x side).
  const id = decalQuad(m, 'cargoid', numberDecal('CDC 114'), 0.4, 0.14);
  id.position.set(-W / 2 - 0.002, H * 0.78, -0.1);
  id.rotation.y = -Math.PI / 2;
  g.add(id);
  const chev = decalQuad(
    m,
    'cargochev',
    decalTexture((c, w, h) => drawChevron(c, w / 2, h / 2, w * 0.36, 'rgba(230,226,208,0.88)')),
    0.2,
    0.2,
  );
  chev.position.set(W / 2 + 0.002, H * 0.55, 0.12);
  chev.rotation.y = Math.PI / 2;
  g.add(chev);
  // A small crumpled dent on the roof corner and a wooden pallet leaned against the side.
  g.add(at(box(0.18, 0.012, 0.16, 0.004, frame), 0.12, H + 0.0, -0.3).rotateZ(0.05));
  return g;
}

/** Full-height cover: shipping container, prefab hut, wrecked truck. */
function fullCover(m: MaterialLib, v: number, along: boolean): Group {
  const g = new Group();
  const H = LEVEL_H * 0.96;
  if (v === 0) {
    g.add(container(m, H));
    g.rotation.y = along ? 0 : Math.PI / 2;
  } else if (v === 1) {
    g.add(hut(m));
    g.rotation.y = along ? 0 : Math.PI / 2;
  } else {
    g.add(truck(m));
    g.rotation.y = along ? 0.04 : Math.PI / 2 - 0.05;
  }
  return g;
}

/** Destructible cover: a cluster of fuel drums, a jerry can and a pallet. */
function destructible(m: MaterialLib, v: number): Group {
  const g = new Group();
  g.add(pallet(m, 0.0, 0.0, 0.2 + v * 0.3, 0.7, 0.7));
  g.add(drum(m, 0x8a3f30, -0.17, 0.12, 0.6, 0.4));
  g.add(drum(m, 0x55603e, 0.18, 0.15, 0.6, 1.1));
  g.add(drum(m, 0x6a5a3a, 0.0, -0.2, 0.6, 2.1));
  const lie = at(
    cyl(0.15, 0.15, 0.5, m.paint(0x8a3f30, { seed: 5, streaks: 2 }), 10),
    0,
    0.82,
    0.0,
  );
  lie.rotation.set(0, 0.4 + v * 0.5, Math.PI / 2);
  g.add(lie);
  // A jerry can and a fuel hose.
  g.add(at(box(0.12, 0.17, 0.06, 0.012, m.paint(0x55603e, { seed: 6 })), 0.34, 0.09, -0.1));
  g.add(at(box(0.05, 0.02, 0.04, 0.004, m.blackMetal()), 0.34, 0.19, -0.1));
  return g;
}

export function buildCover(type: TileType, variant: number, m: MaterialLib, along: boolean): Group {
  if (type === 'half') return halfCover(m, variant, along);
  if (type === 'full') return fullCover(m, variant, along);
  return destructible(m, variant);
}
