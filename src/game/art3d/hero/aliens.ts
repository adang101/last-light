// Original alien designs: the Warden (elegant, digitigrade, energy-shield gauntlet) and a floating Drone.
// Smooth sculpted shells in pearlescent purple/silver MeshPhysicalMaterial with glowing teal seams.
import * as THREE from 'three';
import {
  Parts,
  loft,
  region,
  rrSdf,
  plate,
  polyShape,
  tube,
  transformGeo,
  bendY,
  compose,
  xform,
  sphereGeo,
  cyl,
  mergeAll,
  loftZ,
  V3,
  smooth,
  type Ring,
} from './geo';
import { surface, emissive } from './tex';

const TEAL = 0x2cf2d4;

interface AM {
  pearl: THREE.MeshPhysicalMaterial;
  pearl2: THREE.MeshPhysicalMaterial;
  skin: THREE.MeshPhysicalMaterial;
  glow: THREE.MeshStandardMaterial;
  claw: THREE.MeshPhysicalMaterial;
}

function alienMats(): AM {
  const pearl = (color: number, name: string) => {
    const m = surface({
      color,
      kind: 'alien',
      tileMeters: 0.4,
      roughness: 0.32,
      metalness: 0.75,
      normalScale: 0.5,
      clearcoat: 1,
      name,
      sheen: 0.6,
      sheenColor: 0x8a6cff,
      offset: true,
    });
    m.iridescence = 1;
    m.iridescenceIOR = 1.7;
    m.iridescenceThicknessMinimum = 220;
    m.iridescenceThicknessMaximum = 620;
    m.envMapIntensity = 1.6;
    return m;
  };
  return {
    pearl: pearl(0x7a64b8, 'pearl'),
    pearl2: pearl(0x43397c, 'pearl2'),
    skin: surface({
      color: 0x120f24,
      kind: 'alien',
      tileMeters: 0.25,
      roughness: 0.55,
      metalness: 0.2,
      sheen: 0.8,
      sheenColor: 0x6a5aa8,
      normalScale: 0.7,
      name: 'askin',
    }),
    glow: emissive(TEAL, 3.6, 'tealGlow'),
    claw: surface({
      color: 0xd9d4e6,
      kind: 'alien',
      roughness: 0.25,
      metalness: 0.9,
      clearcoat: 1,
      name: 'claw',
    }),
  };
}

interface AlienRig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  arms: THREE.Group[][]; // [side][upper, fore, hand]
  legs: THREE.Group[][]; // [side][thigh, shin, meta, foot]
  toes: THREE.Object3D[];
}

