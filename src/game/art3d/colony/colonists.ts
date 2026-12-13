/**
 * Colonists: small blocky figures in colony work jumpsuits, one look per variant. Original designs:
 * saturated one-piece suits with a contrasting stripe, a belt and a chest patch, plus a distinctive head
 * (hard hat, beanie, helmet, goggles, hair). Frames face right, with a 3/4 turn towards the camera.
 */
import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  type Material,
} from 'three';
import {
  COLONIST_FRAMES,
  COLONIST_H,
  COLONIST_VARIANTS,
  COLONIST_W,
  type ColonistPose,
} from '../../colony/art';
import type { Foundry } from '../foundry';
import { blobTexture } from '../materials';
import { outlined } from './icons';
import type { Mats } from './mats';
import { Parts } from './parts';
import { U, lightScene, renderView } from './stage';

interface Look {
  suit: number;
  stripe: number;
  skin: number;
  hair: number;
  head: 'hair' | 'hardhat' | 'beanie' | 'band' | 'ponytail' | 'helmet' | 'goggles' | 'long';
  gear: number;
}

export const LOOKS: readonly Look[] = [
  {
    suit: 0xc4682e,
    stripe: 0xf0ecc8,
    skin: 0xcb9c7c,
    hair: 0x3a2a20,
    head: 'hair',
    gear: 0xf0ecc8,
  },
  {
    suit: 0x2f8f8a,
    stripe: 0xf0ecc8,
    skin: 0x86593d,
    hair: 0x20160f,
    head: 'hardhat',
    gear: 0xe8e4d0,
  },
  {
    suit: 0x8a8660,
    stripe: 0xf0ecc8,
    skin: 0xab7c5a,
    hair: 0x2a1c1c,
    head: 'beanie',
    gear: 0x3a3a30,
  },
  {
    suit: 0x56684a,
    stripe: 0xf0ecc8,
    skin: 0x62402c,
    hair: 0x20160f,
    head: 'band',
    gear: 0xe8e4d0,
  },
  {
    suit: 0xd9d6c8,
    stripe: 0xe8c04a,
    skin: 0xcb9c7c,
    hair: 0xb8663a,
    head: 'ponytail',
    gear: 0x6a7480,
  },
  {
    suit: 0x4f6f94,
    stripe: 0xf0ecc8,
    skin: 0xab7c5a,
    hair: 0x2a2018,
    head: 'helmet',
    gear: 0x2b3340,
  },
  {
    suit: 0xa24a3a,
    stripe: 0xf0ecc8,
    skin: 0x47291d,
    hair: 0x14100c,
    head: 'goggles',
    gear: 0xf0ecc8,
  },
  {
    suit: 0x8a6aa6,
    stripe: 0xf0ecc8,
    skin: 0xab7c5a,
    hair: 0x2a2018,
    head: 'long',
    gear: 0x4a3a58,
  },
];

interface Rig {
  root: Group;
  body: Group;
  head: Group;
  armL: Group;
  armR: Group;
  legL: Group;
  legR: Group;
}

