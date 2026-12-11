// Original Halo-inspired armoured super-soldier ("Vanguard" series). Hard-surface plating is carved
// out of smooth lofted shells (region panels), extruded/bent plates and lathe domes over a ribbed undersuit.
import * as THREE from 'three';
import {
  Parts,
  loft,
  loftZ,
  lathe,
  region,
  rrSdf,
  plate,
  polyShape,
  rrect,
  rbox,
  cyl,
  tube,
  transformGeo,
  bendY,
  bendX,
  compose,
  xform,
  sphereGeo,
  mergeAll,
  V3,
  rng,
  type Ring,
} from './geo';
import { createRig, mountWeapon, type Rig } from './rig';
import { buildHandGeos } from './hand';
import { buildWeapon, type WeaponKind } from './weapons';
import { surface, emissive, emblemTexture, stencilTexture, decalMat } from './tex';

export type TrooperVariant = 'assault' | 'heavy' | 'marksman' | 'medic';

interface Look {
  paint: number;
  paint2: number;
  accent: number;
  visor: number;
  weapon: WeaponKind;
  pauldron: number;
  bulk: number;
  glow: number;
  tag: string;
}

const LOOKS: Record<TrooperVariant, Look> = {
  assault: {
    paint: 0x59613f,
    paint2: 0x2c3126,
    accent: 0xd0a443,
    visor: 0xd9a63a,
    weapon: 'rifle',
    pauldron: 1.0,
    bulk: 1.0,
    glow: 0xffa530,
    tag: 'A-01',
  },
  heavy: {
    paint: 0x5a6168,
    paint2: 0x23262a,
    accent: 0xe2742a,
    visor: 0xe88a2e,
    weapon: 'mg',
    pauldron: 1.2,
    bulk: 1.1,
    glow: 0xff7a22,
    tag: 'H-04',
  },
  marksman: {
    paint: 0x414a36,
    paint2: 0x1c1f19,
    accent: 0xb9b28a,
    visor: 0xe8c872,
    weapon: 'sniper',
    pauldron: 0.88,
    bulk: 0.96,
    glow: 0xffc860,
    tag: 'M-09',
  },
  medic: {
    paint: 0x7b8268,
    paint2: 0x2d322a,
    accent: 0x57d28c,
    visor: 0xdcb44a,
    weapon: 'pdw',
    pauldron: 0.95,
    bulk: 1.0,
    glow: 0x5cf0a0,
    tag: 'S-12',
  },
};

export const face = (n: THREE.Vector3, d: [number, number, number], thr: number) =>
  (n.x * d[0] + n.y * d[1] + n.z * d[2] - thr) * 0.12;

interface PanelOpts {
  cx: number;
  cy: number;
  hw: number | ((y: number) => number);
  hh: number;
  r?: number;
  h: number;
  bevel?: number;
  dir: [number, number, number];
  thr?: number;
  plane?: 'xy' | 'zy' | 'xz';
  slack?: number;
}

export function panel(base: THREE.BufferGeometry, o: PanelOpts): THREE.BufferGeometry {
  const plane = o.plane ?? 'xy';
  return region(
    base,
    (p, n) => {
      const px = plane === 'xy' ? p.x : plane === 'zy' ? p.z : p.x;
      const py = plane === 'xz' ? p.z : p.y;
      const hw = typeof o.hw === 'number' ? o.hw : o.hw(py);
      return Math.min(
        rrSdf(px, py, o.cx, o.cy, hw, o.hh, o.r ?? 0.015),
        face(n, o.dir, o.thr ?? 0.25),
      );
    },
    o.h,
    o.bevel ?? 0.007,
    o.slack ?? 0.0,
  );
}

export interface Materials {
  paint: THREE.MeshPhysicalMaterial;
  base: THREE.MeshPhysicalMaterial;
  paint2: THREE.MeshPhysicalMaterial;
  accent: THREE.MeshPhysicalMaterial;
  suit: THREE.MeshPhysicalMaterial;
  rubber: THREE.MeshPhysicalMaterial;
  metal: THREE.MeshPhysicalMaterial;
  visor: THREE.MeshPhysicalMaterial;
  glow: THREE.MeshStandardMaterial;
  lens: THREE.MeshPhysicalMaterial;
  emblem: THREE.MeshStandardMaterial;
  stencil: THREE.MeshStandardMaterial;
}

function makeMaterials(L: Look): Materials {
  const paintBase = {
    kind: 'armor' as const,
    tileMeters: 0.7,
    roughness: 0.92,
    wearColor: 0x6e7176,
    wearAmount: 1.0,
    normalScale: 0.9,
    size: 1024,
  };
  return {
    paint: surface({ ...paintBase, color: L.paint, clearcoat: 0.35, name: 'paint', offset: true }),
    base: surface({ ...paintBase, color: L.paint, clearcoat: 0.35, name: 'base' }),
    paint2: surface({
      ...paintBase,
      color: L.paint2,
      clearcoat: 0.25,
      wearAmount: 0.95,
      name: 'paint2',
      offset: true,
    }),
    accent: surface({
      ...paintBase,
      color: L.accent,
      clearcoat: 0.3,
      wearAmount: 0.8,
      name: 'accent',
      offset: true,
    }),
    suit: surface({
      color: 0x1b1e21,
      kind: 'mesh',
      tileMeters: 0.2,
      roughness: 1,
      normalScale: 1.4,
      sheen: 0.4,
      sheenColor: 0x6a7078,
      name: 'suit',
    }),
    rubber: surface({
      color: 0x121315,
      kind: 'rubber',
      tileMeters: 0.1,
      roughness: 1,
      normalScale: 0.9,
      name: 'rubber',
    }),
    metal: surface({
      color: 0x8c9096,
      kind: 'metal',
      tileMeters: 0.35,
      roughness: 0.7,
      name: 'metal',
    }),
    visor: new THREE.MeshPhysicalMaterial({
      name: 'visor',
      color: L.visor,
      metalness: 1,
      roughness: 0.08,
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      iridescence: 0.3,
      iridescenceIOR: 1.35,
      iridescenceThicknessMinimum: 200,
      iridescenceThicknessMaximum: 520,
      envMapIntensity: 2.2,
    }),
    glow: emissive(L.glow, 3.2),
    lens: new THREE.MeshPhysicalMaterial({
      name: 'lens',
      color: 0x331005,
      metalness: 0.2,
      roughness: 0.04,
      transmission: 0,
      clearcoat: 1,
      emissive: L.glow,
      emissiveIntensity: 0.35,
    }),
    emblem: decalMat(emblemTexture('#ece6d0', 'rgba(0,0,0,0)', ''), 0.94),
    stencil: decalMat(stencilTexture(L.tag, '#ebe5cf', 256, 90, true), 0.9),
  };
}

