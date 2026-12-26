/**
 * K3: the Pale cutter (bible: M4k part 3, "Get us off this dock"): the one Pale ship that ever turns on the Ember.
 * No lights, no glow, no colour: a long arched mass of bone and ash, slab over slab, with broken blades of bone standing
 * along its back and heavy folded limbs hanging under it. Its rooms are hollows between the ribs, and what works in them is
 * grown: a fan of membranes (screen), two needles (guns), a pearl on threads (core), a stack of gills (drive), three
 * pods (bays). It is found by the stars it covers. DOM-free and deterministic.
 */
import type { PixelBuffer } from '../buffer';
import { BONE, SINEW, SPACE, type Ramp } from '../palette';
import { hash } from '../tiles';
import type { EnemyDesign } from './enemy';
import { LIP, lay, type RoomLook, type RoomSpot } from './rooms';
import { holes, recess, type Wound } from './wounds';
import { Sculpt, curve, tn, vnoise, type Finish, type Knot } from './sculpt';

const W = 476;
const H = 264;

/** Bone is dull until an edge catches the light (the Pale finish of ../shade.ts). */
const B: Finish = { ramp: BONE, bands: [0.16, 0.74, 0.95], hi: 4 };
const DARK: Finish = { ramp: BONE, bands: [0.4, 0.97], hi: 3 };
const FLESH: Finish = { ramp: SINEW, bands: [0.2, 0.7], hi: 3 };

export const PALE_ROOMS: readonly RoomSpot[] = [
  { kind: 'screen', x: 62, y: 96, w: 64, h: 42 },
  { kind: 'guns', x: 136, y: 78, w: 88, h: 40 },
  { kind: 'core', x: 236, y: 58, w: 62, h: 62 },
  { kind: 'drive', x: 310, y: 76, w: 62, h: 50 },
  { kind: 'bays', x: 378, y: 108, w: 66, h: 32 },
];

/** The line of the body, bow to tail. */
const SPINE: readonly Knot[] = [
  [8, 214, 1.4, 0],
  [18, 186, 5, 0],
  [40, 148, 16, 0],
  [92, 118, 33, 0],
  [180, 96, 35, 0],
  [267, 88, 43, 0],
  [342, 100, 36, 0],
  [410, 124, 26, 0],
  [448, 152, 11, 0],
  [468, 188, 3, 0],
];

function body(): Sculpt {
  const s = new Sculpt(W, H);
  // the dead mass between the bones
  s.limb(SPINE, { ...DARK, z: -8 });
  const along = curve(SPINE);
  // slabs of shell down the back, each lying over the one abaft it, broken at the lower edge
  const n = 15;
  for (let i = n - 1; i >= 0; i--) {
    const k = i / (n - 1);
    const [x, y, r] = along[Math.floor((0.07 + 0.82 * k) * (along.length - 1))] as Knot;
    const [x1, y1] = along[Math.floor((0.09 + 0.82 * k) * (along.length - 1))] as Knot;
    const a = Math.atan2(y1 - y, x1 - x);
    const long = 21 + 9 * Math.sin(Math.PI * k);
    const deep = r * (0.62 + hash(i, 1, 21) * 0.2);
    const at = (u: number, v: number): [number, number] => [
      x + u * Math.cos(a) - v * Math.sin(a),
      y + u * Math.sin(a) + v * Math.cos(a),
    ];
    s.plate(
      [
        at(-long * 0.6, -r - 1),
        at(-long * 0.1, -r - 7 - hash(i, 2, 21) * 4),
        at(long * 0.75, -r - 2),
        at(long * 0.9, -r + deep * 0.5),
        at(long * 0.5, -r + deep * (0.9 + hash(i, 3, 21) * 0.2)),
        at(long * 0.15, -r + deep * 0.72),
        at(-long * 0.3, -r + deep),
        at(-long * 0.7, -r + deep * 0.5),
      ],
      { ...B, bias: i % 3 === 1 ? -1 : 0 },
      4,
      34 + (n - i),
      0.5,
    );
  }
  // the beak: one heavy bone
  s.limb(
    [
      [7, 220, 1.4, 60],
      [16, 188, 6, 62],
      [32, 152, 11, 64],
      [62, 116, 11, 60],
      [92, 90, 6, 52],
    ],
    B,
  );
  // the ventral bone, thick as a keel
  s.limb(
    [
      [22, 186, 4, 30],
      [50, 163, 9, 34],
      [98, 154, 10, 38],
      [160, 134, 10, 40],
      [214, 133, 11, 40],
      [267, 136, 12, 42],
      [330, 140, 11, 40],
      [380, 152, 9, 34],
      [430, 164, 6, 24],
      [458, 186, 3, 14],
    ],
    B,
  );
  // ribs: piers of bone between the rooms
  const rib = (x0: number, y0: number, x1: number, y1: number, r: number): void => {
    const mx = (x0 + x1) / 2 + 3;
    s.limb(
      [
        [x0, y0, r * 1.2, 52],
        [mx, (y0 + y1) / 2, r * 0.85, 54],
        [x1, y1, r * 1.25, 50],
      ],
      B,
    );
  };
  rib(48, 118, 56, 158, 6);
  rib(130, 78, 130, 142, 6.4);
  rib(230, 58, 230, 134, 6.6);
  rib(303, 58, 305, 138, 6.6);
  rib(375, 88, 374, 148, 5.4);
  rib(448, 146, 440, 162, 4);
  return s;
}

