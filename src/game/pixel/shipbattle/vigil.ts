/**
 * K3: the Aegis Vigil over Eden (bible: M4k part 3, "Over Eden"): a ring of pearl shells standing on edge, older than
 * anything human, with the lance run through its axis like the needle of a compass. Violet frame, teal light only in the
 * gaps. Its rooms: the screen dome on the ring's crown, the lance's breech (guns), the eye at the hub (core), the
 * turning gear on the aft arc (drive) and the swarm cells in the foot of the ring (bays). DOM-free and deterministic.
 */
import type { PixelBuffer } from '../buffer';
import { IVORY, PEARL, SPACE, TEAL, VIOLET } from '../palette';
import { hash } from '../tiles';
import type { EnemyDesign } from './enemy';
import { LIP, lay, type RoomLook, type RoomSpot } from './rooms';
import { recess, holes, type Wound } from './wounds';
import { Sculpt, tn, type Finish } from './sculpt';

const W = 476;
const H = 348;
/** The ring: centre, radii of its middle line. */
const C = { x: 270, y: 176, rx: 158, ry: 132 };

const SHELL: Finish = { ramp: PEARL, bands: [-0.1, 0.3, 0.64, 0.88] };
const FRAME: Finish = { ramp: VIOLET, bands: [0.1, 0.5, 0.85], hi: 4 };
const GLOW = (t: number): Finish => ({ ramp: TEAL, glow: t });

export const VIGIL_ROOMS: readonly RoomSpot[] = [
  { kind: 'screen', x: 236, y: 20, w: 68, h: 44 },
  { kind: 'guns', x: 116, y: 156, w: 92, h: 40 },
  { kind: 'core', x: 236, y: 142, w: 68, h: 68 },
  { kind: 'drive', x: 366, y: 148, w: 66, h: 56 },
  { kind: 'bays', x: 226, y: 284, w: 88, h: 38 },
];

const ring = (a: number, k = 1): [number, number] => [
  C.x + Math.cos(a) * C.rx * k,
  C.y + Math.sin(a) * C.ry * k,
];

/** The outer collar: thirty short vanes that turn round the ring (behind it), one step a frame. */
function collar(f: number, stage = 0): PixelBuffer {
  const s = new Sculpt(W, H);
  s.arc(C.x, C.y, C.rx + 6, C.ry + 6, 0, Math.PI * 2, 5, FRAME);
  const n = 30;
  for (let i = 0; i < n; i++) {
    if (stage > 0 && hash(i, 1, 31) < stage * 0.16) continue;
    const a = ((i + f / 4) / n) * Math.PI * 2;
    const [x0, y0] = ring(a, 1.04);
    const long = i % 5 === 0;
    const [x1, y1] = ring(a + (long ? 0.13 : 0.07), long ? 1.26 : 1.17);
    s.limb(
      [
        [x0, y0, 5.4, 6],
        [x1, y1, long ? 1.4 : 2, 6],
      ],
      i % 2 ? FRAME : SHELL,
    );
  }
  return s.render();
}