export function slabZY(
  pts: [number, number][],
  width: number,
  bevel = 0.004,
  r = 0.006,
): THREE.BufferGeometry {
  const depth = Math.max(0.001, width - bevel * 2);
  const g = plate(polyShape(pts, r), {
    depth,
    bevel,
    bevelSegs: 3,
    maxEdge: 0.035,
    wearWidth: 0.012,
  });
  g.rotateY(-Math.PI / 2);
  g.translate(depth / 2, 0, 0);
  return g;
}

export function buildArmoredTrooper(
  variant: TrooperVariant,
  opts: { seed?: number } = {},
): THREE.Group {
  const L = LOOKS[variant];
  const seed = opts.seed ?? 7;
  const rand = rng(seed * 131 + variant.length);
  const M = makeMaterials(L);
  const bulk = L.bulk;
  const rig = createRig({
    hipX: 0.145,
    hipY: 0.99,
    thigh: 0.47,
    shin: 0.45,
    ankleY: 0.095,
    spineY: 0.1,
    chestY: 0.2,
    neckY: 0.47,
    headY: 0.04,
    shoulderX: 0.36 * (0.97 + 0.03 * bulk),
    shoulderY: 0.3,
    upper: 0.34,
    fore: 0.33,
    gripOffset: 0.1 * 1.14,
  });
  const g = rig.root;
  g.name = `trooper-${variant}`;
  g.userData.rig = rig;
  rig.head.scale.setScalar(1.12);
  const P = new Parts();
  const R = 0;
  const Lf = 1;

  buildPelvis(P, rig, M, L);
  buildTorso(P, rig, M, L, bulk, rand);
  buildHelmet(P, rig, M, L, variant);
  buildArms(P, rig, M, L, bulk, rand);
  buildLegs(P, rig, M, L);
  void R;
  void Lf;

  const tris = P.flush();
  // weapon
  const wb = buildWeapon(
    L.weapon,
    {
      metal: M.metal,
      poly: M.rubber,
      paint: M.paint2,
      accent: M.accent,
      lens: M.lens,
      glow: M.glow,
    },
    1.12,
    variant === 'heavy' ? '200' : variant === 'marksman' ? '07' : '30',
  );
  mountWeapon(rig, wb.group, wb.grips);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  g.userData.tris = tris;
  g.userData.variant = variant;
  return g;
}

// ---------------------------------------------------------------- pelvis

function buildPelvis(P: Parts, rig: Rig, M: Materials, L: Look) {
  const hips = rig.hips;
  const pelvis = loft(
    [
      { y: -0.14, rx: 0.17, rf: 0.125, rb: 0.12, p: 2.6 },
      { y: -0.06, rx: 0.205, rf: 0.15, rb: 0.14, p: 2.8 },
      { y: 0.05, rx: 0.225, rf: 0.16, rb: 0.148, p: 2.8 },
      { y: 0.12, rx: 0.215, rf: 0.15, rb: 0.14, p: 2.7 },
    ],
    { seg: 72, rings: 30 },
  );
  P.add(hips, M.suit, pelvis);
  // belt ring
  P.add(
    hips,
    M.paint2,
    loft(
      [
        { y: 0.026, rx: 0.226, rf: 0.162, rb: 0.15, p: 3 },
        { y: 0.032, rx: 0.236, rf: 0.172, rb: 0.16, p: 3 },
        { y: 0.09, rx: 0.236, rf: 0.172, rb: 0.16, p: 3 },
        { y: 0.098, rx: 0.226, rf: 0.162, rb: 0.15, p: 3 },
      ],
      { seg: 72, rings: 16 },
    ),
  );
  // codpiece & hip plates & tailbone
  P.add(
    hips,
    M.paint,
    panel(pelvis, {
      cx: 0,
      cy: -0.07,
      hw: 0.075,
      hh: 0.075,
      r: 0.03,
      h: 0.022,
      dir: [0, 0, 1],
      thr: 0.3,
    }),
  );
  P.add(
    hips,
    M.paint,
    panel(pelvis, {
      cx: 0,
      cy: -0.06,
      hw: 0.09,
      hh: 0.07,
      r: 0.03,
      h: 0.02,
      dir: [0, 0, -1],
      thr: 0.3,
    }),
  );
  for (const s of [-1, 1]) {
    P.add(
      hips,
      M.paint,
      panel(pelvis, {
        cx: 0,
        cy: -0.045,
        hw: 0.075,
        hh: 0.075,
        r: 0.03,
        h: 0.022,
        dir: [s, 0, 0],
        thr: 0.45,
        plane: 'zy',
      }),
    );
  }
  // buckle + belt plate
  P.add(hips, M.metal, transformGeo(rbox(0.07, 0.05, 0.016, 0.006), [0, 0.062, 0.178]));
  P.add(hips, M.accent, transformGeo(rbox(0.032, 0.022, 0.006, 0.003), [0, 0.062, 0.188]));
  // pouches + grenades
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const x = s * (0.085 + i * 0.062);
      const pz = 0.178 - i * 0.012;
      P.add(
        hips,
        M.paint2,
        transformGeo(rbox(0.056, 0.08, 0.04, 0.008), [x, 0.058, pz], [0, s * i * 0.18, 0]),
      );
      P.add(
        hips,
        M.rubber,
        transformGeo(rbox(0.058, 0.03, 0.044, 0.008), [x, 0.085, pz + 0.002], [0, s * i * 0.18, 0]),
      );
      P.add(
        hips,
        M.metal,
        transformGeo(rbox(0.016, 0.012, 0.006, 0.002), [x, 0.07, pz + 0.025], [0, s * i * 0.18, 0]),
      );
    }
  }
  // grenades on the back, rear utility pack
  P.add(hips, M.paint2, transformGeo(rbox(0.2, 0.07, 0.07, 0.012), [0, 0.06, -0.185]));
  for (const x of [-0.06, 0.06]) {
    P.add(hips, M.accent, transformGeo(cyl(0.022, 0.07, 'x', 0.005), [x, 0.015, -0.2]));
  }
  void L;
}