/** Broken blades of bone along the back, laid aft: few and thick; `f` settles their tips a px. */
function quills(f: number, stage = 0): PixelBuffer {
  const s = new Sculpt(W, 130);
  const along = curve(SPINE);
  const n = 11;
  for (let i = 0; i < n; i++) {
    if (stage > 0 && hash(i, 3, 14) < stage * 0.2) continue;
    const k = i / (n - 1);
    const [x0, y, r] = along[Math.floor((0.24 + 0.6 * k) * along.length)] as Knot;
    const y0 = y - r + 6;
    const long = 20 + 34 * Math.sin(Math.PI * Math.min(1, k * 1.1 + 0.08)) + (i % 3) * 7;
    const sway = Math.sin(k * 5 + (f / 4) * Math.PI * 2);
    const wide = 7 + hash(i, 4, 14) * 4;
    const tx = x0 + long * 0.8 + sway;
    const ty = y0 - long * 0.62;
    // a blade: thick at the root, snapped off at the end
    s.plate(
      [
        [x0 - wide, y0],
        [x0 + long * 0.3 - wide * 0.8, y0 - long * 0.42],
        [tx - 3, ty - 2],
        [tx + 2 + hash(i, 5, 14) * 4, ty + 3],
        [x0 + long * 0.5 + wide * 0.5, y0 - long * 0.2],
        [x0 + wide, y0 + 2],
      ],
      i % 2 ? B : DARK,
      3,
      i % 2 ? 4 : 0,
    );
  }
  return s.render();
}

/** The folded limbs under the body, thick as hull beams, and the stubs of bone that hang at the tail. */
function arms(f: number, stage = 0): PixelBuffer {
  const s = new Sculpt(W, 180);
  const ph = (f / 4) * Math.PI * 2;
  const Y = 84; // the picture's top in the ship's px
  const arm = (x: number, y: number, r: number, i: number): void => {
    const sw = Math.sin(ph + i * 1.3) * 1.2;
    const near = i % 2 === 0;
    const F = near ? B : DARK;
    const z = near ? 12 : 0;
    // a hurt cutter's limbs end in stumps, one more at each stage
    const stump = (i === 3 && stage > 0) || (i === 0 && stage > 1) || (i === 4 && stage > 2);
    const knee: Knot = [x - r * 0.36, y - Y + r * 0.46, 6, z + 3];
    s.limb([[x, y - Y, 8, z], [x - r * 0.22, y - Y + r * 0.24, 6.5, z], knee], F);
    if (stump) return;
    // the shin, a separate bone, folded back under; it ends in a wedge
    s.limb(
      [
        [knee[0] - 1, knee[1] - 1, 7, z + 5],
        [x - r * 0.08 + sw * 0.4, y - Y + r * 0.66, 5, z + 4],
        [x + r * 0.2 + sw, y - Y + r * 0.9, 3.4, z + 4],
        [x + r * 0.3 + sw, y - Y + r * 1.02, 1.2, z + 4],
      ],
      F,
    );
  };
  arm(112, 144, 70, 0);
  arm(162, 134, 54, 1);
  arm(214, 130, 84, 2);
  arm(262, 134, 58, 3);
  arm(318, 136, 76, 4);
  arm(364, 142, 48, 5);
  for (let i = 0; i < 3; i++) {
    const sw = Math.sin(ph + i * 0.9);
    const long = 34 + (i % 2) * 18;
    s.limb(
      [
        [432 - i * 17, 150 - Y, 6 - i, i],
        [436 - i * 18 + sw * 0.5, 150 - Y + long * 0.6, 4.4 - i * 0.5, i],
        [430 - i * 20 + sw, 150 - Y + long, 1.4, i],
      ],
      i % 2 ? DARK : B,
    );
  }
  return s.render();
}

