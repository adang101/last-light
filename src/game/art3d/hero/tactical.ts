// Original XCOM-2-inspired tactical soldier: stylised-realistic, heroic proportions, sculpted face,
// plate carrier over fatigues, big gloves and chunky boots. Team colour carried by accent stripes.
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
  deform,
  V3,
  rng,
  smooth,
} from './geo';
import { createRig, mountWeapon, type Rig } from './rig';
import { buildHandGeos } from './hand';
import { buildWeapon, type WeaponKind } from './weapons';
import {
  surface,
  emissive,
  skinTexture,
  irisTexture,
  fineNormal,
  decalMat,
  emblemTexture,
} from './tex';
import { panel, slabZY, type TrooperVariant } from './armored';
import {
  sculptHead,
  earGeo,
  eyeGeo,
  hairShell,
  beardShell,
  ponytail,
  neckGeo,
  HEAD_CY,
} from './head';

interface Look {
  fatigue: number;
  armor: number;
  armor2: number;
  team: number;
  skin: number[];
  hair: number;
  hairStyle: 'crop' | 'short' | 'long' | 'none';
  beard: 'none' | 'stubble' | 'full';
  headgear: 'helmet' | 'beanie' | 'band' | 'none';
  weapon: WeaponKind;
  iris: string;
  face: { jaw: number; brow: number; nose: number; chin: number; cheek: number };
  tag: string;
}

const LOOKS: Record<TrooperVariant, Look> = {
  assault: {
    fatigue: 0x3f4b52,
    armor: 0x24272c,
    armor2: 0x4b5057,
    team: 0xff7a1c,
    skin: [212, 160, 128],
    hair: 0x2a1d14,
    hairStyle: 'crop',
    beard: 'stubble',
    headgear: 'helmet',
    weapon: 'rifle',
    iris: '#4a7ea8',
    face: { jaw: 1.05, brow: 1.0, nose: 1.0, chin: 1.0, cheek: 1.0 },
    tag: 'A1',
  },
  heavy: {
    fatigue: 0x4d4a3c,
    armor: 0x2b2a28,
    armor2: 0x54524c,
    team: 0xe63a3a,
    skin: [150, 102, 76],
    hair: 0x151210,
    hairStyle: 'none',
    beard: 'full',
    headgear: 'band',
    weapon: 'mg',
    iris: '#3b2a1e',
    face: { jaw: 1.18, brow: 1.25, nose: 1.15, chin: 1.2, cheek: 0.9 },
    tag: 'H4',
  },
  marksman: {
    fatigue: 0x3f4d3b,
    armor: 0x202326,
    armor2: 0x474c46,
    team: 0x28c4d8,
    skin: [232, 186, 156],
    hair: 0x6a4a2a,
    hairStyle: 'short',
    beard: 'stubble',
    headgear: 'beanie',
    weapon: 'sniper',
    iris: '#5d8a5a',
    face: { jaw: 0.95, brow: 0.85, nose: 0.9, chin: 0.95, cheek: 1.1 },
    tag: 'M9',
  },
  medic: {
    fatigue: 0x474b4e,
    armor: 0x3a3f45,
    armor2: 0xd6d8d4,
    team: 0x6ddc7c,
    skin: [188, 132, 102],
    hair: 0x1d1511,
    hairStyle: 'long',
    beard: 'none',
    headgear: 'band',
    weapon: 'pdw',
    iris: '#6a4a2a',
    face: { jaw: 0.88, brow: 0.8, nose: 0.85, chin: 0.85, cheek: 1.25 },
    tag: 'S2',
  },
};

interface M {
  fabric: THREE.MeshPhysicalMaterial;
  fabric2: THREE.MeshPhysicalMaterial;
  base: THREE.MeshPhysicalMaterial;
  armor: THREE.MeshPhysicalMaterial;
  armor2: THREE.MeshPhysicalMaterial;
  team: THREE.MeshPhysicalMaterial;
  leather: THREE.MeshPhysicalMaterial;
  rubber: THREE.MeshPhysicalMaterial;
  metal: THREE.MeshPhysicalMaterial;
  skin: THREE.MeshPhysicalMaterial;
  hair: THREE.MeshPhysicalMaterial;
  eye: THREE.MeshPhysicalMaterial;
  lens: THREE.MeshPhysicalMaterial;
  glow: THREE.MeshStandardMaterial;
  emblem: THREE.MeshStandardMaterial;
  teeth: THREE.MeshStandardMaterial;
}