// ---------------------------------------------------------------- torso

function buildTorso(P: Parts, rig: Rig, M: Materials, L: Look, bulk: number, rand: () => number) {
  const { spine, chest, neck } = rig;
  // abdomen: ribbed undersuit with segmented plates
  const abd = loft(
    [
      { y: -0.1, rx: 0.19, rf: 0.14, rb: 0.13, p: 2.4 },
      { y: 0.04, rx: 0.183, rf: 0.14, rb: 0.13, p: 2.4 },
      { y: 0.16, rx: 0.2, rf: 0.15, rb: 0.135, p: 2.5 },
      { y: 0.26, rx: 0.225, rf: 0.165, rb: 0.145, p: 2.6 },
    ],
    { seg: 72, rings: 40 },
  );
  P.add(spine, M.suit, abd);
  for (let i = 0; i < 3; i++) {
    const cy = 0.025 + i * 0.075;
    P.add(
      spine,
      i === 1 ? M.paint2 : M.paint,
      panel(abd, {
        cx: 0,
        cy,
        hw: 0.115 + i * 0.012,
        hh: 0.033,
        r: 0.014,
        h: 0.024,
        dir: [0, 0, 1],
        thr: 0.22,
      }),
    );
    for (const s of [-1, 1]) {
      P.add(
        spine,
        M.paint2,
        panel(abd, {
          cx: 0,
          cy,
          hw: 0.04,
          hh: 0.028,
          r: 0.012,
          h: 0.018,
          dir: [s, 0, 0],
          thr: 0.5,
          plane: 'zy',
        }),
      );
    }
  }
  P.add(
    spine,
    M.paint,
    panel(abd, {
      cx: 0,
      cy: 0.1,
      hw: 0.11,
      hh: 0.14,
      r: 0.04,
      h: 0.02,
      dir: [0, 0, -1],
      thr: 0.35,
    }),
  );

  // chest shell
  const sh = bulk * 0.93;
  const keys: Ring[] = [
    { y: -0.07, rx: 0.21 * sh, rf: 0.15, rb: 0.135, cz: 0.005, p: 2.9 },
    { y: 0.06, rx: 0.276 * sh, rf: 0.2, rb: 0.165, cz: 0.01, p: 3.1 },
    { y: 0.2, rx: 0.305 * sh, rf: 0.232, rb: 0.178, cz: 0.012, p: 3.2 },
    { y: 0.33, rx: 0.318 * sh, rf: 0.195, rb: 0.168, cz: 0.01, p: 3.0 },
    { y: 0.42, rx: 0.24, rf: 0.145, rb: 0.135, cz: 0.0, p: 2.6 },
    { y: 0.47, rx: 0.125, rf: 0.1, rb: 0.1, cz: 0.0, p: 2.2 },
    { y: 0.495, rx: 0.1, rf: 0.095, rb: 0.095, cz: 0.0, p: 2.0 },
  ];
  const shell = loft(keys, { seg: 96, rings: 80, capBottom: true });
  P.add(chest, M.base, shell);
  // layered chest panels
  for (const s of [-1, 1]) {
    P.add(
      chest,
      M.paint,
      panel(shell, {
        cx: s * 0.112 * sh,
        cy: 0.2,
        hw: 0.105 * sh,
        hh: 0.09,
        r: 0.035,
        h: 0.03,
        dir: [s * 0.25, 0.1, 1],
        thr: 0.35,
        bevel: 0.009,
      }),
    );
    // lower rib plates
    P.add(
      chest,
      M.paint,
      panel(shell, {
        cx: s * 0.1 * sh,
        cy: 0.04,
        hw: 0.09 * sh,
        hh: 0.045,
        r: 0.02,
        h: 0.024,
        dir: [0, 0, 1],
        thr: 0.3,
      }),
    );
    // back plates
    P.add(
      chest,
      M.paint2,
      panel(shell, {
        cx: s * 0.1 * sh,
        cy: 0.2,
        hw: 0.1 * sh,
        hh: 0.12,
        r: 0.03,
        h: 0.022,
        dir: [0, 0, -1],
        thr: 0.35,
      }),
    );
  }
  P.add(
    chest,
    M.paint2,
    panel(shell, {
      cx: 0,
      cy: 0.16,
      hw: 0.048,
      hh: 0.165,
      r: 0.022,
      h: 0.04,
      dir: [0, 0, 1],
      thr: 0.45,
      bevel: 0.01,
    }),
  );
  P.add(
    chest,
    M.accent,
    panel(shell, {
      cx: 0,
      cy: 0.215,
      hw: 0.018,
      hh: 0.032,
      r: 0.008,
      h: 0.046,
      dir: [0, 0, 1],
      thr: 0.5,
      bevel: 0.004,
      slack: 0.012,
    }),
  );
  // vent slots (dark) on the upper chest
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const sx = s * 0.15 * sh;
      P.add(
        chest,
        M.rubber,
        transformGeo(
          rbox(0.045, 0.006, 0.01, 0.002),
          [sx, 0.275 - i * 0.017, 0.213 - Math.abs(sx) * 0.1],
          [0, -s * 0.28, 0],
        ),
      );
    }
  }
  // stencil + emblem decals (patches carved from the shell)
  P.add(
    chest,
    M.emblem,
    region(
      shell,
      (p, n) => Math.min(0.036 - Math.hypot(p.x - 0.09 * sh, p.y - 0.255), face(n, [0, 0, 1], 0.5)),
      0.0295 + 0.0012,
      0.0001,
      0.0,
      (p) => [(p.x - 0.09 * sh) / 0.072 + 0.5, (p.y - 0.255) / 0.072 + 0.5],
    ),
  );

  // collar / neck ring
  P.add(
    chest,
    M.paint2,
    loft(
      [
        { y: 0.44, rx: 0.15, rf: 0.115, rb: 0.115, p: 2.4 },
        { y: 0.5, rx: 0.115, rf: 0.092, rb: 0.092, p: 2.2 },
        { y: 0.555, rx: 0.1, rf: 0.085, rb: 0.088, p: 2.1 },
      ],
      { seg: 56, rings: 14 },
    ),
  );
  // back power pack: extruded plates + tanks
  const packShape = polyShape(
    [
      [-0.11, -0.14],
      [0.11, -0.14],
      [0.125, 0.0],
      [0.105, 0.15],
      [-0.105, 0.15],
      [-0.125, 0.0],
    ],
    0.03,
  );
  const pack = plate(packShape, {
    depth: 0.07,
    bevel: 0.012,
    maxEdge: 0.02,
    map: compose(bendY(0.5), xform([0, 0.19, -0.2], [0, Math.PI, 0])),
  });
  P.add(chest, M.paint2, pack);
  P.add(chest, M.metal, transformGeo(rbox(0.16, 0.16, 0.02, 0.006), [0, 0.2, -0.285]));
  for (let i = 0; i < 6; i++)
    P.add(
      chest,
      M.rubber,
      transformGeo(rbox(0.13, 0.008, 0.012, 0.002), [0, 0.14 + i * 0.022, -0.294]),
    );
  for (const s of [-1, 1]) {
    P.add(chest, M.accent, transformGeo(cyl(0.032, 0.34, 'y', 0.008), [s * 0.085, 0.2, -0.25]));
    P.add(chest, M.metal, transformGeo(cyl(0.034, 0.025, 'y', 0.006), [s * 0.085, 0.31, -0.25]));
    P.add(
      chest,
      M.glow,
      transformGeo(new THREE.SphereGeometry(0.008, 10, 8), [s * 0.085, 0.325, -0.25]),
    );
  }
  P.add(
    chest,
    M.stencil,
    region(
      shell,
      (p, n) =>
        Math.min(0.06 - Math.abs(p.x + 0.0), 0.02 - Math.abs(p.y - 0.02), face(n, [0, 0, -1], 0.5)),
      0.0001,
      0.0001,
      0,
      (p) => [(p.x + 0.06) / 0.12, (p.y - 0.0) / 0.04],
    ),
  );
  // neck: ribbed lathe
  const neckGeo = lathe(
    [
      [0.075, -0.08],
      [0.062, -0.02],
      [0.056, 0.02],
      [0.062, 0.06],
      [0.07, 0.1],
    ],
    36,
    { rings: 20 },
  );
  P.add(neck, M.suit, neckGeo);
  // radio antenna whip on the back-right shoulder
  P.add(
    chest,
    M.rubber,
    tube(
      [new V3(-0.2, 0.34, -0.14), new V3(-0.205, 0.55, -0.16), new V3(-0.19, 0.8, -0.17)],
      (t) => 0.004 * (1 - 0.6 * t),
      { radial: 6, tubular: 14, round: 0.003 },
    ),
  );
  P.add(chest, M.metal, transformGeo(cyl(0.011, 0.02, 'y', 0.003), [-0.2, 0.345, -0.14]));
  void rand;
  void L;
}

