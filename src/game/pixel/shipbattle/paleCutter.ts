/**
 * K3: the Pale cutter (bible: M4k part 3, "Get us off this dock"): the one Pale ship that ever turns on the Ember.
 * No lights, no glow, no colour: a long arched body of bone, thin as a feather at both ends, a fan of dorsal quills
 * laid back along it and folded arms hanging under it. Its rooms are hollows between the ribs, and what works in them is
 * grown: a fan of membranes (screen), two needles (guns), a pearl on threads (core), a stack of gills (drive), three
 * pods (bays). It is found by the stars it covers. DOM-free and deterministic.
 */
import type { PixelBuffer } from '../buffer';
import { BONE, SINEW, SPACE, STAR, type Ramp } from '../palette';
import { hash } from '../tiles';
import type { EnemyDesign } from './enemy';
import { LIP, lay, type RoomLook, type RoomSpot } from './rooms';
import { holes, recess, type Wound } from './wounds';
import { Sculpt, curve, tn, vnoise, type Finish, type Knot } from './sculpt';

const W = 476;
const H = 264;

/** Bone is dull until an edge catches the light (the Pale finish of ../shade.ts). */
const B: Finish = { ramp: BONE, bands: [-0.02, 0.36, 0.7, 0.93] };
const DARK: Finish = { ramp: BONE, bands: [0.1, 0.55], hi: 3 };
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
  // the flesh between the bones, and the shell over it
  s.limb(SPINE, { ...DARK, z: -8 });
  // dorsal keel: the bright line along the back, from the beak to the tail
  s.limb(
    [
      [6, 218, 1, 20],
      [15, 184, 3.5, 24],
      [30, 144, 6, 34],
      [70, 96, 7, 38],
      [140, 66, 7, 38],
      [205, 54, 7, 40],
      [267, 44, 8, 44],
      [330, 58, 7, 40],
      [396, 90, 6, 34],
      [440, 132, 4.5, 24],
      [462, 172, 2.5, 18],
      [472, 214, 1, 14],
    ],
    B,
  );
  // the ventral bone
  s.limb(
    [
      [20, 188, 3, 14],
      [48, 160, 5, 26],
      [96, 148, 6, 36],
      [160, 130, 6, 38],
      [214, 128, 6, 38],
      [267, 130, 7, 42],
      [330, 136, 6, 38],
      [380, 148, 5, 32],
      [428, 158, 4, 22],
    ],
    B,
  );
  // ribs: from the keel round the body to the ventral bone, between the rooms and thin over the ends
  const rib = (x0: number, y0: number, x1: number, y1: number, r: number): void => {
    const mx = (x0 + x1) / 2 + 7;
    s.limb(
      [
        [x0, y0, r * 0.8, 36],
        [mx, (y0 + y1) / 2, r, 48],
        [x1, y1, r * 0.7, 34],
      ],
      B,
    );
  };
  rib(38, 132, 50, 160, 3);
  rib(50, 112, 60, 156, 4);
  rib(128, 70, 128, 140, 4.6);
  rib(228, 50, 226, 130, 4.8);
  rib(300, 48, 302, 134, 4.8);
  rib(374, 78, 372, 146, 4.4);
  rib(446, 138, 440, 158, 2.6);
  return s;
}

/** Quills along the back, laid aft; `f` sways their tips. */
function quills(f: number, stage = 0): PixelBuffer {
  const s = new Sculpt(W, 130);
  const along = curve(SPINE);
  const n = 26;
  for (let i = 0; i < n; i++) {
    if (stage > 0 && hash(i, 3, 14) < stage * 0.2) continue;
    const k = i / (n - 1);
    const at = along[Math.floor((0.2 + 0.66 * k) * along.length)] as [
      number,
      number,
      number,
      number,
    ];
    const x0 = at[0];
    const y0 = at[1] - at[2] + 4;
    const long = 24 + 50 * Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 1.5 + (i % 2 ? 0 : 7);
    const sway = Math.sin(k * 5 + (f / 4) * Math.PI * 2) * 2.4;
    const tip: [number, number] = [x0 + long * 0.92, y0 - long * 0.62 + sway];
    s.limb(
      [
        [x0, y0, 1.7, i % 2 ? 2 : 0],
        [x0 + long * 0.4, y0 - long * 0.42, 1.2, i % 2 ? 2 : 0],
        [tip[0], tip[1], 0.55, 0],
      ],
      i % 2 ? B : DARK,
    );
  }
  return s.render();
}

/** The folded arms under the body and the trailing threads at the tail. */
function arms(f: number, stage = 0): PixelBuffer {
  const s = new Sculpt(W, 180);
  const ph = (f / 4) * Math.PI * 2;
  const Y = 84; // the picture's top in the ship's px
  const arm = (x: number, y: number, r: number, i: number): void => {
    const sw = Math.sin(ph + i * 1.3) * 2.2;
    const near = i % 2 === 0;
    const F = near ? B : DARK;
    const z = near ? 6 : 0;
    // a hurt cutter's arms end in stumps, one more at each stage
    const stump = (i === 3 && stage > 0) || (i === 0 && stage > 1) || (i === 4 && stage > 2);
    s.limb(
      [
        [x, y - Y, 3.4, z],
        [x - r * 0.34, y - Y + r * 0.3, 2.8, z],
        [x - r * 0.42, y - Y + r * 0.56, 2.2, z],
      ],
      F,
    );
    if (stump) return;
    s.limb(
      [
        [x - r * 0.42, y - Y + r * 0.56, 2.4, z],
        [x + r * 0.02 + sw * 0.4, y - Y + r * 0.74, 1.7, z],
        [x + r * 0.3 + sw, y - Y + r * 1.02, 0.8, z],
        [x + r * 0.2 + sw * 1.3, y - Y + r * 1.16, 0.55, z],
      ],
      F,
    );
  };
  arm(112, 140, 74, 0);
  arm(150, 128, 62, 1);
  arm(204, 124, 92, 2);
  arm(248, 128, 70, 3);
  arm(300, 130, 84, 4);
  arm(350, 136, 58, 5);
  // threads off the tail
  for (let i = 0; i < 5; i++) {
    const sw = (k: number): number => Math.sin(ph + i * 0.9 + k * 1.7) * (1 + k * 1.6);
    s.limb(
      [
        [424 - i * 9, 146 - Y - i, 1.6, 0],
        [430 - i * 11 + sw(1), 182 - Y + i * 2, 1, 0],
        [422 - i * 13 + sw(2), 214 - Y + i * 4, 0.7, 0],
        [430 - i * 14 + sw(3), 236 - Y + i * 4, 0.55, 0],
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
  // growth lines across the shell, and a dry grain
  const along = curve(SPINE);
  for (let i = 30; i < along.length - 20; i += 23) {
    const [x, y, r] = along[i] as [number, number, number, number];
    for (let d = -r + 7; d < r - 5; d++) {
      const px = Math.round(x + 4 * Math.cos((d / r) * 1.5));
      const py = Math.round(y + d);
      const t = BONE.indexOf(b.get(px, py));
      if (t > 1 && t < 4 && hash(i, d >> 1, 9) < 0.8) b.set(px, py, tn(BONE, t - 1));
    }
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const t = BONE.indexOf(b.get(x, y));
      if (t === 3 && vnoise(x, y * 2, 9, 12) > 0.72) b.set(x, y, tn(BONE, 2));
      // a cold glint where the light is strongest
      if (t === 5 && hash(x >> 1, y >> 1, 13) < 0.12) b.set(x, y, tn(STAR, 2));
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