function mats(L: Look, seed: number): M {
  const ar = {
    kind: 'armor' as const,
    tileMeters: 0.7,
    roughness: 0.78,
    wearColor: 0x8a8d92,
    wearAmount: 0.75,
    normalScale: 0.8,
    offset: true,
  };
  const skinMap = skinTexture(
    L.skin,
    L.beard === 'none' ? 0.1 : 0.55,
    '#' + new THREE.Color(L.hair).getHexString(),
    seed,
  );
  return {
    fabric: surface({
      color: L.fatigue,
      kind: 'fabric',
      tileMeters: 0.12,
      roughness: 1,
      metalness: 0,
      normalScale: 1.2,
      sheen: 0.25,
      sheenColor: 0x707868,
      name: 'fabric',
    }),
    fabric2: surface({
      color: new THREE.Color(L.fatigue).multiplyScalar(0.62).getHex(),
      kind: 'fabric',
      tileMeters: 0.1,
      roughness: 1,
      normalScale: 1.2,
      sheen: 0.2,
      sheenColor: 0x606858,
      name: 'fabric2',
    }),
    base: surface({ ...ar, color: L.armor, clearcoat: 0.3, name: 'abase', offset: false }),
    armor: surface({ ...ar, color: L.armor, clearcoat: 0.3, name: 'armor' }),
    armor2: surface({ ...ar, color: L.armor2, clearcoat: 0.25, name: 'armor2' }),
    team: surface({ ...ar, color: L.team, clearcoat: 0.4, wearAmount: 0.4, name: 'team' }),
    leather: surface({
      color: 0x1a1917,
      kind: 'rubber',
      tileMeters: 0.08,
      roughness: 0.8,
      metalness: 0,
      normalScale: 1.2,
      sheen: 0.1,
      sheenColor: 0x333333,
      name: 'leather',
    }),
    rubber: surface({
      color: 0x141414,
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
      roughness: 0.65,
      name: 'metal',
    }),
    skin: new THREE.MeshPhysicalMaterial({
      name: 'skin',
      map: skinMap,
      normalMap: fineNormal(7, 4),
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.52,
      metalness: 0,
      sheen: 0.6,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color(0xffb09a),
      clearcoat: 0.12,
      clearcoatRoughness: 0.5,
    }),
    hair: surface({
      color: L.hair,
      kind: 'hair',
      tileMeters: 0.12,
      roughness: 0.55,
      metalness: 0,
      normalScale: 1.6,
      sheen: 1,
      sheenColor: 0xaa8866,
      name: 'hair',
    }),
    eye: new THREE.MeshPhysicalMaterial({
      name: 'eye',
      map: irisTexture(L.iris),
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      metalness: 0,
    }),
    lens: new THREE.MeshPhysicalMaterial({
      name: 'lens',
      color: 0x0a1218,
      roughness: 0.05,
      metalness: 0.6,
      clearcoat: 1,
      emissive: L.team,
      emissiveIntensity: 0.25,
    }),
    glow: emissive(L.team, 3),
    emblem: decalMat(emblemTexture('#e8e8e0'), 0.9),
    teeth: new THREE.MeshStandardMaterial({ color: 0xe6e0d4, roughness: 0.3 }),
  };
}

export function buildTacticalSoldier(
  variant: TrooperVariant,
  opts: { seed?: number } = {},
): THREE.Group {
  const L = LOOKS[variant];
  const seed = opts.seed ?? 3;
  const rand = rng(seed * 77 + variant.length);
  const m = mats(L, seed + variant.length);
  const rig = createRig({
    hipX: 0.1,
    hipY: 0.93,
    thigh: 0.45,
    shin: 0.43,
    ankleY: 0.085,
    spineY: 0.09,
    chestY: 0.17,
    neckY: 0.42,
    headY: 0.085,
    shoulderX: 0.285,
    shoulderY: 0.27,
    upper: 0.31,
    fore: 0.29,
    gripOffset: 0.108,
  });
  const g = rig.root;
  g.name = `tactical-${variant}`;
  g.userData.rig = rig;
  const P = new Parts();
  const heavy = variant === 'heavy';
  const bulk = heavy ? 1.1 : variant === 'medic' ? 0.93 : 1;
  buildBody(P, rig, m, L, bulk, variant);
  buildHeadAndGear(P, rig, m, L, variant, rand);
  buildLimbs(P, rig, m, L, bulk, variant);
  const tris = P.flush();
  const wb = buildWeapon(
    L.weapon,
    { metal: m.metal, poly: m.rubber, paint: m.armor, accent: m.team, lens: m.lens, glow: m.glow },
    1.0,
    variant === 'heavy' ? '120' : '30',
  );
  mountWeapon(rig, wb.group, wb.grips);
  g.traverse((o) => {
    const me = o as THREE.Mesh;
    if (me.isMesh) {
      me.castShadow = true;
      me.receiveShadow = true;
    }
  });
  g.userData.tris = tris;
  g.userData.variant = variant;
  return g;
}

function wrinkle(geo: THREE.BufferGeometry, ys: number[], amp: number, k = 90) {
  deform(geo, (v) => {
    let w = 0;
    for (const y of ys) w += Math.exp(-(((v.y - y) / 0.035) ** 2));
    if (w < 0.01) return;
    const a = Math.atan2(v.x, v.z);
    const fold = Math.sin(v.y * k + a * 3.0) * Math.cos(a * 5 + v.y * 20);
    const r = Math.hypot(v.x, v.z) || 1;
    const s = 1 + (amp * w * fold) / r;
    v.x *= s;
    v.z *= s;
  });
}

// ---------------------------------------------------------------- torso