// ---------------------------------------------------------------- helmet

function buildHelmet(P: Parts, rig: Rig, M: Materials, L: Look, variant: TrooperVariant) {
  const head = rig.head;
  const keys: Ring[] = [
    { y: -0.07, rx: 0.075, rf: 0.082, rb: 0.08, cz: 0.0, p: 2 },
    { y: 0.0, rx: 0.098, rf: 0.112, rb: 0.1, cz: 0.012, p: 2.3 },
    { y: 0.05, rx: 0.115, rf: 0.14, rb: 0.115, cz: 0.022, p: 2.4 },
    { y: 0.11, rx: 0.127, rf: 0.158, rb: 0.135, cz: 0.022, p: 2.5 },
    { y: 0.18, rx: 0.134, rf: 0.162, rb: 0.146, cz: 0.014, p: 2.5 },
    { y: 0.25, rx: 0.128, rf: 0.15, rb: 0.142, cz: 0.008, p: 2.4 },
    { y: 0.31, rx: 0.105, rf: 0.118, rb: 0.122, cz: 0.002, p: 2.2 },
    { y: 0.345, rx: 0.064, rf: 0.07, rb: 0.078, cz: 0.0, p: 2.0 },
    { y: 0.366, rx: 0.024, rf: 0.026, rb: 0.03, cz: 0.0, p: 2.0 },
    { y: 0.372, rx: 0.004, rf: 0.004, rb: 0.004, cz: 0.0, p: 2.0 },
  ];
  const shell = loft(keys, { seg: 128, rings: 104 });
  // forward dome shift deformation: jaw juts forward at the bottom
  P.add(head, M.base, shell);
  const ang = (p: THREE.Vector3) => Math.atan2(p.x, p.z - 0.02);
  // visor frame + visor glass
  const yBot = (a: number) =>
    0.088 +
    0.062 * Math.pow(Math.min(1, Math.abs(a) / 1.5), 1.6) -
    0.022 * Math.exp(-((a / 0.3) ** 2));
  const yTop = (a: number) =>
    0.252 -
    0.035 * Math.pow(Math.min(1, Math.abs(a) / 1.5), 2.2) +
    0.012 * Math.exp(-((a / 0.5) ** 2));
  const visorSdf = (grow: number) => (p: THREE.Vector3, n: THREE.Vector3) => {
    const a = ang(p);
    const lat = (1.52 + grow * 5 - Math.abs(a)) * 0.14;
    return Math.min(
      lat,
      p.y - yBot(a) + grow,
      yTop(a) + grow - p.y,
      n.z * 0.4 + 0.2 + Math.abs(n.x) * 0.5,
    );
  };
  P.add(head, M.paint2, region(shell, visorSdf(0.016), 0.014, 0.008, 0.004));
  P.add(head, M.visor, region(shell, visorSdf(0), 0.022, 0.007, 0.004));
  // brow plate above visor
  P.add(
    head,
    M.paint,
    region(
      shell,
      (p, n) => Math.min(rrSdf(p.x, p.y, 0, 0.285, 0.1, 0.034, 0.02), face(n, [0, 0.55, 1], 0.45)),
      0.018,
      0.007,
      0.004,
    ),
  );
  // chin / mandible guard with vents
  P.add(
    head,
    M.paint,
    region(
      shell,
      (p, n) =>
        Math.min(
          rrSdf(p.x, p.y, 0, 0.03, 0.062 - Math.max(0, 0.05 - p.y) * 0.5, 0.05, 0.02),
          face(n, [0, -0.1, 1], 0.55),
        ),
      0.028,
      0.009,
      0.004,
    ),
  );
  for (let i = -2; i <= 2; i++) {
    P.add(
      head,
      M.rubber,
      transformGeo(
        rbox(0.0075, 0.04, 0.012, 0.002),
        [i * 0.016, 0.04, 0.146 - Math.abs(i) * 0.005 + 0.044],
        [0, i * -0.08, 0],
      ),
    );
  }
  // cheek plates / side armour
  for (const s of [-1, 1]) {
    P.add(
      head,
      M.paint,
      region(
        shell,
        (p, n) => Math.min(rrSdf(p.z, p.y, 0.0, 0.1, 0.085, 0.07, 0.025), face(n, [s, 0, 0], 0.55)),
        0.022,
        0.008,
        0.004,
      ),
    );
    // ear comm pod
    P.add(
      head,
      M.paint2,
      transformGeo(cyl(0.047, 0.045, 'x', 0.008, 32), [s * 0.152, 0.14, -0.02]),
    );
    P.add(head, M.metal, transformGeo(cyl(0.028, 0.012, 'x', 0.003, 24), [s * 0.178, 0.14, -0.02]));
    P.add(head, M.glow, transformGeo(cyl(0.007, 0.006, 'x', 0.002, 12), [s * 0.185, 0.14, -0.02]));
    // intake pod angled at the jaw
    const pod = lathe(
      [
        [0.0001, 0],
        [0.03, 0.0],
        [0.036, 0.01],
        [0.036, 0.028],
        [0.03, 0.036],
        [0.0001, 0.038],
      ],
      28,
      { rings: 24 },
    );
    pod.rotateX(Math.PI / 2);
    pod.rotateY(s * 0.55);
    pod.translate(s * 0.09, 0.025, 0.115);
    P.add(head, M.paint2, pod);
  }
  // dorsal crest fin following the dome
  const crestPts: [number, number][] = [
    [0.15, 0.2],
    [0.125, 0.285],
    [0.06, 0.352],
    [-0.03, 0.384],
    [-0.1, 0.35],
    [-0.152, 0.265],
    [-0.168, 0.17],
    [-0.15, 0.17],
    [-0.128, 0.24],
    [-0.085, 0.31],
    [-0.03, 0.345],
    [0.04, 0.33],
    [0.095, 0.275],
    [0.115, 0.22],
  ];
  P.add(head, M.paint2, slabZY(crestPts, 0.026, 0.006, 0.01));
  for (let i = 0; i < 5; i++) {
    P.add(
      head,
      M.rubber,
      transformGeo(
        rbox(0.03, 0.01, 0.006, 0.002),
        [0, 0.385 - i * 0.002, 0.03 - i * 0.04],
        [0.3 + i * 0.28, 0, 0],
      ),
    );
  }
  // rear neck guard
  P.add(
    head,
    M.paint2,
    region(
      shell,
      (p, n) => Math.min(rrSdf(p.x, p.y, 0, 0.035, 0.08, 0.04, 0.02), face(n, [0, 0, -1], 0.5)),
      0.02,
      0.007,
      0.004,
    ),
  );
  // variant extras
  if (variant === 'marksman') {
    // rangefinder monocle on the right side
    P.add(head, M.metal, transformGeo(cyl(0.022, 0.07, 'z', 0.004, 24), [-0.1, 0.235, 0.12]));
    P.add(head, M.lens, transformGeo(new THREE.CircleGeometry(0.0185, 20), [-0.1, 0.235, 0.1555]));
    P.add(head, M.paint2, transformGeo(rbox(0.04, 0.03, 0.05, 0.008), [-0.12, 0.215, 0.08]));
  }
  if (variant === 'heavy') {
    // reinforced brow bar + side blast plates
    P.add(
      head,
      M.paint2,
      region(
        shell,
        (p, n) =>
          Math.min(rrSdf(p.x, p.y, 0, 0.33, 0.1, 0.022, 0.012), face(n, [0, 0.8, 0.6], 0.3)),
        0.034,
        0.008,
        0.004,
      ),
    );
    for (const s of [-1, 1])
      P.add(
        head,
        M.accent,
        region(
          shell,
          (p, n) =>
            Math.min(rrSdf(p.z, p.y, 0.06, 0.245, 0.04, 0.012, 0.005), face(n, [s, 0, 0], 0.55)),
          0.026,
          0.004,
          0.003,
        ),
      );
  }
  if (variant === 'medic') {
    for (const s of [-1, 1])
      P.add(head, M.accent, transformGeo(cyl(0.012, 0.007, 'x', 0.002, 16), [s * 0.0, 0.25, 0.0]));
  }
  void L;
  void sphereGeo;
  void rrect;
}