function G(name: string, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function buildAlienWarden(): THREE.Group {
  const M = alienMats();
  const root = new THREE.Group();
  root.name = 'alien-warden';
  const hips = G('hips', root, 0, 1.36, 0);
  const spine = G('spine', hips, 0, 0.1, 0);
  const chest = G('chest', spine, 0, 0.22, 0);
  const neck = G('neck', chest, 0, 0.52, 0.02);
  const head = G('head', neck, 0, 0.14, 0.03);
  const arms: THREE.Group[][] = [];
  const legs: THREE.Group[][] = [];
  const toes: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const u = G('upper', chest, s * 0.27, 0.4, 0);
    const f = G('fore', u, 0, -0.5, 0);
    const h = G('hand', f, 0, -0.5, 0);
    arms.push([u, f, h]);
    const t = G('thigh', hips, s * 0.13, -0.02, 0);
    const sh = G('shin', t, 0, -0.52, 0);
    const me = G('meta', sh, 0, -0.56, 0);
    const ft = G('foot', me, 0, -0.5, 0);
    legs.push([t, sh, me, ft]);
    const toe = G('toe', ft, 0, -0.03, 0.12);
    toes.push(toe);
  }
  const P = new Parts();

  // ---- torso: dark glowing-seam core + pearl shell plates
  const pelvis = loft(
    [
      { y: -0.16, rx: 0.12, rf: 0.1, rb: 0.1, p: 2.2 },
      { y: -0.04, rx: 0.17, rf: 0.115, rb: 0.115, p: 2.3 },
      { y: 0.1, rx: 0.15, rf: 0.105, rb: 0.105, p: 2.2 },
    ],
    { seg: 56, rings: 22 },
  );
  P.add(hips, M.skin, pelvis);
  P.add(
    hips,
    M.pearl,
    region(
      pelvis,
      (p, n) => Math.min(rrSdf(p.x, p.y, 0, -0.05, 0.12, 0.085, 0.05), n.z * 0.2 + 0.1),
      0.014,
      0.01,
      0,
    ),
  );
  P.add(
    hips,
    M.pearl2,
    region(
      pelvis,
      (p, n) => Math.min(rrSdf(p.x, p.y, 0, -0.05, 0.1, 0.08, 0.04), -n.z * 0.2 + 0.1),
      0.014,
      0.01,
      0,
    ),
  );
  const waist = loft(
    [
      { y: -0.1, rx: 0.11, rf: 0.085, rb: 0.085, p: 2.2 },
      { y: 0.08, rx: 0.095, rf: 0.075, rb: 0.075, p: 2.2 },
      { y: 0.26, rx: 0.12, rf: 0.085, rb: 0.085, p: 2.2 },
    ],
    { seg: 48, rings: 30 },
  );
  P.add(spine, M.skin, waist);
  for (let i = 0; i < 3; i++) {
    P.add(
      spine,
      M.glow,
      transformGeo(cyl(0.121 - i * 0.004, 0.006, 'y', 0.002, 40, 0.1), [
        0,
        0.0 + i * 0.075,
        0,
      ]).scale(1, 1, 0.74),
    );
  }
  const ribs = loft(
    [
      { y: -0.06, rx: 0.14, rf: 0.1, rb: 0.095, p: 2.3 },
      { y: 0.1, rx: 0.2, rf: 0.125, rb: 0.115, p: 2.4 },
      { y: 0.28, rx: 0.255, rf: 0.14, rb: 0.125, p: 2.5 },
      { y: 0.42, rx: 0.22, rf: 0.115, rb: 0.105, p: 2.3 },
      { y: 0.52, rx: 0.1, rf: 0.07, rb: 0.07, p: 2.1 },
    ],
    { seg: 88, rings: 80 },
  );
  P.add(chest, M.skin, ribs);
  for (let i = 0; i < 4; i++) {
    const cy = 0.0 + i * 0.1;
    P.add(
      chest,
      M.pearl,
      region(
        ribs,
        (p, n) => Math.min(rrSdf(p.x, p.y, 0, cy, 0.24 - i * 0.012, 0.043, 0.02), n.z * 0.3 + 0.05),
        0.018,
        0.008,
        0,
      ),
    );
  }
  P.add(
    chest,
    M.pearl2,
    region(
      ribs,
      (p, n) => Math.min(rrSdf(p.x, p.y, 0, 0.34, 0.1, 0.1, 0.05), n.z * 0.4),
      0.022,
      0.01,
      0,
    ),
  );
  P.add(
    chest,
    M.glow,
    region(
      ribs,
      (p, n) => Math.min(0.016 - Math.hypot(p.x, p.y - 0.34) * 0.4 + 0.012, n.z * 0.4),
      0.032,
      0.002,
      0.0,
    ),
  );
  P.add(
    chest,
    M.pearl,
    region(
      ribs,
      (p, n) => Math.min(rrSdf(p.x, p.y, 0, 0.26, 0.11, 0.2, 0.05), -n.z * 0.4),
      0.02,
      0.01,
      0,
    ),
  );
  P.add(
    chest,
    M.glow,
    region(
      ribs,
      (p, n) => Math.min(0.008 - Math.abs(p.x), -n.z * 0.4, 0.22 - Math.abs(p.y - 0.25)),
      0.022,
      0.003,
      0,
    ),
  );
  // neck + head
  P.add(
    neck,
    M.skin,
    tube(
      [new V3(0, -0.08, -0.01), new V3(0, 0.05, 0.03), new V3(0, 0.15, 0.04)],
      (t) => 0.055 - 0.01 * t,
      { radial: 20, tubular: 12 },
    ),
  );
  const skull = loft(
    [
      { y: -0.02, rx: 0.052, rf: 0.06, rb: 0.056, cz: 0.0, p: 2.1 },
      { y: 0.06, rx: 0.088, rf: 0.098, rb: 0.075, cz: 0.02, p: 2.2 },
      { y: 0.16, rx: 0.098, rf: 0.115, rb: 0.092, cz: 0.03, p: 2.2 },
      { y: 0.26, rx: 0.088, rf: 0.105, rb: 0.105, cz: 0.012, p: 2.2 },
      { y: 0.34, rx: 0.06, rf: 0.075, rb: 0.11, cz: -0.02, p: 2.1 },
      { y: 0.39, rx: 0.026, rf: 0.032, rb: 0.07, cz: -0.06, p: 2.0 },
      { y: 0.402, rx: 0.004, rf: 0.004, rb: 0.004, cz: -0.08, p: 2.0 },
    ],
    { seg: 112, rings: 100 },
  );
  P.add(head, M.pearl, skull);
  // dark faceplate + glowing visor slit
  P.add(
    head,
    M.skin,
    region(
      skull,
      (p, n) => Math.min(rrSdf(p.x, p.y, 0, 0.2, 0.088, 0.07, 0.035), n.z * 0.6 + 0.2),
      0.008,
      0.008,
      0,
    ),
  );
  P.add(
    head,
    M.glow,
    region(
      skull,
      (p, n) => Math.min(rrSdf(p.x, p.y, 0, 0.215, 0.082, 0.014, 0.007), n.z * 0.6 + 0.2),
      0.0125,
      0.004,
      0,
    ),
  );
  for (const s of [-1, 1]) {
    P.add(
      head,
      M.glow,
      region(
        skull,
        (p, n) => Math.min(0.016 - Math.hypot(p.z - 0.02, p.y - 0.15) + 0.0, s * n.x * 0.6 - 0.1),
        0.01,
        0.004,
        0,
      ),
    );
  }
  // swept dorsal crest
  const crest = tube(
    [new V3(0, 0.3, -0.03), new V3(0, 0.38, -0.14), new V3(0, 0.35, -0.3), new V3(0, 0.26, -0.45)],
    (t) => 0.04 * (1 - 0.8 * t) + 0.004,
    { radial: 18, tubular: 36, round: 0.04, flat: 0.55 },
  );
  P.add(head, M.pearl, crest);
  P.add(
    head,
    M.glow,
    tube(
      [new V3(0, 0.318, -0.025), new V3(0, 0.395, -0.14), new V3(0, 0.368, -0.3)],
      () => 0.0045,
      { radial: 6, tubular: 26 },
    ),
  );
  for (const s of [-1, 1]) {
    // cheek mandible fins (swept, not human)
    P.add(
      head,
      M.pearl2,
      tube(
        [new V3(s * 0.07, 0.12, 0.07), new V3(s * 0.1, 0.07, 0.1), new V3(s * 0.085, 0.0, 0.15)],
        (t) => 0.014 * (1 - t) + 0.003,
        { radial: 10, tubular: 16, round: 0.015 },
      ),
    );
  }

  // ---- arms
  const upperL = loft(
    [
      { y: 0.03, rx: 0.06, rf: 0.065, rb: 0.06, p: 2.2 },
      { y: -0.2, rx: 0.052, rf: 0.056, rb: 0.052, p: 2.2 },
      { y: -0.5, rx: 0.036, rf: 0.04, rb: 0.038, p: 2.2 },
    ],
    { seg: 32, rings: 40 },
  );
  const foreL = loft(
    [
      { y: 0.02, rx: 0.04, rf: 0.044, rb: 0.04, p: 2.2 },
      { y: -0.15, rx: 0.056, rf: 0.056, rb: 0.052, p: 2.3 },
      { y: -0.5, rx: 0.03, rf: 0.032, rb: 0.03, p: 2.2 },
    ],
    { seg: 32, rings: 40 },
  );
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    const flip = (g: THREE.BufferGeometry) => (i === 0 ? g : mergeAll([g], true));
    const add = (j: THREE.Object3D, m: THREE.Material, g: THREE.BufferGeometry) =>
      P.add(j, m, flip(g));
    const [u, f, h] = arms[i];
    add(u, M.skin, upperL);
    add(
      u,
      M.pearl,
      region(
        upperL,
        (p, n) => Math.min(rrSdf(p.z, p.y, 0, -0.15, 0.05, 0.14, 0.04), -n.x * 0.5 + 0.1),
        0.013,
        0.008,
        0,
      ),
    );
    add(u, M.glow, transformGeo(sphereGeo(0.03, 1, 1, 1, 14), [0, -0.5, 0]));
    // shoulder dome with spur
    const dome = loft(
      [
        { y: -0.06, rx: 0.1, rf: 0.085, rb: 0.085, cx: -0.02, p: 2.4 },
        { y: 0.0, rx: 0.115, rf: 0.095, rb: 0.095, cx: -0.03, p: 2.4 },
        { y: 0.06, rx: 0.09, rf: 0.07, rb: 0.075, cx: -0.04, p: 2.3 },
        { y: 0.1, rx: 0.04, rf: 0.035, rb: 0.04, cx: -0.04, p: 2.1 },
        { y: 0.108, rx: 0.003, rf: 0.003, rb: 0.003, cx: -0.04, p: 2 },
      ],
      { seg: 56, rings: 28 },
    );
    add(u, M.pearl, transformGeo(dome, [0, 0.03, 0], [0, 0, 0.35]));
    add(
      u,
      M.pearl2,
      tube(
        [new V3(-0.09, 0.06, -0.02), new V3(-0.16, 0.12, -0.08), new V3(-0.22, 0.12, -0.16)],
        (t) => 0.02 * (1 - t) + 0.002,
        { radial: 10, tubular: 16, round: 0.01 },
      ).clone(),
    );
    add(f, M.skin, foreL);
    add(
      f,
      M.pearl,
      region(
        foreL,
        (p, n) => Math.min(rrSdf(p.z, p.y, 0, -0.18, 0.05, 0.14, 0.04), -n.x * 0.5 + 0.1),
        0.014,
        0.008,
        0,
      ),
    );
    // hand: three long fingers + thumb
    for (let k = 0; k < 3; k++) {
      const z = (k - 1) * 0.026;
      add(
        h,
        M.skin,
        tube(
          [
            new V3(0.0, 0.0, z * 0.6),
            new V3(0.0, -0.1, z * 1.1),
            new V3(0.012, -0.2, z * 1.4 + 0.02),
            new V3(0.03, -0.27, z * 1.5 + 0.04),
          ],
          (t) => 0.014 * (1 - 0.6 * t),
          { radial: 8, tubular: 18, round: 0.01 },
        ),
      );
      add(
        h,
        M.claw,
        tube(
          [new V3(0.03, -0.27, z * 1.5 + 0.04), new V3(0.044, -0.3, z * 1.5 + 0.06)],
          (t) => 0.007 * (1 - t) + 0.0006,
          { radial: 6, tubular: 6 },
        ),
      );
    }
    add(
      h,
      M.skin,
      tube(
        [new V3(0, -0.01, 0.01), new V3(0.03, -0.08, 0.05), new V3(0.05, -0.15, 0.07)],
        (t) => 0.012 * (1 - 0.5 * t),
        { radial: 8, tubular: 12, round: 0.008 },
      ),
    );
    add(h, M.skin, sphereGeo(0.03, 1, 1.2, 0.9, 16));
    void s;
  }
  // energy gauntlet: curved crescent emitter on the left forearm
  const crescent = plate(
    polyShape(
      [
        [-0.05, -0.02],
        [0.05, -0.02],
        [0.075, -0.15],
        [0.05, -0.34],
        [0, -0.4],
        [-0.05, -0.34],
        [-0.075, -0.15],
      ],
      0.02,
    ),
    {
      depth: 0.022,
      bevel: 0.01,
      bevelSegs: 4,
      maxEdge: 0.016,
      map: compose(bendY(0.07), xform([0.0, 0.0, 0.065])),
    },
  );
  P.add(arms[1][1], M.pearl, transformGeo(crescent.clone(), [0, 0, 0], [0, 0, 0]));
  P.add(
    arms[1][1],
    M.glow,
    transformGeo(
      plate(
        polyShape(
          [
            [-0.012, -0.08],
            [0.012, -0.08],
            [0.012, -0.3],
            [-0.012, -0.3],
          ],
          0.006,
        ),
        {
          depth: 0.004,
          bevel: 0.002,
          maxEdge: 0.02,
          map: compose(bendY(0.07), xform([0, 0, 0.1])),
        },
      ),
      [0, 0, 0],
    ),
  );
  P.add(arms[1][1], M.pearl2, transformGeo(crescent.clone(), [0.0, 0, -0.07], [0, Math.PI, 0]));

  // ---- digitigrade legs
  const thighG = loft(
    [
      { y: 0.04, rx: 0.085, rf: 0.095, rb: 0.085, p: 2.2 },
      { y: -0.22, rx: 0.1, rf: 0.105, rb: 0.095, p: 2.3 },
      { y: -0.52, rx: 0.05, rf: 0.055, rb: 0.05, p: 2.2 },
    ],
    { seg: 40, rings: 40 },
  );
  const shinG = loft(
    [
      { y: 0.04, rx: 0.052, rf: 0.056, rb: 0.052, p: 2.2 },
      { y: -0.2, rx: 0.07, rf: 0.07, rb: 0.075, p: 2.3 },
      { y: -0.56, rx: 0.036, rf: 0.036, rb: 0.04, p: 2.2 },
    ],
    { seg: 36, rings: 40 },
  );
  const metaG = loft(
    [
      { y: 0.03, rx: 0.036, rf: 0.04, rb: 0.04, p: 2.2 },
      { y: -0.2, rx: 0.042, rf: 0.044, rb: 0.044, p: 2.3 },
      { y: -0.5, rx: 0.034, rf: 0.036, rb: 0.034, p: 2.2 },
    ],
    { seg: 28, rings: 32 },
  );
  for (let i = 0; i < 2; i++) {
    const flip = (g: THREE.BufferGeometry) => (i === 0 ? g : mergeAll([g], true));
    const add = (j: THREE.Object3D, m: THREE.Material, g: THREE.BufferGeometry) =>
      P.add(j, m, flip(g));
    const [t, sh, me, ft] = legs[i];
    add(t, M.skin, thighG);
    add(
      t,
      M.pearl,
      region(
        thighG,
        (p, n) => Math.min(rrSdf(p.x, p.y, 0, -0.24, 0.08, 0.2, 0.05), n.z * 0.5 + 0.05),
        0.016,
        0.009,
        0,
      ),
    );
    add(
      t,
      M.pearl2,
      region(
        thighG,
        (p, n) => Math.min(rrSdf(p.z, p.y, 0, -0.22, 0.07, 0.18, 0.04), -n.x * 0.6 + 0.1),
        0.014,
        0.008,
        0,
      ),
    );
    add(sh, M.skin, shinG);
    add(
      sh,
      M.pearl,
      region(
        shinG,
        (p, n) => Math.min(rrSdf(p.x, p.y, 0, -0.26, 0.055, 0.2, 0.04), n.z * 0.5 + 0.1),
        0.015,
        0.009,
        0,
      ),
    );
    add(sh, M.glow, transformGeo(sphereGeo(0.028, 1, 1, 1, 14), [0, -0.56, -0.0]));
    add(sh, M.pearl2, transformGeo(sphereGeo(0.055, 1, 1.1, 1.2, 20), [0, 0.02, 0.03]));
    // hock spur
    add(
      sh,
      M.claw,
      tube(
        [new V3(0, -0.56, -0.03), new V3(0, -0.6, -0.1), new V3(0, -0.66, -0.15)],
        (u) => 0.016 * (1 - u) + 0.001,
        { radial: 8, tubular: 12 },
      ),
    );
    add(me, M.skin, metaG);
    add(
      me,
      M.pearl,
      region(
        metaG,
        (p, n) => Math.min(rrSdf(p.x, p.y, 0, -0.2, 0.034, 0.17, 0.03), n.z * 0.5 + 0.1),
        0.012,
        0.007,
        0,
      ),
    );
    // toes
    for (const [x, yaw] of [
      [-0.045, -0.2],
      [0, 0],
      [0.045, 0.2],
    ] as [number, number][]) {
      const tg = tube(
        [
          new V3(x * 0.4, 0.0, 0),
          new V3(x * 0.9, -0.03, 0.12),
          new V3(x * 1.6, -0.055, 0.22 + 0.0 * yaw),
          new V3(x * 1.9, -0.05, 0.27),
        ],
        (u) => 0.016 * (1 - 0.6 * u),
        { radial: 8, tubular: 18, round: 0.01 },
      );
      add(ft, M.skin, tg);
      add(
        ft,
        M.claw,
        tube(
          [new V3(x * 1.9, -0.05, 0.27), new V3(x * 2.0, -0.07, 0.31)],
          (u) => 0.007 * (1 - u) + 0.0006,
          { radial: 6, tubular: 6 },
        ),
      );
    }
    add(ft, M.pearl2, transformGeo(sphereGeo(0.04, 1.1, 0.8, 1.4, 16), [0, -0.01, 0.03]));
  }
  P.flush();
  // Mass pass: broader carapace chest, heavier thighs and a bigger, more distinct head.
  const massOf: Record<string, [number, number, number]> = {
    chest: [1.32, 1, 1.22],
    spine: [1.2, 1, 1.15],
    hips: [1.22, 1, 1.15],
    thigh: [1.4, 1, 1.4],
    shin: [1.3, 1, 1.3],
    meta: [1.2, 1, 1.2],
    upper: [1.25, 1, 1.25],
    fore: [1.25, 1, 1.25],
    head: [1.18, 1.12, 1.18],
  };
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const f = massOf[m.name.split(':')[0] ?? ''];
    if (f) m.scale.set(f[0], f[1], f[2]);
  });

  // ---- energy shield: hex shader on a curved shell in front of the left arm
  const shield = makeShield(1.05, 1.9, 1.4);
  shield.name = 'shield';
  shield.position.set(0.28, 1.22, 0.3);
  root.add(shield);

  const rig: AlienRig = { root, hips, spine, chest, neck, head, arms, legs, toes };
  root.userData.alien = rig;
  root.userData.setPose = (pose: 'idle' | 'aim' | 'crouch' | 'hero') =>
    poseAlien(rig, pose, shield);
  poseAlien(rig, 'idle', shield);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = o.name !== 'shield';
      m.receiveShadow = o.name !== 'shield';
    }
  });
  return root;
}