function buildBody(P: Parts, rig: Rig, M: M, L: Look, bulk: number, variant: TrooperVariant) {
  const { hips, spine, chest, neck } = rig;
  const sh = bulk * 1.13;
  // pelvis / trousers top
  const pelvis = loft(
    [
      { y: -0.12, rx: 0.15, rf: 0.115, rb: 0.115, p: 2.5 },
      { y: -0.03, rx: 0.185, rf: 0.13, rb: 0.13, p: 2.5 },
      { y: 0.07, rx: 0.19, rf: 0.13, rb: 0.125, p: 2.5 },
      { y: 0.14, rx: 0.18, rf: 0.125, rb: 0.12, p: 2.4 },
    ],
    { seg: 64, rings: 26 },
  );
  P.add(hips, M.fabric, pelvis);
  // belt + holster + pouches
  P.add(
    hips,
    M.leather,
    loft(
      [
        { y: 0.04, rx: 0.195, rf: 0.138, rb: 0.132, p: 2.6 },
        { y: 0.045, rx: 0.2, rf: 0.142, rb: 0.136, p: 2.6 },
        { y: 0.095, rx: 0.2, rf: 0.142, rb: 0.136, p: 2.6 },
        { y: 0.1, rx: 0.195, rf: 0.138, rb: 0.132, p: 2.6 },
      ],
      { seg: 64, rings: 12 },
    ),
  );
  P.add(hips, M.metal, transformGeo(rbox(0.05, 0.04, 0.012, 0.005), [0, 0.07, 0.146]));
  for (let i = 0; i < 3; i++) {
    const x = 0.05 + i * 0.045;
    const s = i === 0 ? -1 : 1;
    void s;
    for (const sd of [-1, 1]) {
      if (i === 2 && sd === 1) continue;
      P.add(
        hips,
        M.armor,
        transformGeo(
          rbox(0.04, 0.06, 0.034, 0.007),
          [sd * x, 0.08, 0.135 - i * 0.015],
          [0, sd * i * 0.35, 0],
        ),
      );
      P.add(
        hips,
        M.armor2,
        transformGeo(
          rbox(0.042, 0.016, 0.037, 0.005),
          [sd * x, 0.104, 0.136 - i * 0.015],
          [0, sd * i * 0.35, 0],
        ),
      );
    }
  }
  // back: rear pouch
  P.add(hips, M.armor, transformGeo(rbox(0.16, 0.07, 0.05, 0.01), [0, 0.07, -0.14]));
  // abdomen under the carrier
  const abd = loft(
    [
      { y: -0.08, rx: 0.172, rf: 0.125, rb: 0.12, p: 2.4 },
      { y: 0.05, rx: 0.172, rf: 0.128, rb: 0.12, p: 2.4 },
      { y: 0.19, rx: 0.2, rf: 0.14, rb: 0.13, p: 2.5 },
    ],
    { seg: 64, rings: 26 },
  );
  wrinkle(abd, [0.0, 0.08], 0.006);
  P.add(spine, M.fabric, abd);
  P.add(
    spine,
    M.armor,
    panel(abd, {
      cx: 0,
      cy: 0.07,
      hw: 0.17,
      hh: 0.065,
      r: 0.03,
      h: 0.02,
      dir: [0, 0, 1],
      thr: -0.2,
      bevel: 0.01,
    }),
  );
  // chest
  const shell = loft(
    [
      { y: -0.04, rx: 0.2 * sh, rf: 0.138, rb: 0.125, cz: 0.0, p: 2.7 },
      { y: 0.08, rx: 0.236 * sh, rf: 0.165, rb: 0.14, cz: 0.005, p: 2.9 },
      { y: 0.22, rx: 0.27 * sh, rf: 0.178, rb: 0.15, cz: 0.008, p: 3.0 },
      { y: 0.34, rx: 0.285 * sh, rf: 0.165, rb: 0.145, cz: 0.006, p: 2.8 },
      { y: 0.42, rx: 0.22, rf: 0.12, rb: 0.118, cz: 0.0, p: 2.5 },
      { y: 0.46, rx: 0.13, rf: 0.095, rb: 0.095, cz: 0.0, p: 2.2 },
    ],
    { seg: 96, rings: 84, capBottom: true },
  );
  wrinkle(shell, [0.3], 0.004);
  P.add(chest, M.fabric, shell);
  // plate carrier: front/back plates, shoulder straps, cummerbund
  P.add(
    chest,
    M.armor,
    panel(shell, {
      cx: 0,
      cy: 0.2,
      hw: 0.145 * sh,
      hh: 0.165,
      r: 0.05,
      h: 0.03,
      dir: [0, 0, 1],
      thr: 0.2,
      bevel: 0.012,
    }),
  );
  P.add(
    chest,
    M.armor2,
    panel(shell, {
      cx: 0,
      cy: 0.21,
      hw: 0.105 * sh,
      hh: 0.12,
      r: 0.035,
      h: 0.036,
      dir: [0, 0, 1],
      thr: 0.35,
      bevel: 0.008,
      slack: 0.012,
    }),
  );
  P.add(
    chest,
    M.team,
    panel(shell, {
      cx: 0,
      cy: 0.2,
      hw: 0.014,
      hh: 0.13,
      r: 0.006,
      h: 0.042,
      dir: [0, 0, 1],
      thr: 0.5,
      bevel: 0.004,
      slack: 0.004,
    }),
  );
  P.add(
    chest,
    M.armor,
    panel(shell, {
      cx: 0,
      cy: 0.22,
      hw: 0.14 * sh,
      hh: 0.16,
      r: 0.05,
      h: 0.03,
      dir: [0, 0, -1],
      thr: 0.2,
      bevel: 0.012,
    }),
  );
  P.add(
    chest,
    M.armor,
    panel(shell, {
      cx: 0,
      cy: 0.03,
      hw: 0.2 * sh,
      hh: 0.035,
      r: 0.012,
      h: 0.026,
      dir: [0, 0, 1],
      thr: -0.3,
      bevel: 0.008,
    }),
  );
  for (const s of [-1, 1]) {
    // shoulder straps over the trapezius
    P.add(
      chest,
      M.armor2,
      region(
        shell,
        (p, n) => Math.min(0.04 - Math.abs(p.x - s * 0.118), n.y * 0.5 + 0.15, 0.4 - p.y),
        0.016,
        0.008,
        0.0,
      ),
    );
    // cummerbund side pouches
    P.add(
      chest,
      M.armor,
      panel(shell, {
        cx: 0,
        cy: 0.03,
        hw: 0.06,
        hh: 0.04,
        r: 0.015,
        h: 0.03,
        dir: [s, 0, 0],
        thr: 0.5,
        plane: 'zy',
      }),
    );
  }
  // mag pouches on the plate carrier
  for (let i = 0; i < 3; i++) {
    for (const [dx, dy] of [[-0.1, 0.0]]) {
      void dx;
      void dy;
    }
    P.add(
      chest,
      M.armor,
      transformGeo(rbox(0.042, 0.07, 0.03, 0.008), [-0.09 + i * 0.045, 0.015, 0.162]),
    );
    P.add(
      chest,
      M.armor2,
      transformGeo(rbox(0.044, 0.02, 0.033, 0.005), [-0.09 + i * 0.045, 0.04, 0.163]),
    );
  }
  P.add(chest, M.rubber, transformGeo(rbox(0.12, 0.018, 0.012, 0.004), [0.07, 0.115, 0.172]));
  // radio on the left strap + antenna
  P.add(
    chest,
    M.armor,
    transformGeo(rbox(0.05, 0.07, 0.04, 0.008), [0.13 * sh, 0.3, 0.12], [0.1, -0.2, 0]),
  );
  P.add(
    chest,
    M.rubber,
    tube(
      [new V3(0.14, 0.34, 0.12), new V3(0.15, 0.42, 0.11), new V3(0.145, 0.52, 0.1)],
      (t) => 0.005 * (1 - 0.5 * t),
      { radial: 6, tubular: 12, round: 0.003 },
    ),
  );
  // emblem patch on the chest
  P.add(
    chest,
    M.emblem,
    region(
      shell,
      (p, n) => Math.min(0.026 - Math.hypot(p.x - 0.075, p.y - 0.28), n.z - 0.3),
      0.0,
      0.0001,
      0,
      (p) => [(p.x - 0.075) / 0.052 + 0.5, (p.y - 0.28) / 0.052 + 0.5],
    ),
  );
  // back pack (small assault pack) + hydration
  const pk = plate(
    polyShape(
      [
        [-0.1, -0.11],
        [0.1, -0.11],
        [0.11, 0.0],
        [0.09, 0.12],
        [-0.09, 0.12],
        [-0.11, 0.0],
      ],
      0.035,
    ),
    {
      depth: 0.08,
      bevel: 0.02,
      maxEdge: 0.03,
      map: compose(bendY(0.4), xform([0, 0.2, -0.22], [0, Math.PI, 0])),
    },
  );
  P.add(chest, M.fabric2, pk);
  for (const s of [-1, 1])
    P.add(chest, M.armor, transformGeo(rbox(0.035, 0.1, 0.03, 0.008), [s * 0.12, 0.17, -0.2]));
  P.add(chest, M.team, transformGeo(rbox(0.1, 0.012, 0.006, 0.003), [0, 0.28, -0.26]));
  // neck, collar
  P.add(
    neck,
    M.fabric2,
    loft(
      [
        { y: -0.05, rx: 0.1, rf: 0.095, rb: 0.095, p: 2.2 },
        { y: 0.02, rx: 0.072, rf: 0.07, rb: 0.075, p: 2.2 },
        { y: 0.045, rx: 0.068, rf: 0.066, rb: 0.07, p: 2.1 },
      ],
      { seg: 40, rings: 10 },
    ),
  );
  P.add(neck, M.skin, transformGeo(neckGeo(), [0, 0.0, 0]));
  if (variant === 'marksman') {
    // scarf
    P.add(
      neck,
      M.fabric2,
      loft(
        [
          { y: -0.04, rx: 0.12, rf: 0.11, rb: 0.105, p: 2.3 },
          { y: 0.02, rx: 0.094, rf: 0.092, rb: 0.092, p: 2.3 },
          { y: 0.06, rx: 0.088, rf: 0.086, rb: 0.088, p: 2.2 },
        ],
        { seg: 44, rings: 12 },
      ),
    );
  }
  // medic pack / heavy plates
  if (variant === 'medic') {
    P.add(chest, M.armor2, transformGeo(rbox(0.2, 0.24, 0.06, 0.02), [0, 0.2, -0.275]));
    const cross = plate(
      polyShape(
        [
          [-0.012, -0.05],
          [0.012, -0.05],
          [0.012, -0.012],
          [0.05, -0.012],
          [0.05, 0.012],
          [0.012, 0.012],
          [0.012, 0.05],
          [-0.012, 0.05],
          [-0.012, 0.012],
          [-0.05, 0.012],
          [-0.05, -0.012],
          [-0.012, -0.012],
        ],
        0.003,
      ),
      { depth: 0.004, bevel: 0.002, maxEdge: 0.02, map: xform([0, 0.2, -0.308], [0, Math.PI, 0]) },
    );
    P.add(chest, M.glow, cross);
  }
  if (heavy(variant)) {
    P.add(
      chest,
      M.armor,
      panel(shell, {
        cx: 0,
        cy: 0.36,
        hw: 0.17,
        hh: 0.05,
        r: 0.03,
        h: 0.028,
        dir: [0, 0.4, 1],
        thr: 0.1,
        bevel: 0.01,
      }),
    );
  }
  void L;
}
const heavy = (v: TrooperVariant) => v === 'heavy';