// ---------------------------------------------------------------- arms

function buildArms(P: Parts, rig: Rig, M: Materials, L: Look, bulk: number, rand: () => number) {
  const paul = L.pauldron * 0.72;
  const hand = buildHandGeos({ scale: 1.14, armored: true });
  // right-side authored (outward = -X)
  const upper = loft(
    [
      { y: 0.04, rx: 0.062, rf: 0.065, rb: 0.062, p: 2.4 },
      { y: -0.08, rx: 0.066, rf: 0.07, rb: 0.064, p: 2.4 },
      { y: -0.22, rx: 0.058, rf: 0.06, rb: 0.058, p: 2.3 },
      { y: -0.34, rx: 0.05, rf: 0.052, rb: 0.052, p: 2.3 },
    ],
    { seg: 40, rings: 32 },
  );
  const fore = loft(
    [
      { y: 0.0, rx: 0.052, rf: 0.054, rb: 0.052, p: 2.3 },
      { y: -0.08, rx: 0.066, rf: 0.066, rb: 0.062, p: 2.5 },
      { y: -0.2, rx: 0.07, rf: 0.07, rb: 0.062, p: 2.7 },
      { y: -0.3, rx: 0.058, rf: 0.056, rb: 0.052, p: 2.5 },
      { y: -0.335, rx: 0.052, rf: 0.05, rb: 0.048, p: 2.3 },
    ],
    { seg: 44, rings: 36 },
  );
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    void s; // world sign of this arm
    const mir = (geo: THREE.BufferGeometry) => (i === 0 ? geo : mergeAll([geo], true));
    const add = (j: THREE.Object3D, m: THREE.Material, geo: THREE.BufferGeometry) =>
      P.add(j, m, mir(geo));
    const U = rig.upperArm[i];
    const F = rig.foreArm[i];
    const H = rig.hand[i];
    const PD = rig.pauldron[i];
    add(U, M.suit, upper);
    add(
      U,
      M.paint2,
      panel(upper, {
        cx: 0,
        cy: -0.1,
        hw: 0.04,
        hh: 0.075,
        r: 0.02,
        h: 0.016,
        dir: [-1, 0, 0],
        thr: 0.45,
        plane: 'zy',
      }),
    );
    add(
      U,
      M.paint,
      panel(upper, {
        cx: 0,
        cy: -0.22,
        hw: 0.045,
        hh: 0.045,
        r: 0.02,
        h: 0.014,
        dir: [-1, 0, 0],
        thr: 0.4,
        plane: 'zy',
      }),
    );
    // elbow cup (articulated)
    add(U, M.paint, transformGeo(sphereGeo(0.062, 0.92, 1.05, 1.15, 28), [-0.004, -0.345, -0.03]));
    add(U, M.metal, transformGeo(cyl(0.056, 0.016, 'x', 0.004, 28), [-0.0, -0.345, 0.0]));
    // forearm gauntlet
    add(F, M.paint2, fore);
    add(
      F,
      M.paint,
      panel(fore, {
        cx: 0,
        cy: -0.17,
        hw: (y) => 0.05 + (-0.17 - y) * 0.0,
        hh: 0.12,
        r: 0.03,
        h: 0.022,
        dir: [-1, 0, 0.25],
        thr: 0.35,
        plane: 'zy',
        bevel: 0.008,
      }),
    );
    add(
      F,
      M.paint,
      panel(fore, {
        cx: 0,
        cy: -0.17,
        hw: 0.055,
        hh: 0.11,
        r: 0.03,
        h: 0.02,
        dir: [0, 0.2, 1],
        thr: 0.5,
        plane: 'xy',
      }),
    );
    add(
      F,
      M.accent,
      panel(fore, {
        cx: 0,
        cy: -0.07,
        hw: 0.04,
        hh: 0.014,
        r: 0.006,
        h: 0.026,
        dir: [-1, 0, 0.4],
        thr: 0.2,
        plane: 'zy',
        slack: 0.004,
      }),
    );
    // wrist guard + hand
    add(F, M.paint2, transformGeo(cyl(0.056, 0.03, 'y', 0.006, 28), [0, -0.325, 0]));
    for (const m of hand.glove) add(H, M.rubber, m);
    for (const m of hand.plate) add(H, M.paint, m);
    // pauldron: 3 layered lames + dome + emblem
    const dome = loft(
      [
        { y: -0.115, rx: 0.15 * paul, rf: 0.13 * paul, rb: 0.125 * paul, cx: -0.04, p: 3.4 },
        { y: -0.07, rx: 0.172 * paul, rf: 0.148 * paul, rb: 0.14 * paul, cx: -0.036, p: 3.3 },
        { y: -0.02, rx: 0.186 * paul, rf: 0.158 * paul, rb: 0.148 * paul, cx: -0.03, p: 3.2 },
        { y: 0.04, rx: 0.178 * paul, rf: 0.152 * paul, rb: 0.142 * paul, cx: -0.03, p: 3.0 },
        { y: 0.1, rx: 0.15 * paul, rf: 0.125 * paul, rb: 0.118 * paul, cx: -0.034, p: 2.8 },
        { y: 0.145, rx: 0.1 * paul, rf: 0.08 * paul, rb: 0.078 * paul, cx: -0.038, p: 2.5 },
        { y: 0.168, rx: 0.045 * paul, rf: 0.04 * paul, rb: 0.04 * paul, cx: -0.04, p: 2.2 },
        { y: 0.176, rx: 0.003, rf: 0.003, rb: 0.003, cx: -0.04, p: 2 },
      ],
      { seg: 72, rings: 52 },
    );
    const tilt = 0.3;
    const dome2 = transformGeo(dome.clone(), [0, 0.01, 0], [0, 0, tilt]);
    add(PD, M.base, dome2);
    // ridge fin on the dome
    const fin = slabZY(
      [
        [0.12, 0.0],
        [0.06, 0.1],
        [-0.02, 0.17],
        [-0.1, 0.1],
        [-0.13, 0.0],
        [-0.07, 0.07],
        [-0.02, 0.12],
        [0.05, 0.075],
      ],
      0.02,
      0.004,
      0.006,
    );
    add(PD, M.accent, transformGeo(fin, [-0.074 * paul - 0.005, 0.02, 0.0], [0, 0, tilt]));
    // lower lame plate hanging below the dome
    const lame = loft(
      [
        { y: -0.205, rx: 0.12 * paul, rf: 0.105 * paul, rb: 0.1 * paul, cx: -0.04, p: 3.0 },
        { y: -0.17, rx: 0.15 * paul, rf: 0.13 * paul, rb: 0.122 * paul, cx: -0.046, p: 3.0 },
        { y: -0.12, rx: 0.17 * paul, rf: 0.146 * paul, rb: 0.136 * paul, cx: -0.044, p: 3.0 },
      ],
      { seg: 64, rings: 18 },
    );
    add(PD, M.paint2, transformGeo(lame, [0, 0.0, 0], [0, 0, tilt * 0.8]));
    // emblem decal on outward face
    add(
      PD,
      M.emblem,
      region(
        dome2,
        (p, n) => Math.min(0.052 * paul - Math.hypot(p.z, p.y - 0.045), -n.x * 1 - 0.55),
        0.0012,
        0.0001,
        0,
        (p) => [-p.z / (0.1 * paul) + 0.5, (p.y - 0.045) / (0.1 * paul) + 0.5],
      ),
    );
    void bulk;
    void rand;
  }
}