const E = (x: number, y = 0, z = 0): [number, number, number] => [x, y, z];

function poseAlien(r: AlienRig, pose: 'idle' | 'aim' | 'crouch' | 'hero', shield: THREE.Object3D) {
  const set = (o: THREE.Object3D, e: [number, number, number]) => o.rotation.set(e[0], e[1], e[2]);
  const T: Record<
    string,
    {
      hipsYaw: number;
      spine: number[];
      chest: number[];
      head: number[];
      legs: number[][];
      armR: number[][];
      armL: number[][];
      shield: boolean;
    }
  > = {
    idle: {
      hipsYaw: 0.1,
      spine: [0.04, 0, 0],
      chest: [0.02, -0.1, 0],
      head: [-0.05, 0.12, 0],
      legs: [
        [-0.7, 1.45, -1.2],
        [-0.75, 1.5, -1.22],
      ],
      armR: [
        [0.05, 0, 0.12],
        [-0.25, 0, 0],
        [0, 0, 0],
      ],
      armL: [
        [0.05, 0, -0.12],
        [-0.35, 0, 0],
        [0, 0, 0],
      ],
      shield: true,
    },
    aim: {
      hipsYaw: 0.5,
      spine: [0.1, -0.3, 0],
      chest: [0.05, -0.25, 0],
      head: [0.0, 0.3, 0],
      legs: [
        [-0.75, 1.35, -1.2],
        [-0.2, 0.8, -0.9],
      ],
      armR: [
        [-1.1, 0, 0.1],
        [-0.4, 0, 0],
        [0, 0, 0],
      ],
      armL: [
        [-1.35, 0, -0.1],
        [-0.2, 0, 0],
        [0, 0, 0],
      ],
      shield: true,
    },
    crouch: {
      hipsYaw: 0.4,
      spine: [0.3, -0.2, 0],
      chest: [0.15, -0.2, 0],
      head: [-0.2, 0.2, 0],
      legs: [
        [-1.1, 1.7, -1.25],
        [-0.9, 1.55, -1.15],
      ],
      armR: [
        [-0.5, 0, 0.3],
        [-0.8, 0, 0],
        [0, 0, 0],
      ],
      armL: [
        [-1.0, 0, -0.1],
        [-0.4, 0, 0],
        [0, 0, 0],
      ],
      shield: true,
    },
    hero: {
      hipsYaw: 0.55,
      spine: [-0.06, -0.35, 0],
      chest: [-0.08, -0.28, 0],
      head: [-0.12, 0.34, 0.06],
      legs: [
        [-0.7, 1.3, -1.15],
        [-0.15, 0.75, -0.85],
      ],
      armR: [
        [0.2, 0, 0.9],
        [-0.35, 0, 0],
        [0, 0, 0],
      ],
      armL: [
        [-0.9, 0.3, -0.35],
        [-0.5, 0, 0],
        [0, 0, 0],
      ],
      shield: true,
    },
  };
  const p = T[pose];
  r.hips.rotation.set(0, p.hipsYaw, 0);
  set(r.spine, E(p.spine[0], p.spine[1], p.spine[2]));
  set(r.chest, E(p.chest[0], p.chest[1], p.chest[2]));
  set(r.head, E(p.head[0], p.head[1], p.head[2]));
  for (let i = 0; i < 2; i++) {
    for (let k = 0; k < 3; k++) set(r.legs[i][k], E(p.legs[i][k], 0, 0));
    r.legs[i][3].rotation.set(-(p.legs[i][0] + p.legs[i][1] + p.legs[i][2]) + 0.1, 0, 0);
    const a = i === 0 ? p.armR : p.armL;
    for (let k = 0; k < 3; k++) set(r.arms[i][k], E(a[k][0], a[k][1], a[k][2]));
  }
  shield.visible = p.shield;
  // ground: lowest toe sits at y = 0
  r.hips.position.y = 1.36;
  r.root.updateMatrixWorld(true);
  let low = 1e9;
  for (const t of r.toes)
    low = Math.min(low, new THREE.Vector3().setFromMatrixPosition(t.matrixWorld).y);
  r.hips.position.y -= low - 0.02;
  // shield follows the guarding arm
  r.root.updateMatrixWorld(true);
  const hand = new THREE.Vector3().setFromMatrixPosition(r.arms[1][1].matrixWorld);
  const loc = r.root.worldToLocal(hand);
  shield.position.set(0.05, 1.22, 0.3 + loc.z * 0.1);
  shield.rotation.set(0, p.hipsYaw * 0.3, 0);
}