function pivot(parent: Group, x: number, y: number, z = 0): Group {
  const g = new Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/** Builds one colonist as a small articulated group (feet at y = 0, facing +z). */
function buildColonist(M: Mats, look: Look): Rig {
  const root = new Group();
  const body = pivot(root, 0, 0.64);
  const suit = M.solid(look.suit, { rough: 0.8, env: 0.4 });
  const stripe = M.solid(look.stripe, { rough: 0.8, env: 0.4 });
  const dark = M.solid(0x2a2f38, { rough: 0.7, env: 0.3 });
  const skin = M.solid(look.skin, { rough: 0.85, env: 0.3 });
  const hair = M.solid(look.hair, { rough: 0.9, env: 0.3 });
  const gear = M.solid(look.gear, { rough: 0.6, env: 0.4 });

  const add = (parent: Group, fn: (p: Parts) => void, shadows = true): void => {
    const p = new Parts();
    fn(p);
    parent.add(p.build(shadows));
  };

  // Torso (hips at the pivot): suit, belt, chest patch, shoulder stripe.
  add(body, (p) => {
    p.box(suit, 0, 0, 0, 0.44, 0.56, 0.28, { r: 0.03 });
    p.box(dark, 0, 0.02, 0, 0.46, 0.09, 0.3, { r: 0.015 });
    p.box(gear, 0.0, 0.03, 0.155, 0.08, 0.07, 0.02);
    p.box(stripe, 0, 0.3, 0.145, 0.2, 0.15, 0.03);
    p.box(stripe, 0, 0.5, 0.0, 0.46, 0.03, 0.3);
    p.box(M.solid(0x2a2f38), 0.0, 0.58, -0.02, 0.18, 0.05, 0.2); // collar
  });
  // Head.
  const head = pivot(body, 0, 0.6);
  add(head, (p) => {
    p.box(skin, 0, 0, 0, 0.34, 0.34, 0.32, { r: 0.04 });
    p.box(M.solid(0x14100c), 0.075, 0.19, 0.162, 0.05, 0.07, 0.015);
    p.box(M.solid(0x14100c), -0.075, 0.19, 0.162, 0.05, 0.07, 0.015);
    if (look.head === 'hair') {
      p.box(hair, 0, 0.27, -0.01, 0.37, 0.12, 0.36, { r: 0.03 });
      p.box(hair, 0, 0.12, -0.16, 0.37, 0.2, 0.06);
    } else if (look.head === 'hardhat') {
      p.box(gear, 0, 0.27, 0, 0.4, 0.14, 0.38, { r: 0.05 });
      p.box(gear, 0, 0.27, 0.14, 0.4, 0.03, 0.18);
      p.box(M.glow(0xfff2c0, 3), 0, 0.31, 0.2, 0.09, 0.06, 0.03);
    } else if (look.head === 'beanie') {
      p.box(gear, 0, 0.25, 0, 0.38, 0.16, 0.37, { r: 0.05 });
      p.box(stripe, 0, 0.25, 0, 0.39, 0.04, 0.38, { r: 0.02 });
      p.box(stripe, 0, 0.4, 0, 0.1, 0.08, 0.1);
    } else if (look.head === 'band') {
      p.box(gear, 0, 0.21, 0, 0.36, 0.06, 0.34, { r: 0.015 });
    } else if (look.head === 'ponytail') {
      p.box(hair, 0, 0.27, -0.01, 0.37, 0.11, 0.36, { r: 0.03 });
      p.box(hair, 0, 0.1, -0.17, 0.37, 0.24, 0.05);
      p.box(hair, 0, -0.1, -0.22, 0.11, 0.4, 0.1);
      p.box(gear, 0, 0.14, -0.2, 0.13, 0.05, 0.13);
    } else if (look.head === 'helmet') {
      p.box(gear, 0, 0.0, 0, 0.42, 0.4, 0.4, { r: 0.07 });
      p.box(
        M.solid(0x0d1218, { rough: 0.15, metal: 0.4, env: 1.2 }),
        0,
        0.05,
        0.17,
        0.32,
        0.17,
        0.05,
        { r: 0.02 },
      );
      p.box(M.glow(0x7fe9ff, 1.6), 0, 0.05, 0.2, 0.24, 0.03, 0.01);
      p.box(M.solid(0xffd66a), 0, 0.2, 0.0, 0.44, 0.04, 0.12);
    } else if (look.head === 'goggles') {
      p.box(hair, 0, 0.27, -0.02, 0.37, 0.12, 0.34, { r: 0.03 });
      p.box(M.solid(0x2a2f38), 0, 0.22, 0.0, 0.36, 0.06, 0.34);
      p.box(M.glow(look.gear, 1.8), 0.08, 0.22, 0.17, 0.09, 0.07, 0.02);
      p.box(M.glow(look.gear, 1.8), -0.08, 0.22, 0.17, 0.09, 0.07, 0.02);
    } else if (look.head === 'long') {
      p.box(hair, 0, 0.27, -0.01, 0.37, 0.12, 0.36, { r: 0.03 });
      p.box(hair, 0, 0.05, -0.15, 0.38, 0.4, 0.08);
      p.box(hair, 0.19, 0.08, -0.02, 0.05, 0.3, 0.3);
      p.box(hair, -0.19, 0.08, -0.02, 0.05, 0.3, 0.3);
    }
    p.box(skin, 0, -0.2, 0.0, 0.14, 0.1, 0.14); // neck
  });
  head.position.y = 0.6 + 0.2;

  // Arms: stripe sleeve + skin hand, pivot at the shoulder.
  const mkArm = (sx: number): Group => {
    const a = pivot(body, sx * 0.29, 0.5);
    add(a, (p) => {
      p.box(suit, 0, -0.44, 0, 0.13, 0.46, 0.15, { r: 0.025 });
      p.box(stripe, 0, -0.14, 0, 0.14, 0.05, 0.16);
      p.box(skin, 0, -0.55, 0, 0.12, 0.12, 0.13, { r: 0.02 });
    });
    return a;
  };
  const armL = mkArm(-1);
  const armR = mkArm(1);
  // Legs: pivot at the hip, boots at the end.
  const mkLeg = (sx: number): Group => {
    const l = pivot(root, sx * 0.12, 0.66);
    add(l, (p) => {
      p.box(suit, 0, -0.5, 0, 0.17, 0.5, 0.19, { r: 0.025 });
      p.box(stripe, 0, -0.36, 0.0, 0.18, 0.04, 0.2);
      p.box(dark, 0, -0.66, 0.03, 0.2, 0.16, 0.29, { r: 0.03 });
    });
    return l;
  };
  const legL = mkLeg(-1);
  const legR = mkLeg(1);
  return { root, body, head, armL, armR, legL, legR };
}

const sw = (
  rig: Rig,
  o: {
    l?: number;
    r?: number;
    al?: number;
    ar?: number;
    lean?: number;
    bob?: number;
    head?: number;
    lift?: number;
  },
): void => {
  rig.legL.rotation.x = o.l ?? 0;
  rig.legR.rotation.x = o.r ?? 0;
  rig.armL.rotation.x = o.al ?? 0;
  rig.armR.rotation.x = o.ar ?? 0;
  rig.body.rotation.x = o.lean ?? 0;
  rig.body.position.y = 0.64 + (o.bob ?? 0);
  rig.head.rotation.x = o.head ?? 0;
  rig.legL.position.y = 0.66 + (o.bob ?? 0);
  rig.legR.position.y = 0.66 + (o.bob ?? 0);
  rig.armL.position.y = 0.5;
  void o.lift;
};

export function poseColonist(rig: Rig, pose: ColonistPose, i: number): void {
  if (pose === 'idle') {
    const up = i % 2;
    sw(rig, { al: -0.05 - up * 0.07, ar: 0.05 + up * 0.04, bob: up * 0.012, head: -0.03 * up });
    rig.body.scale.y = 1 + up * 0.025;
  } else if (pose === 'walk') {
    rig.body.scale.y = 1;
    const A = 0.62;
    const s = [1, 0, -1, 0][i] as number;
    const pass = i % 2 === 1;
    sw(rig, {
      l: s * A + (pass ? (i === 1 ? -0.0 : 0) : 0),
      r: -s * A,
      al: -s * 0.55,
      ar: s * 0.55,
      bob: pass ? 0.04 : -0.01,
      lean: 0.05,
    });
    if (pass) {
      // The passing leg is lifted and bent forward.
      const lifted = i === 1 ? rig.legR : rig.legL;
      lifted.rotation.x = 0.5;
    }
  } else {
    rig.body.scale.y = 1;
    const k = i % 2;
    sw(rig, { al: -1.05 - k * 0.35, ar: -1.45 + k * 0.4, lean: 0.14, head: 0.12, bob: -0.005 });
  }
}

/** Yaw that turns a model facing +z to face screen right, with a 3/4 turn towards the camera. */
export const COLONIST_YAW = 1.12;

/** Bakes one variant's sprite sheet: frames side by side (idle, walk, work), each COLONIST_W x COLONIST_H x scale. */
export function bakeColonistSheet(
  f: Foundry,
  M: Mats,
  variant: number,
  scale: number,
): HTMLCanvasElement {
  const look = LOOKS[variant % COLONIST_VARIANTS] as Look;
  const rig = buildColonist(M, look);
  rig.root.rotation.y = COLONIST_YAW;
  rig.root.scale.setScalar(0.86);
  const scene = new Scene();
  scene.add(rig.root);
  const rl = lightScene(scene, {
    cx: 0,
    cy: 0.9,
    cz: 0,
    rx: 0.9,
    ry: 1,
    key: 3.4,
    fill: 2.4,
    ambient: 1.5,
    shadowMap: 512,
  });
  const catcher = new Mesh(
    new PlaneGeometry(6, 6),
    new ShadowMaterial({ opacity: 0.45, color: new Color(0x120f0c) }),
  );
  catcher.rotation.x = -Math.PI / 2;
  catcher.position.y = 0.002;
  catcher.receiveShadow = true;
  scene.add(catcher);
  const blob = blobTexture();
  const contact = new Mesh(
    new PlaneGeometry(0.8, 0.5),
    new MeshBasicMaterial({ map: blob, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.004;
  scene.add(contact);

  const fw = Math.round(COLONIST_W * scale);
  const fh = Math.round(COLONIST_H * scale);
  const total = COLONIST_FRAMES.idle + COLONIST_FRAMES.walk + COLONIST_FRAMES.work;
  const sheet = document.createElement('canvas');
  sheet.width = fw * total;
  sheet.height = fh;
  const g = sheet.getContext('2d') as CanvasRenderingContext2D;
  let col = 0;
  const half = COLONIST_W / 2 / U;
  for (const pose of ['idle', 'walk', 'work'] as const) {
    for (let i = 0; i < COLONIST_FRAMES[pose]; i++) {
      poseColonist(rig, pose, i);
      const img = renderView(
        f,
        scene,
        { x0: -half, x1: half, y0: 0, y1: COLONIST_H / U, shear: { x: 0.1, y: 0.2 } },
        scale,
        {
          ss: 2,
          shadows: true,
          envIntensity: 0.9,
          bloom: { strength: 0.4, radius: 0.4, threshold: 0.7 },
        },
      );
      g.drawImage(outlined(img, Math.max(1, 1.2 * scale)), col * fw, 0, fw, fh);
      col++;
    }
  }
  rl.dispose();
  catcher.geometry.dispose();
  (catcher.material as Material).dispose();
  contact.geometry.dispose();
  (contact.material as Material).dispose();
  blob.dispose();
  rig.root.traverse((o) => (o as Mesh).geometry?.dispose());
  return sheet;
}

/** Frame names in sheet order. */
export function colonistFrameNames(): string[] {
  const names: string[] = [];
  for (const pose of ['idle', 'walk', 'work'] as const)
    for (let i = 0; i < COLONIST_FRAMES[pose]; i++) names.push(`${pose}${i}`);
  return names;
}