// ---------------------------------------------------------------- legs

function buildLegs(P: Parts, rig: Rig, M: Materials, L: Look) {
  const thigh = loft(
    [
      { y: 0.05, rx: 0.098, rf: 0.098, rb: 0.092, p: 2.4 },
      { y: -0.1, rx: 0.1, rf: 0.104, rb: 0.096, p: 2.4 },
      { y: -0.28, rx: 0.088, rf: 0.092, rb: 0.088, p: 2.3 },
      { y: -0.47, rx: 0.072, rf: 0.076, rb: 0.07, p: 2.2 },
    ],
    { seg: 60, rings: 56 },
  );
  const shin = loft(
    [
      { y: 0.03, rx: 0.07, rf: 0.074, rb: 0.07, p: 2.3 },
      { y: -0.08, rx: 0.074, rf: 0.07, rb: 0.088, p: 2.4 },
      { y: -0.22, rx: 0.07, rf: 0.062, rb: 0.086, p: 2.4 },
      { y: -0.36, rx: 0.056, rf: 0.052, rb: 0.064, p: 2.3 },
      { y: -0.45, rx: 0.05, rf: 0.05, rb: 0.052, p: 2.2 },
    ],
    { seg: 56, rings: 52 },
  );
  const boot = loftZ(
    [
      { z: -0.11, w: 0.04, top: 0.05, bot: 0.07, yc: -0.03, p: 2.6 },
      { z: -0.085, w: 0.056, top: 0.07, bot: 0.08, yc: -0.025, p: 2.8 },
      { z: 0.0, w: 0.066, top: 0.085, bot: 0.09, yc: -0.0, p: 3 },
      { z: 0.1, w: 0.068, top: 0.05, bot: 0.095, yc: -0.04, p: 3 },
      { z: 0.19, w: 0.066, top: 0.036, bot: 0.09, yc: -0.052, p: 3 },
      { z: 0.255, w: 0.052, top: 0.026, bot: 0.088, yc: -0.056, p: 2.8 },
      { z: 0.285, w: 0.03, top: 0.016, bot: 0.085, yc: -0.058, p: 2.4 },
      { z: 0.295, w: 0.004, top: 0.004, bot: 0.07, yc: -0.06, p: 2 },
    ],
    44,
  );
  const sole = loftZ(
    [
      { z: -0.12, w: 0.045, top: 0.018, bot: 0.018, yc: -0.123, p: 3 },
      { z: -0.09, w: 0.06, top: 0.02, bot: 0.02, yc: -0.1, p: 3 },
      { z: 0.1, w: 0.073, top: 0.02, bot: 0.02, yc: -0.1, p: 3 },
      { z: 0.26, w: 0.06, top: 0.02, bot: 0.02, yc: -0.1, p: 3 },
      { z: 0.3, w: 0.03, top: 0.015, bot: 0.016, yc: -0.1, p: 2.6 },
    ],
    36,
  );
  const cuff = loft(
    [
      { y: 0.0, rx: 0.07, rf: 0.07, rb: 0.074, p: 2.3 },
      { y: 0.06, rx: 0.084, rf: 0.08, rb: 0.086, p: 2.4 },
      { y: 0.12, rx: 0.075, rf: 0.075, rb: 0.08, p: 2.3 },
    ],
    { seg: 40, rings: 12 },
  );
  // knee cap authored for the right (and mirrored)
  const knee = plate(
    polyShape(
      [
        [-0.06, -0.075],
        [0.06, -0.075],
        [0.066, 0.0],
        [0.04, 0.07],
        [0, 0.092],
        [-0.04, 0.07],
        [-0.066, 0.0],
      ],
      0.014,
    ),
    {
      depth: 0.03,
      bevel: 0.012,
      bevelSegs: 4,
      maxEdge: 0.016,
      map: compose(
        (v) =>
          (v.z += 0.04 * Math.max(0, 1 - (v.x / 0.07) ** 2) * Math.max(0, 1 - (v.y / 0.1) ** 2)),
        bendY(0.12),
        bendX(0.4),
        xform([0, 0.01, 0.08]),
      ),
    },
  );
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    const T = rig.thigh[i];
    const S = rig.shin[i];
    const F = rig.foot[i];
    const flip = (geo: THREE.BufferGeometry) => (i === 0 ? geo : mergeAll([geo], true));
    const add = (j: THREE.Object3D, m: THREE.Material, geo: THREE.BufferGeometry) =>
      P.add(j, m, flip(geo));
    add(T, M.suit, thigh);
    add(
      T,
      M.paint,
      panel(thigh, {
        cx: 0,
        cy: -0.2,
        hw: (y) => 0.058 - (y + 0.2) * 0.06 * -0.3 + 0.0,
        hh: 0.17,
        r: 0.03,
        h: 0.026,
        dir: [-0.15, 0, 1],
        thr: 0.45,
        bevel: 0.009,
      }),
    );
    add(
      T,
      M.paint2,
      panel(thigh, {
        cx: 0,
        cy: -0.12,
        hw: 0.04,
        hh: 0.075,
        r: 0.025,
        h: 0.03,
        dir: [-0.15, 0, 1],
        thr: 0.5,
        bevel: 0.006,
        slack: 0.012,
      }),
    );
    add(
      T,
      M.paint,
      panel(thigh, {
        cx: 0,
        cy: -0.17,
        hw: 0.075,
        hh: 0.2,
        r: 0.03,
        h: 0.022,
        dir: [-1, 0, 0.1],
        thr: 0.5,
        plane: 'zy',
      }),
    );
    add(
      T,
      M.paint2,
      panel(thigh, {
        cx: 0,
        cy: -0.2,
        hw: 0.075,
        hh: 0.2,
        r: 0.03,
        h: 0.018,
        dir: [0, 0, -1],
        thr: 0.6,
      }),
    );
    // tasset hanging off the hip
    const tasset = plate(
      polyShape(
        [
          [-0.065, 0.0],
          [0.065, 0.0],
          [0.058, -0.1],
          [0.0, -0.135],
          [-0.058, -0.1],
        ],
        0.014,
      ),
      {
        depth: 0.012,
        bevel: 0.006,
        maxEdge: 0.014,
        map: compose(bendY(0.12), xform([0, 0.04, 0.108], [0.18, 0, 0])),
      },
    );
    add(T, M.paint2, tasset);
    add(S, M.suit, shin);
    add(S, M.paint, knee);
    add(
      S,
      M.paint2,
      panel(shin, {
        cx: 0,
        cy: -0.2,
        hw: (y) => 0.05 + (y + 0.2) * -0.04,
        hh: 0.19,
        r: 0.03,
        h: 0.028,
        dir: [0, 0, 1],
        thr: 0.55,
        bevel: 0.01,
      }),
    );
    add(
      S,
      M.paint,
      panel(shin, {
        cx: 0,
        cy: -0.2,
        hw: 0.065,
        hh: 0.17,
        r: 0.03,
        h: 0.022,
        dir: [-1, 0, 0.2],
        thr: 0.55,
        plane: 'zy',
      }),
    );
    add(
      S,
      M.paint,
      panel(shin, {
        cx: 0,
        cy: -0.14,
        hw: 0.065,
        hh: 0.14,
        r: 0.04,
        h: 0.022,
        dir: [0, 0, -1],
        thr: 0.5,
      }),
    );
    add(
      S,
      M.accent,
      panel(shin, {
        cx: 0,
        cy: -0.07,
        hw: 0.04,
        hh: 0.012,
        r: 0.006,
        h: 0.034,
        dir: [0, 0, 1],
        thr: 0.5,
        bevel: 0.004,
        slack: 0.004,
      }),
    );
    add(S, M.paint2, cuff.clone().translate(0, -0.45, 0));
    add(F, M.base, boot);
    add(F, M.rubber, sole);
    add(
      F,
      M.paint2,
      panel(boot, {
        cx: 0,
        cy: -0.05,
        hw: 0.08,
        hh: 0.05,
        r: 0.02,
        h: 0.014,
        dir: [0, 0.9, 0.6],
        thr: 0.4,
        plane: 'xz',
        slack: 0.004,
      }),
    );
    void s;
  }
  void L;
}