function makeShield(r: number, h: number, w: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(
    r,
    64,
    48,
    Math.PI / 2 - 0.55 * (w / 1.4),
    1.1 * (w / 1.4),
    0.55,
    1.7,
  );
  geo.scale(0.8, (h / (2 * r)) * 1.15, 0.8);
  geo.translate(0, 0, -0.55);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(TEAL) } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec2 vUv;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = normalize(-mv.xyz); vN = normalize(normalMatrix * normal); vP = position; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; varying vec3 vP; varying vec2 vUv;
      float hexd(vec2 p){ p = abs(p); return max(dot(p, normalize(vec2(1.0,1.73))), p.x); }
      void main(){
        vec2 uv = vec2(vP.x * 7.0 + vP.z*1.0, vP.y * 7.0);
        vec2 r = vec2(1.0, 1.73); vec2 h = r*0.5;
        vec2 a = mod(uv, r) - h; vec2 b = mod(uv - h, r) - h;
        vec2 gv = dot(a,a) < dot(b,b) ? a : b;
        float e = 0.5 - hexd(gv);
        float line = 1.0 - smoothstep(0.0, 0.045, e);
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float scan = 0.5 + 0.5 * sin(vP.y * 6.0 - uTime * 2.0);
        float cell = 0.04 + 0.05 * fract(sin(dot(floor(uv*0.9), vec2(12.9898,78.233))) * 43758.5453 + uTime*0.1);
        float a0 = clamp(line * 0.75 + fres * 0.65 + cell + scan * 0.04, 0.0, 1.0);
        float edgeFade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.8, vUv.y) * smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        gl_FragColor = vec4(uColor * (0.7 + 1.4 * fres + 0.8 * line), a0 * (0.35 + 0.65 * edgeFade));
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.onBeforeRender = () => {
    mat.uniforms.uTime.value = performance.now() / 1000;
  };
  m.renderOrder = 10;
  return m;
}