// ---------------------------------------------------------------- head + gear

function buildHeadAndGear(
  P: Parts,
  rig: Rig,
  M: M,
  L: Look,
  variant: TrooperVariant,
  rand: () => number,
) {
  const head = rig.head;
  head.scale.setScalar(1.38);
  const hg = sculptHead(L.face);
  P.add(head, M.skin, hg);
  // ears
  const earL = transformGeo(earGeo(), [0.078, HEAD_CY - 0.002, -0.004], [0, 0.2, -0.05]);
  P.add(head, M.skin, earL);
  P.add(head, M.skin, mergeAll([earL], true));
  // eyes
  for (const s of [-1, 1]) {
    const eg = eyeGeo();
    P.add(head, M.eye, transformGeo(eg, [s * 0.0345, HEAD_CY + 0.012, 0.0695]));
  }
  // hair
  const hs = L.headgear === 'helmet' ? 'none' : L.hairStyle;
  if (hs !== 'none') {
    const h = hairShell(hg, hs);
    if (h) P.add(head, M.hair, h);
  }
  if (L.headgear === 'helmet' && L.hairStyle !== 'none') {
    // fringe peeking out under the helmet
    const h = hairShell(hg, 'crop', 0.006);
    if (h) P.add(head, M.hair, h);
  }
  if (L.beard === 'full') P.add(head, M.hair, beardShell(hg, 0.009));
  if (L.hairStyle === 'long') P.add(head, M.hair, ponytail());
  // eyebrow brow hair is painted in the skin texture; add teeth hint
  // headgear
  if (L.headgear === 'helmet') {
    const shell = loft(
      [
        { y: 0.095, rx: 0.092, rf: 0.108, rb: 0.112, cz: -0.004, p: 2.2 },
        { y: 0.13, rx: 0.1, rf: 0.118, rb: 0.122, cz: -0.006, p: 2.3 },
        { y: 0.19, rx: 0.1, rf: 0.118, rb: 0.124, cz: -0.008, p: 2.3 },
        { y: 0.235, rx: 0.088, rf: 0.098, rb: 0.108, cz: -0.008, p: 2.2 },
        { y: 0.255, rx: 0.05, rf: 0.056, rb: 0.065, cz: -0.008, p: 2.0 },
        { y: 0.262, rx: 0.004, rf: 0.004, rb: 0.004, cz: -0.008, p: 2.0 },
      ],
      { seg: 80, rings: 56 },
    );
    // cut away the front brow so the face stays visible: carve plates instead of full shell
    const rim = (p: THREE.Vector3) =>
      p.y - (0.1 + 0.095 * Math.pow(Math.max(0, p.z / Math.hypot(p.x, p.z)), 1.4));
    const helm = region(shell, rim, 0.004, 0.012, 0.0);
    P.add(head, M.base, helm);
    P.add(
      head,
      M.armor2,
      panel(helm, {
        cx: 0,
        cy: 0.2,
        hw: 0.085,
        hh: 0.05,
        r: 0.02,
        h: 0.012,
        dir: [0, 0.2, 1],
        thr: 0.2,
      }),
    );
    P.add(
      head,
      M.team,
      panel(helm, {
        cx: 0,
        cy: 0.2,
        hw: 0.012,
        hh: 0.065,
        r: 0.005,
        h: 0.016,
        dir: [0, 0.4, 1],
        thr: 0.3,
        slack: 0.002,
        bevel: 0.004,
      }),
    );
    // side rails + ear cups
    for (const s of [-1, 1]) {
      P.add(head, M.armor2, transformGeo(rbox(0.012, 0.012, 0.1, 0.004), [s * 0.1, 0.17, -0.01]));
      P.add(
        head,
        M.armor,
        transformGeo(cyl(0.04, 0.028, 'x', 0.007, 28), [s * 0.1, HEAD_CY - 0.005, -0.005]),
      );
      P.add(
        head,
        M.glow,
        transformGeo(cyl(0.006, 0.004, 'x', 0.001, 10), [s * 0.116, HEAD_CY - 0.005, -0.005]),
      );
    }
    // front goggle mount + goggles resting up on the helmet
    P.add(head, M.armor2, transformGeo(rbox(0.06, 0.04, 0.03, 0.008), [0, 0.232, 0.095]));
    P.add(head, M.rubber, transformGeo(rbox(0.15, 0.045, 0.03, 0.012), [0, 0.215, 0.1]));
    P.add(head, M.lens, transformGeo(rbox(0.055, 0.032, 0.012, 0.006), [-0.038, 0.215, 0.117]));
    P.add(head, M.lens, transformGeo(rbox(0.055, 0.032, 0.012, 0.006), [0.038, 0.215, 0.117]));
    // mic boom
    P.add(
      head,
      M.rubber,
      tube(
        [
          new V3(-0.1, HEAD_CY - 0.01, 0.0),
          new V3(-0.1, HEAD_CY - 0.06, 0.05),
          new V3(-0.05, HEAD_CY - 0.075, 0.098),
        ],
        () => 0.0035,
        { radial: 6, tubular: 12, round: 0.002 },
      ),
    );
    P.add(
      head,
      M.armor,
      transformGeo(sphereGeo(0.008, 1, 1, 1, 10), [-0.05, HEAD_CY - 0.075, 0.098]),
    );
  } else if (L.headgear === 'beanie') {
    const cap = loft(
      [
        { y: 0.115, rx: 0.088, rf: 0.098, rb: 0.108, cz: -0.004, p: 2.3 },
        { y: 0.15, rx: 0.095, rf: 0.106, rb: 0.115, cz: -0.006, p: 2.3 },
        { y: 0.2, rx: 0.095, rf: 0.106, rb: 0.115, cz: -0.008, p: 2.2 },
        { y: 0.245, rx: 0.075, rf: 0.082, rb: 0.092, cz: -0.008, p: 2.1 },
        { y: 0.263, rx: 0.03, rf: 0.032, rb: 0.04, cz: -0.008, p: 2.0 },
        { y: 0.268, rx: 0.004, rf: 0.004, rb: 0.004, cz: -0.008, p: 2 },
      ],
      { seg: 72, rings: 40 },
    );
    const bcap = region(
      cap,
      (p) => p.y - (0.105 + 0.065 * Math.pow(Math.max(0, p.z / Math.hypot(p.x, p.z)), 1.2)),
      0.004,
      0.012,
      0.0,
    );
    P.add(head, M.fabric2, bcap);
    P.add(
      head,
      M.fabric,
      loft(
        [
          { y: 0.106, rx: 0.098, rf: 0.11, rb: 0.119, cz: -0.004, p: 2.3 },
          { y: 0.112, rx: 0.1, rf: 0.112, rb: 0.121, cz: -0.004, p: 2.3 },
          { y: 0.146, rx: 0.1, rf: 0.112, rb: 0.121, cz: -0.006, p: 2.3 },
          { y: 0.152, rx: 0.098, rf: 0.11, rb: 0.119, cz: -0.006, p: 2.3 },
        ],
        { seg: 72, rings: 10 },
      ),
    );
    P.add(
      head,
      M.team,
      panel(bcap, {
        cx: 0,
        cy: 0.165,
        hw: 0.025,
        hh: 0.012,
        r: 0.004,
        h: 0.004,
        dir: [0, 0, 1],
        thr: 0.5,
        bevel: 0.003,
      }),
    );
  } else if (L.headgear === 'band') {
    const band = loft(
      [
        { y: 0.17, rx: 0.086, rf: 0.101, rb: 0.104, cz: -0.003, p: 2.3 },
        { y: 0.174, rx: 0.088, rf: 0.103, rb: 0.106, cz: -0.003, p: 2.3 },
        { y: 0.192, rx: 0.088, rf: 0.102, rb: 0.106, cz: -0.003, p: 2.3 },
        { y: 0.196, rx: 0.086, rf: 0.1, rb: 0.104, cz: -0.003, p: 2.3 },
      ],
      { seg: 72, rings: 8 },
    );
    P.add(head, M.team, band);
    for (const s of [-1, 1])
      P.add(
        head,
        M.armor,
        transformGeo(cyl(0.032, 0.022, 'x', 0.006, 24), [s * 0.085, HEAD_CY - 0.002, -0.006]),
      );
  }
  void variant;
  void rand;
  void smooth;
  void rrSdf;
  void lathe;
  void loftZ;
  void bendX;
  void slabZY;
}