function hull(stage: number): PixelBuffer {
  const s = new Sculpt(W, H);
  // the ring's dark frame, then its shells with light in the gaps between them
  s.arc(C.x, C.y, C.rx, C.ry, 0, Math.PI * 2, 13, FRAME);
  s.arc(C.x, C.y, C.rx - 13, C.ry - 13, 0, Math.PI * 2, 1.6, GLOW(stage > 2 ? 1 : 2), () => 13);
  const n = 16;
  for (let i = 0; i < n; i++) {
    if (stage >= 2 && (i === 3 || i === 9)) continue;
    if (stage >= 3 && (i === 6 || i === 14)) continue;
    const a0 = ((i + 0.08) / n) * Math.PI * 2;
    const a1 = ((i + 0.92) / n) * Math.PI * 2;
    s.arc(
      C.x,
      C.y,
      C.rx + 1,
      C.ry + 1,
      a0,
      a1,
      (t) => 11.5 + 3.5 * Math.sin(Math.PI * t),
      SHELL,
      () => 8,
    );
    const [gx, gy] = ring(((i + 1) / n) * Math.PI * 2);
    s.dome(gx, gy, 3.2, 3.2, 3, GLOW(stage > 2 && i % 2 ? 1 : 3), 14);
  }
  // spokes from the ring to the hub
  for (const a of [-0.86, 0.86, Math.PI - 0.86, Math.PI + 0.86]) {
    const [x, y] = ring(a, 0.95);
    const hx = C.x + Math.cos(a) * 44;
    const hy = C.y + Math.sin(a) * 44;
    s.limb(
      [
        [hx, hy, 6, 0],
        [(x + hx) / 2, (y + hy) / 2, 3.6, 0],
        [x, y, 5, 0],
      ],
      FRAME,
    );
    s.limb(
      [
        [hx, hy - 1, 2.6, 5],
        [x, y - 1, 2, 5],
      ],
      SHELL,
    );
  }
  // the hub
  s.dome(C.x, C.y, 50, 50, 22, FRAME, 4);
  s.arc(C.x, C.y, 42, 42, 0.25, Math.PI * 2 - 0.25, 7, SHELL, () => 20);
  s.limb(
    [
      [C.x + 40, C.y, 9, 14],
      [C.x + 70, C.y, 6, 12],
      [C.x + 100, C.y, 9, 10],
    ],
    FRAME,
  );
  s.limb(
    [
      [C.x + 40, C.y - 3, 5, 20],
      [C.x + 98, C.y - 3, 4, 16],
    ],
    SHELL,
  );
  // the lance: a long barrel on the axis through the near side of the ring, three tines round a lens
  s.plate(
    [
      [212, 144],
      [98, 148],
      [84, 160],
      [84, 192],
      [98, 204],
      [212, 208],
    ],
    SHELL,
    5,
    30,
    0.5,
  );
  s.plate(
    [
      [88, 164],
      [44, 168],
      [44, 184],
      [88, 188],
    ],
    FRAME,
    4,
    26,
    0.6,
  );
  for (const y of [158, 194]) {
    const o = y < 176 ? -1 : 1;
    s.limb(
      [
        [92, y, 6, 34],
        [52, y + o * 5, 4.4, 34],
        [20, y + o * 1, 2.4, 34],
        [6, y - o * 7, 0.9, 34],
      ],
      SHELL,
    );
    s.limb(
      [
        [86, y - o * 5, 1.2, 40],
        [30, y - o * 3, 0.9, 38],
      ],
      GLOW(2),
    );
  }
  // the screen's seat on the crown and the swarm cradle in the foot
  s.plate(
    [
      [220, 70],
      [226, 30],
      [246, 12],
      [294, 12],
      [314, 30],
      [320, 70],
    ],
    SHELL,
    5,
    26,
    0.5,
  );
  s.limb(
    [
      [230, 14, 1.2, 30],
      [222, 2, 0.8, 30],
    ],
    SHELL,
  );
  s.limb(
    [
      [310, 14, 1.2, 30],
      [318, 2, 0.8, 30],
    ],
    SHELL,
  );
  s.plate(
    [
      [214, 276],
      [326, 276],
      [332, 304],
      [308, 330],
      [232, 330],
      [208, 304],
    ],
    SHELL,
    5,
    26,
    0.5,
  );
  for (const x of [238, 270, 302])
    s.limb(
      [
        [x, 330, 2.4, 28],
        [x, 338, 1.2, 26],
      ],
      FRAME,
    );
  // the turning gear aft
  s.plate(
    [
      [352, 156],
      [440, 134],
      [452, 148],
      [452, 206],
      [440, 218],
      [352, 196],
    ],
    SHELL,
    5,
    26,
    0.5,
  );
  for (const y of [150, 176, 202])
    s.limb(
      [
        [450, y, 5, 24],
        [464, y, 3.4, 22],
      ],
      FRAME,
    );
  for (const y of [150, 176, 202]) s.dome(468, y, 3, 3, 3, GLOW(stage > 2 ? 1 : 3), 24);
  const b = s.render();
  seams(b);
  for (const r of VIGIL_ROOMS) recess(b, r);
  holes(b, WOUNDS, stage, { shell: PEARL, inside: VIOLET, glint: TEAL });
  return b;
}

/** Thin etched lines on the big plates, and a teal seam along the lance. */
function seams(b: PixelBuffer): void {
  const etch = (x: number, y: number): void => {
    const t = PEARL.indexOf(b.get(x, y));
    if (t > 1) b.set(x, y, tn(PEARL, t - 1));
  };
  for (const x of [108, 212 - 4]) for (let y = 148; y < 206; y++) etch(x, y);
  for (let x = 92; x < 210; x++) {
    if (x % 9 < 6) b.set(x, 152, tn(TEAL, 2));
    if (x % 9 < 6) b.set(x, 200, tn(TEAL, 1));
  }
  for (const x of [232, 308]) for (let y = 30; y < 66; y++) etch(x, y);
  for (const x of [222, 318]) for (let y = 280; y < 322; y++) etch(x, y);
}

const WOUNDS: readonly Wound[] = [
  [160, 78, 13, 1],
  [388, 98, 12, 1],
  [100, 150, 9, 1],
  [148, 262, 15, 2],
  [398, 252, 14, 2],
  [330, 40, 12, 2],
  [214, 300, 14, 3],
  [120, 206, 13, 3],
  [430, 212, 14, 3],
];