// ---------------------------------------------------------------- drone

export function buildAlienDrone(): THREE.Group {
  const M = alienMats();
  const root = new THREE.Group();
  root.name = 'alien-drone';
  const body = G('body', root, 0, 1.25, 0);
  const P = new Parts();
  const shellRings: Ring[] = [
    { y: -0.3, rx: 0.003, rf: 0.003, rb: 0.003 },
    { y: -0.27, rx: 0.1, rf: 0.1, rb: 0.1 },
    { y: -0.18, rx: 0.2, rf: 0.2, rb: 0.2 },
    { y: -0.05, rx: 0.27, rf: 0.27, rb: 0.27 },
    { y: 0.08, rx: 0.28, rf: 0.28, rb: 0.28 },
    { y: 0.2, rx: 0.225, rf: 0.225, rb: 0.225 },
    { y: 0.28, rx: 0.13, rf: 0.13, rb: 0.13 },
    { y: 0.31, rx: 0.003, rf: 0.003, rb: 0.003 },
  ];
  const orb = loft(
    shellRings.map((k) => ({ ...k, p: 2 })),
    { seg: 96, rings: 90 },
  );
  P.add(body, M.skin, orb);
  // upper and lower shell halves with a glowing equator gap
  P.add(
    body,
    M.pearl,
    region(orb, (p) => p.y - 0.06, 0.02, 0.012, 0),
  );
  P.add(
    body,
    M.pearl2,
    region(orb, (p) => -0.04 - p.y, 0.02, 0.012, 0),
  );
  P.add(body, M.glow, transformGeo(cyl(0.268, 0.012, 'y', 0.003, 72, 0.268), [0, 0.01, 0]));
  // eye: socket ring + glowing lens
  P.add(
    body,
    M.skin,
    region(
      orb,
      (p, n) => Math.min(0.11 - Math.hypot(p.x, p.y - 0.0) * 1, n.z * 0.4 - 0.1),
      0.026,
      0.02,
      0,
    ),
  );
  P.add(body, M.claw, transformGeo(cyl(0.085, 0.02, 'z', 0.006, 40), [0, 0.0, 0.265]));
  P.add(body, M.glow, transformGeo(sphereGeo(0.055, 1, 1, 0.5, 28), [0, 0.0, 0.278]));
  P.add(body, M.skin, transformGeo(sphereGeo(0.022, 1, 1, 0.5, 18), [0, 0.0, 0.31]));
  // fins: three swept blades
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const fin = plate(
      polyShape(
        [
          [0, 0],
          [0.28, 0.02],
          [0.42, 0.14],
          [0.3, 0.075],
          [0.12, 0.09],
          [0.0, 0.07],
        ],
        0.01,
      ),
      {
        depth: 0.012,
        bevel: 0.007,
        bevelSegs: 3,
        maxEdge: 0.02,
      },
    );
    fin.translate(0.22, -0.04, 0);
    fin.rotateY(a);
    P.add(body, M.pearl, fin);
    P.add(
      body,
      M.glow,
      transformGeo(sphereGeo(0.012, 1, 1, 1, 10), [Math.sin(a) * 0.66, 0.0, Math.cos(a) * 0.66]),
    );
  }
  // underside thruster + tendrils
  P.add(body, M.glow, transformGeo(cyl(0.07, 0.01, 'y', 0.003, 28), [0, -0.285, 0]));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    P.add(
      body,
      M.skin,
      tube(
        [
          new V3(Math.sin(a) * 0.1, -0.26, Math.cos(a) * 0.1),
          new V3(Math.sin(a) * 0.17, -0.42, Math.cos(a) * 0.17),
          new V3(Math.sin(a + 0.4) * 0.12, -0.6, Math.cos(a + 0.4) * 0.12),
        ],
        (t) => 0.014 * (1 - t) + 0.002,
        { radial: 8, tubular: 18, round: 0.01 },
      ),
    );
  }
  P.flush();
  root.userData.setPose = (pose: 'idle' | 'aim' | 'crouch' | 'hero' | 'downed') => {
    const e = {
      idle: [0, 0.2, 1.25, 0],
      aim: [-0.12, 0.5, 1.35, 0],
      crouch: [0.1, -0.2, 0.9, 0],
      hero: [-0.2, 0.7, 1.55, 0],
      downed: [0.15, 0.2, 0.3, 0.7],
    }[pose];
    body.rotation.set(e[0], e[1], e[3]);
    body.position.y = e[2];
  };
  root.userData.setPose('idle');
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  void smooth;
  return root;
}