// ---------------------------------------------------------------- limbs

function buildLimbs(P: Parts, rig: Rig, M: M, L: Look, bulk: number, variant: TrooperVariant) {
  const hand = buildHandGeos({ scale: 1.38, armored: false, knuckle: true });
  const upper = loft(
    [
      { y: 0.04, rx: 0.058, rf: 0.06, rb: 0.058, p: 2.3 },
      { y: -0.08, rx: 0.064 * bulk, rf: 0.066 * bulk, rb: 0.062 * bulk, p: 2.3 },
      { y: -0.2, rx: 0.056 * bulk, rf: 0.058 * bulk, rb: 0.056 * bulk, p: 2.3 },
      { y: -0.31, rx: 0.05, rf: 0.052, rb: 0.052, p: 2.2 },
    ],
    { seg: 40, rings: 34 },
  );
  wrinkle(upper, [-0.3, 0.0], 0.005);
  const fore = loft(
    [
      { y: 0.02, rx: 0.0666, rf: 0.0691, rb: 0.0666, p: 2.2 },
      { y: -0.07, rx: 0.0717, rf: 0.0717, rb: 0.0666, p: 2.3 },
      { y: -0.18, rx: 0.0666, rf: 0.064, rb: 0.0614, p: 2.3 },
      { y: -0.29, rx: 0.0512, rf: 0.0512, rb: 0.0512, p: 2.2 },
    ],
    { seg: 40, rings: 30 },
  );
  wrinkle(fore, [-0.02, -0.12], 0.004);
  const thigh = loft(
    [
      { y: 0.05, rx: 0.098, rf: 0.098, rb: 0.092, p: 2.3 },
      { y: -0.1, rx: 0.098, rf: 0.1, rb: 0.094, p: 2.3 },
      { y: -0.27, rx: 0.078, rf: 0.082, rb: 0.078, p: 2.3 },
      { y: -0.45, rx: 0.066, rf: 0.07, rb: 0.066, p: 2.2 },
    ],
    { seg: 52, rings: 44 },
  );
  wrinkle(thigh, [-0.02, -0.3, -0.44], 0.006);
  const shin = loft(
    [
      { y: 0.03, rx: 0.066, rf: 0.07, rb: 0.066, p: 2.3 },
      { y: -0.1, rx: 0.066, rf: 0.062, rb: 0.078, p: 2.3 },
      { y: -0.27, rx: 0.06, rf: 0.054, rb: 0.07, p: 2.3 },
      { y: -0.43, rx: 0.062, rf: 0.06, rb: 0.064, p: 2.4 },
    ],
    { seg: 48, rings: 40 },
  );
  wrinkle(shin, [-0.05, -0.38], 0.006);
  const boot = loftZ(
    [
      { z: -0.1, w: 0.046, top: 0.06, bot: 0.07, yc: -0.025, p: 2.7 },
      { z: -0.075, w: 0.062, top: 0.072, bot: 0.078, yc: -0.02, p: 2.9 },
      { z: 0.0, w: 0.072, top: 0.08, bot: 0.088, yc: 0.0, p: 3 },
      { z: 0.1, w: 0.076, top: 0.052, bot: 0.095, yc: -0.04, p: 3 },
      { z: 0.19, w: 0.074, top: 0.04, bot: 0.09, yc: -0.05, p: 3 },
      { z: 0.26, w: 0.058, top: 0.03, bot: 0.088, yc: -0.055, p: 2.8 },
      { z: 0.295, w: 0.034, top: 0.02, bot: 0.085, yc: -0.058, p: 2.4 },
      { z: 0.305, w: 0.004, top: 0.004, bot: 0.07, yc: -0.06, p: 2 },
    ],
    44,
  );
  boot.scale(1.18, 1.1, 1.04);
  const sole = loftZ(
    [
      { z: -0.115, w: 0.05, top: 0.018, bot: 0.02, yc: -0.115, p: 3 },
      { z: -0.08, w: 0.068, top: 0.022, bot: 0.022, yc: -0.095, p: 3 },
      { z: 0.1, w: 0.082, top: 0.022, bot: 0.022, yc: -0.095, p: 3 },
      { z: 0.27, w: 0.066, top: 0.022, bot: 0.022, yc: -0.095, p: 3 },
      { z: 0.315, w: 0.034, top: 0.016, bot: 0.02, yc: -0.095, p: 2.6 },
    ],
    36,
  );
  const shoulderPad = loft(
    [
      { y: -0.04, rx: 0.1 * bulk, rf: 0.092 * bulk, rb: 0.088 * bulk, cx: -0.02, p: 2.8 },
      { y: 0.0, rx: 0.108 * bulk, rf: 0.098 * bulk, rb: 0.094 * bulk, cx: -0.024, p: 2.8 },
      { y: 0.04, rx: 0.098 * bulk, rf: 0.088 * bulk, rb: 0.084 * bulk, cx: -0.028, p: 2.6 },
      { y: 0.07, rx: 0.062 * bulk, rf: 0.056 * bulk, rb: 0.054 * bulk, cx: -0.03, p: 2.3 },
      { y: 0.082, rx: 0.003, rf: 0.003, rb: 0.003, cx: -0.03, p: 2 },
    ],
    { seg: 56, rings: 30 },
  );
  const knee = plate(
    polyShape(
      [
        [-0.05, -0.05],
        [0.05, -0.05],
        [0.058, 0.0],
        [0.04, 0.05],
        [-0.04, 0.05],
        [-0.058, 0.0],
      ],
      0.02,
    ),
    {
      depth: 0.022,
      bevel: 0.011,
      bevelSegs: 4,
      maxEdge: 0.014,
      map: compose(
        (v) =>
          (v.z += 0.02 * Math.max(0, 1 - (v.x / 0.06) ** 2) * Math.max(0, 1 - (v.y / 0.06) ** 2)),
        bendY(0.1),
        xform([0, 0.0, 0.066]),
      ),
    },
  );
  const elbow = plate(
    polyShape(
      [
        [-0.04, -0.04],
        [0.04, -0.04],
        [0.045, 0.0],
        [0.03, 0.04],
        [-0.03, 0.04],
        [-0.045, 0.0],
      ],
      0.016,
    ),
    {
      depth: 0.018,
      bevel: 0.009,
      bevelSegs: 4,
      maxEdge: 0.012,
      map: compose(bendY(0.07), xform([0, 0, -0.04], [0, Math.PI, 0])),
    },
  );
  for (let i = 0; i < 2; i++) {
    const flip = (geo: THREE.BufferGeometry) => (i === 0 ? geo : mergeAll([geo], true));
    const add = (j: THREE.Object3D, mt: THREE.Material, geo: THREE.BufferGeometry) =>
      P.add(j, mt, flip(geo));
    const U = rig.upperArm[i];
    const F = rig.foreArm[i];
    const H = rig.hand[i];
    const PD = rig.pauldron[i];
    const T = rig.thigh[i];
    const S = rig.shin[i];
    const Ft = rig.foot[i];
    // arm
    add(U, M.fabric, upper);
    add(
      U,
      M.team,
      panel(upper, {
        cx: 0,
        cy: -0.045,
        hw: 0.04,
        hh: 0.014,
        r: 0.004,
        h: 0.004,
        dir: [-1, 0, 0],
        thr: -1,
        plane: 'zy',
        bevel: 0.003,
        slack: 0.001,
      }),
    );
    add(U, M.armor2, transformGeo(elbow.clone(), [0, -0.31, 0]));
    add(F, M.fabric, fore);
    add(F, M.leather, transformGeo(cyl(0.046, 0.045, 'y', 0.006, 28), [0, -0.285, 0]));
    add(
      F,
      M.armor,
      panel(fore, {
        cx: 0,
        cy: -0.13,
        hw: 0.04,
        hh: 0.075,
        r: 0.02,
        h: 0.014,
        dir: [-1, 0, 0.3],
        thr: 0.4,
        plane: 'zy',
      }),
    );
    for (const g of hand.glove) add(H, M.leather, g);
    for (const g of hand.plate) add(H, M.armor, g);
    // shoulder pad (follows the arm)
    add(PD, M.armor, shoulderPad);
    add(
      PD,
      M.team,
      panel(shoulderPad, {
        cx: 0,
        cy: 0.03,
        hw: 0.04,
        hh: 0.012,
        r: 0.004,
        h: 0.004,
        dir: [-1, 0.2, 0],
        thr: 0.1,
        plane: 'zy',
        bevel: 0.003,
        slack: 0.001,
      }),
    );
    // leg
    add(T, M.fabric, thigh);
    add(
      T,
      M.fabric2,
      transformGeo(rbox(0.07, 0.11, 0.03, 0.01), [-0.082, -0.2, 0.02], [0, -0.35, 0]),
    );
    add(
      T,
      M.fabric2,
      transformGeo(rbox(0.072, 0.025, 0.034, 0.008), [-0.087, -0.15, 0.02], [0, -0.35, 0]),
    );
    add(S, M.fabric2, shin);
    add(S, M.armor, transformGeo(knee.clone(), [0, 0.0, 0]));
    add(
      S,
      M.armor2,
      panel(shin, {
        cx: 0,
        cy: -0.14,
        hw: 0.04,
        hh: 0.075,
        r: 0.02,
        h: 0.012,
        dir: [0, 0, 1],
        thr: 0.6,
        bevel: 0.006,
      }),
    );
    add(Ft, M.leather, boot);
    add(Ft, M.rubber, sole);
    add(
      Ft,
      M.armor2,
      panel(boot, {
        cx: 0,
        cy: 0.1,
        hw: 0.065,
        hh: 0.075,
        r: 0.02,
        h: 0.01,
        dir: [0, 1, 0.5],
        thr: 0.5,
        plane: 'xz',
        bevel: 0.006,
      }),
    );
    // boot cuff + laces
    add(S, M.leather, transformGeo(cyl(0.062, 0.1, 'y', 0.008, 32, 0.066), [0, -0.42, 0]));
    add(Ft, M.team, transformGeo(rbox(0.012, 0.012, 0.06, 0.003), [0.03, 0.01, 0.12]));
  }
  // thigh holster on the right leg
  P.add(
    rig.thigh[0],
    M.armor,
    transformGeo(rbox(0.04, 0.16, 0.07, 0.012), [-0.11, -0.22, 0.0], [0, 0, 0.0]),
  );
  P.add(rig.thigh[0], M.metal, transformGeo(rbox(0.02, 0.05, 0.05, 0.006), [-0.13, -0.15, 0.0]));
  void L;
  void variant;
  void lathe;
  void sphereGeo;
}