/** What works in the hollows. */
function dress(b: PixelBuffer, r: RoomSpot, look: RoomLook): void {
  const s = new Sculpt(b.w, b.h);
  const X = (k: number): number => LIP + r.w * k;
  const Y = (k: number): number => LIP + r.h * k;
  const hurt = look !== 'whole';
  switch (r.kind) {
    case 'screen':
      // a fan of thin membranes round one root
      for (let i = 0; i < 9; i++) {
        if (hurt && i > 4 && i < 8) continue;
        const a = Math.PI * (0.06 + (0.88 * i) / 8);
        const L = r.w * 0.44;
        s.limb(
          [
            [X(0.5), Y(1), 1.2, i],
            [X(0.5) - Math.cos(a) * L * 0.55, Y(1) - Math.sin(a) * L * 0.62, 1.5, i],
            [X(0.5) - Math.cos(a) * L, Y(1) - Math.sin(a) * L * 0.92, 2.6, i],
          ],
          i % 2 ? B : { ...B, bias: -1 },
        );
      }
      s.dome(X(0.5), Y(1), 8, 7, 8, B, 10);
      break;
    case 'guns':
      // two needles, one over the other, drawn back in their sheaths
      for (const [k, short] of [
        [0.32, 0],
        [0.7, hurt ? 0.4 : 0.08],
      ] as const) {
        s.limb(
          [
            [X(0.02 + short), Y(k), 0.7, 6],
            [X(0.2 + short), Y(k), 1.8, 6],
            [X(0.6), Y(k), 3.6, 6],
          ],
          B,
        );
        s.limb(
          [
            [X(0.56), Y(k), 5.6, 6],
            [X(0.78), Y(k), 6.4, 6],
            [X(1.02), Y(k), 5, 6],
          ],
          { ...DARK, hi: 4 },
        );
        for (const c of [0.62, 0.72, 0.82, 0.92])
          s.limb(
            [
              [X(c), Y(k) - 5.6, 1, 14],
              [X(c) + 1.5, Y(k), 1.3, 15],
              [X(c), Y(k) + 5.6, 1, 14],
            ],
            B,
          );
      }
      break;
    case 'core': {
      // a pearl held by threads
      const n = 10;
      for (let i = 0; i < n; i++) {
        if (hurt && (i === 1 || i === 2 || i === 8)) continue;
        const a = (i / n) * Math.PI * 2 + 0.2;
        s.limb(
          [
            [X(0.5) + Math.cos(a) * r.w * 0.5, Y(0.5) + Math.sin(a) * r.h * 0.5, 1.8, 0],
            [
              X(0.5) + Math.cos(a + 0.16) * r.w * 0.36,
              Y(0.5) + Math.sin(a + 0.16) * r.h * 0.36,
              0.8,
              0,
            ],
            [X(0.5) + Math.cos(a) * r.w * 0.24, Y(0.5) + Math.sin(a) * r.h * 0.24, 0.7, 0],
          ],
          DARK,
        );
      }
      s.dome(
        X(0.5),
        Y(0.5),
        r.w * 0.27,
        r.h * 0.27,
        r.w * 0.27,
        { ramp: BONE, bands: [-0.3, 0.05, 0.4, 0.74], lo: 2 },
        6,
      );
      break;
    }
    case 'drive':
      // gills: a stack of leaning blades that open aft
      for (let i = 0; i < 6; i++) {
        const k = 0.12 + i * 0.155;
        const half = (r.h / 2) * (0.4 + 0.56 * k);
        const lean = 7;
        const cut = hurt && (i === 3 || i === 4) ? 0.35 : 1;
        s.limb(
          [
            [X(k) + lean, Y(0.5) - half * cut, 1, 4 + i],
            [X(k) - 1, Y(0.5), 3.2, 4 + i],
            [X(k) + lean, Y(0.5) + half, 1, 4 + i],
          ],
          B,
        );
      }
      break;
    case 'bays':
      // three pods asleep, a folded spine in each
      for (let i = 0; i < 3; i++) {
        const cx = X((i + 0.5) / 3);
        if (hurt && i === 1) {
          s.limb(
            [
              [cx - 3, Y(0.86), 2.2, 2],
              [cx + 4, Y(0.92), 1.6, 2],
            ],
            FLESH,
          );
          continue;
        }
        s.dome(cx, Y(0.52), 6.8, r.h * 0.36, 7, B, 4);
        s.limb(
          [
            [cx + 2.4, Y(0.2), 0.8, 12],
            [cx - 0.8, Y(0.5), 1, 13],
            [cx + 2, Y(0.84), 0.7, 12],
          ],
          { ...FLESH, glow: 1 },
        );
      }
      break;
  }
  lay(b, s);
}