// ---------------------------------------------------------------- Skitter: low, fast, six-legged hunter

type SkitterPose = 'idle' | 'aim' | 'crouch' | 'hero' | 'downed';

export function buildAlienSkitter(): THREE.Group {
  const M = alienMats();
  const root = new THREE.Group();
  root.name = 'alien-skitter';
  const body = G('body', root, 0, 0.4, 0);
  const P = new Parts();

  // carapace: a long low teardrop, head end at +Z
  const keys = [
    { z: -0.62, w: 0.02, top: 0.02, bot: 0.02, yc: 0.0, p: 2 },
    { z: -0.52, w: 0.1, top: 0.1, bot: 0.06, yc: 0.02, p: 2.2 },
    { z: -0.34, w: 0.17, top: 0.15, bot: 0.09, yc: 0.03, p: 2.4 },
    { z: -0.1, w: 0.16, top: 0.12, bot: 0.08, yc: 0.02, p: 2.6 },
    { z: 0.12, w: 0.15, top: 0.1, bot: 0.075, yc: 0.0, p: 2.6 },
    { z: 0.3, w: 0.1, top: 0.07, bot: 0.06, yc: -0.01, p: 2.4 },
    { z: 0.42, w: 0.02, top: 0.02, bot: 0.025, yc: -0.015, p: 2 },
  ];
  const shell = loftZ(keys, 40);
  P.add(body, M.skin, shell);
  // dorsal armour plates (pearl) and a belly plate (deep)
  P.add(
    body,
    M.pearl,
    region(
      shell,
      (p, n) => Math.min(p.y - 0.05, 0.12 - Math.abs(p.x) * 1.4, n.y * 0.5),
      0.02,
      0.012,
      0,
    ),
  );
  P.add(
    body,
    M.pearl2,
    region(
      shell,
      (p, n) => Math.min(-p.y - 0.045, 0.1 - Math.abs(p.x), -n.y * 0.5),
      0.015,
      0.01,
      0,
    ),
  );
  // glowing dorsal seam
  P.add(
    body,
    M.glow,
    tube(
      [
        new V3(0, 0.15, -0.46),
        new V3(0, 0.178, -0.3),
        new V3(0, 0.168, -0.05),
        new V3(0, 0.125, 0.2),
      ],
      () => 0.008,
      { radial: 6, tubular: 20, round: 0.006 },
    ),
  );
  // head: wedge with three eyes and two mandible blades
  const head = G('head', body, 0, 0.0, 0.4);
  P.add(head, M.pearl2, transformGeo(sphereGeo(0.07, 1.1, 0.8, 1.3, 18), [0, 0, 0.03]));
  for (let i = -1; i <= 1; i++) {
    P.add(
      head,
      M.glow,
      transformGeo(sphereGeo(i === 0 ? 0.018 : 0.014, 1, 1, 1, 10), [
        i * 0.036,
        0.03 - Math.abs(i) * 0.012,
        0.1,
      ]),
    );
  }
  for (const s of [-1, 1]) {
    P.add(
      head,
      M.claw,
      tube(
        [
          new V3(s * 0.04, -0.03, 0.09),
          new V3(s * 0.085, -0.07, 0.19),
          new V3(s * 0.04, -0.09, 0.3),
        ],
        (t) => 0.016 * (1 - t) + 0.002,
        { radial: 6, tubular: 10, round: 0.004 },
      ),
    );
  }
  // six legs: [z along body, yaw fan]
  const legs: { hip: THREE.Group; knee: THREE.Group; s: number; fan: number; i: number }[] = [];
  const tips: THREE.Object3D[] = [];
  const L1 = 0.3;
  const L2 = 0.5;
  [
    [0.22, 0.75],
    [-0.02, 0.05],
    [-0.28, -0.7],
  ].forEach(([z, fan], row) => {
    for (const s of [-1, 1]) {
      const sw = G('legSwing', body, s * 0.1, 0.0, z);
      const hip = G('hip', sw, 0, 0, 0);
      const knee = G('knee', hip, 0, -L1, 0);
      P.add(
        hip,
        M.pearl2,
        tube(
          [new V3(0, 0.0, 0), new V3(0.004, -L1 * 0.5, 0.012), new V3(0, -L1, 0)],
          (t) => 0.034 - t * 0.012,
          {
            radial: 8,
            tubular: 8,
            round: 0.02,
          },
        ),
      );
      P.add(hip, M.glow, transformGeo(sphereGeo(0.016, 1, 1, 1, 8), [0, -L1, 0.018]));
      P.add(
        knee,
        M.pearl,
        tube(
          [new V3(0, 0, 0), new V3(0.0, -L2 * 0.5, 0.01), new V3(0, -L2 + 0.03, 0)],
          (t) => 0.026 - t * 0.016,
          {
            radial: 8,
            tubular: 10,
            round: 0.012,
          },
        ),
      );
      P.add(
        knee,
        M.claw,
        tube(
          [new V3(0, -L2 + 0.04, 0), new V3(0, -L2 - 0.02, 0.012), new V3(0, -L2 - 0.06, 0.03)],
          (t) => 0.012 * (1 - t) + 0.002,
          {
            radial: 6,
            tubular: 6,
            round: 0.003,
          },
        ),
      );
      const tip = G('tip', knee, 0, -L2 - 0.06, 0.03);
      tips.push(tip);
      sw.rotation.y = -s * (fan as number);
      legs.push({ hip, knee, s, fan: fan as number, i: row * 2 + (s > 0 ? 1 : 0) });
    }
  });
  // tail stinger
  const tail = G('tail', body, 0, 0.02, -0.6);
  P.add(
    tail,
    M.pearl2,
    tube(
      [new V3(0, 0, 0), new V3(0, 0.1, -0.16), new V3(0, 0.26, -0.2), new V3(0, 0.38, -0.08)],
      (t) => 0.04 * (1 - t) + 0.006,
      { radial: 8, tubular: 16, round: 0.01 },
    ),
  );
  P.add(tail, M.glow, transformGeo(sphereGeo(0.02, 1, 1, 1, 10), [0, 0.39, -0.07]));
  P.flush();

  // [hip spread a, knee bend b, fan scale] per pose
  const T: Record<
    SkitterPose,
    {
      a: number;
      b: number;
      front?: [number, number];
      pitch: number;
      y: number;
      roll: number;
      tail: number;
    }
  > = {
    idle: { a: 1.95, b: 1.5, pitch: 0.0, y: 0, roll: 0, tail: 0.0 },
    aim: { a: 1.95, b: 1.5, front: [2.7, 0.5], pitch: -0.28, y: 0, roll: 0, tail: -0.5 },
    crouch: { a: 2.05, b: 1.75, pitch: 0.05, y: 0, roll: 0, tail: 0.1 },
    hero: { a: 1.95, b: 1.5, front: [2.5, 0.7], pitch: -0.2, y: 0, roll: 0, tail: -0.3 },
    downed: { a: 2.25, b: -0.55, pitch: 0.0, y: 0.1, roll: 0.35, tail: 0.5 },
  };
  const setPose = (pose: SkitterPose) => {
    const p = T[pose];
    body.rotation.set(p.pitch, 0, p.roll);
    tail.rotation.x = p.tail;
    for (const l of legs) {
      const frontRow = l.i < 2;
      const [a, b] = frontRow && p.front ? p.front : [p.a, p.b];
      l.hip.rotation.z = l.s * a;
      l.knee.rotation.z = -l.s * b;
    }
    if (pose === 'downed') {
      body.position.y = p.y;
      return;
    }
    body.position.y = 0.4;
    root.updateMatrixWorld(true);
    let low = 1e9;
    for (const t of tips)
      low = Math.min(low, new THREE.Vector3().setFromMatrixPosition(t.matrixWorld).y);
    body.position.y -= low - 0.01;
  };
  root.userData.setPose = setPose;
  setPose('idle');
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  return root;
}