function dress(b: PixelBuffer, r: RoomSpot, look: RoomLook): void {
  const s = new Sculpt(b.w, b.h);
  const X = (k: number): number => LIP + r.w * k;
  const Y = (k: number): number => LIP + r.h * k;
  const hurt = look !== 'whole';
  switch (r.kind) {
    case 'screen':
      // nested shells of light over an emitter
      for (let i = 0; i < 3; i++) {
        const k = 0.2 + i * 0.12;
        for (let a = 0.06; a < Math.PI - 0.06; a += 0.02) {
          if (hurt && a > 0.9 - i * 0.2 && a < 1.7) continue;
          b.set(
            Math.round(X(0.5) + Math.cos(a) * r.w * k),
            Math.round(Y(1) - Math.sin(a) * r.h * k * 2),
            tn(TEAL, i === 1 ? 3 : 2),
          );
        }
      }
      s.dome(X(0.5), Y(1), 9, 9, 8, SHELL, 2);
      s.dome(X(0.5), Y(0.86), 3, 3, 3, GLOW(hurt ? 2 : 4), 12);
      break;
    case 'guns': {
      // the lance's breech: a rod of light through three focusing rings
      const lit = hurt ? 1 : 3;
      s.limb(
        [
          [X(0), Y(0.5), 2.6, 4],
          [X(hurt ? 0.6 : 1), Y(0.5), 2.6, 4],
        ],
        GLOW(lit),
      );
      s.limb(
        [
          [X(0), Y(0.5), 1.1, 8],
          [X(hurt ? 0.5 : 1), Y(0.5), 1.1, 8],
        ],
        GLOW(hurt ? 2 : 4),
      );
      for (const [k, h] of [
        [0.2, 0.62],
        [0.46, 0.8],
        [0.74, 0.96],
      ] as const) {
        s.arc(X(k), Y(0.5), 5, (r.h / 2) * h, Math.PI * 0.42, Math.PI * 1.58, 2.6, SHELL, () => 0);
        s.arc(
          X(k),
          Y(0.5),
          5,
          (r.h / 2) * h,
          -Math.PI * 0.42,
          Math.PI * 0.42,
          2.8,
          SHELL,
          () => 12,
        );
      }
      break;
    }
    case 'core':
      // the eye: a slit pupil in a lens, in two broken rings
      s.arc(X(0.5), Y(0.5), r.w * 0.41, r.h * 0.41, 0.3, 2.6, 2.4, SHELL, () => 2);
      s.arc(X(0.5), Y(0.5), r.w * 0.41, r.h * 0.41, 3.4, hurt ? 4.3 : 5.8, 2.4, SHELL, () => 2);
      s.dome(
        X(0.5),
        Y(0.5),
        r.w * 0.3,
        r.h * 0.3,
        14,
        { ramp: TEAL, bands: [0.2, 0.7], lo: 1, hi: 3 },
        4,
      );
      s.dome(X(0.5), Y(0.5), 4, r.h * 0.23, 6, GLOW(hurt ? 2 : 4), 16);
      s.dome(X(0.5), Y(0.5), 1.4, r.h * 0.2, 4, { ramp: IVORY, glow: 5 }, 22);
      break;
    case 'drive':
      // a gear of blades round an axle
      for (let i = 0; i < 9; i++) {
        if (hurt && (i === 0 || i === 7 || i === 8)) continue;
        const a = (i / 9) * Math.PI * 2 + 0.3;
        s.limb(
          [
            [X(0.58) + Math.cos(a) * 7, Y(0.5) + Math.sin(a) * 7, 2.4, 2],
            [X(0.58) + Math.cos(a + 0.35) * 21, Y(0.5) + Math.sin(a + 0.35) * 21, 3.4, 2],
          ],
          SHELL,
        );
      }
      s.dome(X(0.58), Y(0.5), 8, 8, 8, FRAME, 6);
      s.dome(X(0.58), Y(0.5), 3.4, 3.4, 3, GLOW(hurt ? 1 : 3), 16);
      s.limb(
        [
          [X(0.02), Y(0.5), 4, 2],
          [X(0.36), Y(0.5), 4, 2],
        ],
        FRAME,
      );
      break;
    case 'bays':
      // swarm cells: a stack of sleeping drones in each, one eye apiece
      for (let i = 0; i < 3; i++) {
        const cx = X((i + 0.5) / 3);
        const rows = hurt && i === 1 ? 1 : 3;
        for (let j = 0; j < rows; j++) {
          const y = Y(0.82 - j * 0.3);
          s.limb(
            [
              [cx - 8, y + 2, 1.4, j],
              [cx, y - 1, 4, j],
              [cx + 8, y + 2, 1.4, j],
            ],
            SHELL,
          );
          s.dome(cx, y, 1.6, 1.6, 2, GLOW(3), 8 + j);
        }
      }
      break;
  }
  lay(b, s);
}

export const AEGIS_VIGIL: EnemyDesign = {
  id: 'aegis_vigil',
  w: W,
  h: H,
  rooms: VIGIL_ROOMS,
  style: {
    back: [SPACE[0], SPACE[1], VIOLET[0], VIOLET[1]] as unknown as typeof VIOLET,
    lip: PEARL,
    frame: PEARL,
    dress,
  },
  hull,
  parts: [
    { name: 'collar', frames: 4, ms: 170, behind: true, x: 0, y: 0, still: 0, paint: collar },
  ],
  muzzles: {
    guns: [{ x: 8, y: 176 }],
    bays: [
      { x: 238, y: 338 },
      { x: 302, y: 338 },
    ],
  },
  // it does not drift: it turns, and hangs a pixel lower at the end of each turn
  idle: (ms) => ({ dx: 0, dy: Math.sin((ms / 8000) * Math.PI * 2) > 0.5 ? 1 : 0 }),
};