const SINEW_COLD: Ramp = [SPACE[0], SPACE[1], BONE[0], BONE[1]] as unknown as Ramp;

const WOUNDS: readonly Wound[] = [
  [116, 80, 10, 1],
  [226, 56, 12, 1],
  [404, 96, 11, 1],
  [44, 140, 11, 2],
  [306, 134, 14, 2],
  [350, 68, 13, 2],
  [176, 134, 15, 3],
  [262, 44, 13, 3],
  [436, 144, 12, 3],
];

function hull(stage: number): PixelBuffer {
  const s = body();
  const b = s.render();
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const t = BONE.indexOf(b.get(x, y));
      if (t < 1) continue;
      // cracks, old; and ash that has settled on whatever faces up
      const crack = Math.abs(vnoise(x + y * 0.4, y, 17, 12) - 0.5) < 0.018;
      const drift = vnoise(x, y * 1.6, 13, 13);
      if (crack && t < 4) b.set(x, y, tn(BONE, Math.max(0, t - 2)));
      else if (t >= 2 && drift > 0.66 && (x + y) % 2 === 0) b.set(x, y, tn(BONE, t - 1));
      else if (t === 2 && drift < 0.28 && (x + y) % 2 === 0) b.set(x, y, tn(BONE, 3));
    }
  for (const r of PALE_ROOMS) recess(b, r);
  holes(b, WOUNDS, stage, { shell: BONE, inside: SINEW });
  return b;
}

export const PALE_CUTTER: EnemyDesign = {
  id: 'pale_cutter',
  w: W,
  h: H,
  rooms: PALE_ROOMS,
  style: { back: SINEW_COLD, lip: BONE, frame: BONE, dress },
  hull,
  parts: [
    { name: 'quills', frames: 4, ms: 420, behind: true, x: 0, y: 0, still: 0, paint: quills },
    { name: 'arms', frames: 4, ms: 420, behind: true, x: 0, y: 84, still: 0, paint: arms },
  ],
  muzzles: {
    guns: [
      { x: 122, y: 90 },
      { x: 122, y: 106 },
    ],
    bays: [{ x: 411, y: 146 }],
  },
  // a slow breath: down two px and back in about six seconds
  idle: (ms) => ({ dx: 0, dy: Math.round(Math.sin((ms / 6200) * Math.PI * 2) * 2) }),
};
