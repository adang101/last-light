/**
 * K3: the Aegis raider, the Harrier: the ordinary hostile ship. A hooked, forward-leaning hunter of pearl plates over a
 * violet frame: a low prow with two gun barrels under a hood, a tall swept sail, three engines aft and a belly cradle
 * that drops boarding pods. DOM-free and deterministic.
 */
import type { PixelBuffer } from '../buffer';
import { IVORY, PEARL, SPACE, TEAL, VIOLET, type Ramp } from '../palette';
import type { EnemyDesign } from './enemy';
import { LIP, lay, type RoomLook, type RoomSpot } from './rooms';
import { Sculpt, tn, type Finish } from './sculpt';
import { holes, recess, type Wound } from './wounds';

const W = 440;
const H = 236;

const SHELL: Finish = { ramp: PEARL, bands: [-0.1, 0.3, 0.64, 0.88] };
const FRAME: Finish = { ramp: VIOLET, bands: [0.1, 0.5, 0.85], hi: 4 };
const GLOW = (t: number): Finish => ({ ramp: TEAL, glow: t });

export const HARRIER_ROOMS: readonly RoomSpot[] = [
  { kind: 'screen', x: 128, y: 62, w: 60, h: 38 },
  { kind: 'guns', x: 74, y: 116, w: 90, h: 36 },
  { kind: 'core', x: 192, y: 88, w: 60, h: 60 },
  { kind: 'drive', x: 268, y: 88, w: 72, h: 52 },
  { kind: 'bays', x: 214, y: 166, w: 90, h: 34 },
];

function sail(stage: number): Sculpt {
  const s = new Sculpt(W, H);
  // the sail: three long blades leaning aft, the last one lost at the end
  s.plate(
    [
      [214, 84],
      [300, 6],
      [336, 2],
      [286, 86],
    ],
    FRAME,
    4,
    0,
  );
  if (stage < 3)
    s.plate(
      [
        [196, 84],
        [262, 22],
        [300, 14],
        [252, 86],
      ],
      SHELL,
      5,
      6,
      0.3,
    );
  s.plate(
    [
      [262, 88],
      [330, 34],
      [372, 30],
      [318, 92],
    ],
    SHELL,
    5,
    10,
    0.3,
  );
  s.limb(
    [
      [224, 72, 1, 18],
      [276, 26, 0.8, 18],
    ],
    GLOW(2),
  );
  s.limb(
    [
      [290, 82, 1, 22],
      [346, 38, 0.8, 22],
    ],
    GLOW(2),
  );
  // the keel fin
  s.plate(
    [
      [250, 196],
      [330, 190],
      [372, 226],
      [340, 228],
    ],
    SHELL,
    5,
    6,
    0.3,
  );
  return s;
}

function hull(stage: number): PixelBuffer {
  const s = sail(stage);
  // the frame's long dark body
  s.plate(
    [
      [40, 128],
      [120, 84],
      [250, 72],
      [356, 82],
      [380, 112],
      [360, 156],
      [250, 170],
      [90, 162],
      [48, 146],
    ],
    FRAME,
    8,
    12,
    0.7,
  );
  // hood and prow: the hook over the guns
  s.plate(
    [
      [14, 150],
      [22, 128],
      [66, 100],
      [124, 52],
      [186, 50],
      [200, 78],
      [186, 108],
      [96, 112],
      [52, 128],
      [26, 158],
    ],
    SHELL,
    7,
    24,
    0.5,
  );
  s.plate(
    [
      [56, 126],
      [172, 108],
      [184, 118],
      [182, 156],
      [120, 164],
      [66, 158],
    ],
    SHELL,
    5,
    30,
    0.45,
  );
  // chin plate
  s.plate(
    [
      [70, 160],
      [180, 160],
      [206, 178],
      [160, 184],
      [96, 174],
    ],
    SHELL,
    5,
    18,
    0.5,
  );
  // core collar and the engine housing
  s.dome(222, 118, 40, 40, 20, SHELL, 26);
  s.plate(
    [
      [256, 84],
      [346, 74],
      [362, 88],
      [362, 146],
      [346, 156],
      [256, 146],
    ],
    SHELL,
    6,
    28,
    0.5,
  );
  // belly cradle
  s.plate(
    [
      [200, 164],
      [318, 156],
      [326, 180],
      [308, 208],
      [220, 210],
      [204, 194],
    ],
    SHELL,
    6,
    30,
    0.5,
  );
  // engines
  for (const [y, r] of [
    [92, 8],
    [114, 10],
    [138, 8],
  ] as const) {
    s.limb(
      [
        [358, y, r, 20],
        [382, y, r + 1, 20],
        [390, y, r - 1, 20],
      ],
      FRAME,
    );
    s.limb(
      [
        [368, y, r + 1.6, 21],
        [373, y, r + 1.6, 21],
      ],
      SHELL,
    );
  }
  // gun barrels under the hood
  for (const y of [126, 142]) {
    s.limb(
      [
        [74, y, 4, 34],
        [40, y + 2, 3.2, 34],
        [16, y + 3, 2.6, 34],
      ],
      FRAME,
    );
    s.limb(
      [
        [22, y + 3, 4, 36],
        [30, y + 2.6, 4, 36],
      ],
      SHELL,
    );
    s.dome(13, y + 3, 2, 2, 2, GLOW(3), 38);
  }
  const b = s.render();
  // etched lines and seams of light
  const etch = (x: number, y: number): void => {
    const t = PEARL.indexOf(b.get(x, y));
    if (t > 1) b.set(x, y, tn(PEARL, t - 1));
  };
  for (let i = 0; i < 46; i++) {
    etch(108 + Math.round(i * 0.3), 60 + i);
    etch(262, 90 + i);
    etch(346, 88 + i);
  }
  for (let x = 262; x < 346; x++)
    if (x % 8 < 5) b.set(x, 150 - Math.round((x - 262) * 0.02), tn(TEAL, 2));
  for (let x = 40; x < 120; x++)
    if (x % 8 < 5)
      b.set(
        x,
        122 - Math.round((x - 40) * 0.68) + 0,
        b.get(x, 122 - Math.round((x - 40) * 0.68)) ? tn(TEAL, 2) : 0,
      );
  for (const r of HARRIER_ROOMS) recess(b, r);
  holes(b, WOUNDS, stage, { shell: PEARL, inside: VIOLET, glint: TEAL });
  return b;
}

const WOUNDS: readonly Wound[] = [
  [100, 92, 10, 1],
  [262, 156, 10, 1],
  [318, 52, 11, 1],
  [52, 118, 10, 2],
  [350, 84, 13, 2],
  [150, 168, 12, 2],
  [208, 70, 14, 3],
  [330, 186, 12, 3],
  [372, 132, 11, 3],
];

/** The engines' burn, 3 frames: short and hard, never the same length twice. */
function burn(f: number, stage: number): PixelBuffer {
  const s = new Sculpt(50, 80);
  for (const [i, y, r] of [
    [0, 14, 6],
    [1, 36, 8],
    [2, 60, 6],
  ] as const) {
    if (stage > 2 && i === 2) continue;
    const L = 26 + ((f * 7 + i * 5) % 13);
    s.limb(
      [
        [0, y, r, 0],
        [L * 0.4, y, r * 0.8, 0],
        [L, y, 0.8, 0],
      ],
      GLOW(2),
    );
    s.limb(
      [
        [0, y, r - 1.5, 20],
        [L * 0.3, y, r * 0.55, 20],
        [L * 0.72, y, 0.8, 20],
      ],
      GLOW(3),
    );
    s.limb(
      [
        [0, y, r - 3, 40],
        [L * 0.44, y, 0.8, 40],
      ],
      GLOW(4),
    );
  }
  return s.render({ outline: null });
}

function dress(b: PixelBuffer, r: RoomSpot, look: RoomLook): void {
  const s = new Sculpt(b.w, b.h);
  const X = (k: number): number => LIP + r.w * k;
  const Y = (k: number): number => LIP + r.h * k;
  const hurt = look !== 'whole';
  switch (r.kind) {
    case 'screen':
      for (let i = 0; i < 7; i++) {
        if (hurt && i > 3 && i < 6) continue;
        const a = Math.PI * (0.1 + (0.8 * i) / 6);
        const L = r.w * 0.4;
        s.limb(
          [
            [X(0.5) - Math.cos(a) * 8, Y(1) - Math.sin(a) * 8, 1.6, 2],
            [X(0.5) - Math.cos(a) * L, Y(1) - Math.sin(a) * L * 0.95, 1.4, 2],
          ],
          FRAME,
        );
        s.dome(X(0.5) - Math.cos(a) * L, Y(1) - Math.sin(a) * L * 0.95, 2.6, 2.6, 2.6, GLOW(3), 4);
      }
      s.dome(X(0.5), Y(1), 11, 10, 9, SHELL, 4);
      break;
    case 'guns':
      for (const [i, k] of [
        [0, 0.3],
        [1, 0.72],
      ] as const) {
        const gone = hurt && i === 1;
        s.limb(
          [
            [X(gone ? 0.36 : 0), Y(k), 3, 2],
            [X(0.6), Y(k), 3.4, 2],
          ],
          FRAME,
        );
        s.limb(
          [
            [X(0.52), Y(k), 6, 4],
            [X(0.94), Y(k), 6.6, 4],
          ],
          SHELL,
        );
        for (const c of [0.12, 0.26, 0.4])
          if (!gone)
            s.limb(
              [
                [X(c), Y(k) - 3, 1.4, 6],
                [X(c), Y(k) + 3, 1.4, 6],
              ],
              GLOW(2),
            );
        s.limb(
          [
            [X(0.62), Y(k), 1.4, 12],
            [X(0.86), Y(k), 1.4, 12],
          ],
          GLOW(gone ? 1 : 3),
        );
      }
      break;
    case 'core':
      // a caged star: four claws round a hard light
      for (let i = 0; i < 4; i++) {
        if (hurt && i === 3) continue;
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        s.limb(
          [
            [X(0.5) + Math.cos(a) * r.w * 0.5, Y(0.5) + Math.sin(a) * r.h * 0.5, 5, 2],
            [
              X(0.5) + Math.cos(a + 0.4) * r.w * 0.32,
              Y(0.5) + Math.sin(a + 0.4) * r.h * 0.32,
              3.4,
              8,
            ],
            [
              X(0.5) + Math.cos(a + 0.7) * r.w * 0.18,
              Y(0.5) + Math.sin(a + 0.7) * r.h * 0.18,
              1,
              12,
            ],
          ],
          SHELL,
        );
      }
      s.dome(X(0.5), Y(0.5), 11, 11, 9, { ramp: TEAL, bands: [0.3, 0.75], lo: 1, hi: 3 }, 2);
      s.dome(X(0.5), Y(0.5), 4.4, 4.4, 4, GLOW(hurt ? 2 : 4), 10);
      if (!hurt) s.dome(X(0.5), Y(0.5), 1.8, 1.8, 2, { ramp: IVORY, glow: 5 }, 16);
      break;
    case 'drive':
      // three burners in a row, throats aft
      for (let i = 0; i < 3; i++) {
        const y = Y(0.5) + (i - 1) * r.h * 0.27;
        if (hurt && i === 0) {
          s.limb(
            [
              [X(0.5), y + 3, 3, 0],
              [X(0.64), y + 1, 2, 0],
            ],
            FRAME,
          );
          continue;
        }
        s.limb(
          [
            [X(i === 1 ? 0.12 : 0.36), y, 3.6, 2],
            [X(0.66), y, 4.6, 2],
            [X(0.98), y, 6.4, 2],
          ],
          SHELL,
        );
        s.limb(
          [
            [X(0.52), y, 1.6, 9],
            [X(0.98), y, 2.6, 9],
          ],
          GLOW(hurt ? 2 : 3),
        );
        for (const c of [0.62, 0.78])
          s.limb(
            [
              [X(c), y - 6, 1.2, 14],
              [X(c), y + 6, 1.2, 14],
            ],
            FRAME,
          );
      }
      break;
    case 'bays':
      // three boarding pods hung nose down in their clamps
      for (let i = 0; i < 3; i++) {
        const cx = X((i + 0.5) / 3);
        s.limb(
          [
            [cx - 9, Y(0.1), 2, 0],
            [cx + 9, Y(0.1), 2, 0],
          ],
          FRAME,
        );
        if (hurt && i === 1) continue;
        s.limb(
          [
            [cx, Y(0.24), 6, 2],
            [cx, Y(0.56), 7, 2],
            [cx, Y(0.86), 2, 2],
          ],
          SHELL,
        );
        s.limb(
          [
            [cx - 3, Y(0.46), 1.2, 9],
            [cx + 3, Y(0.46), 1.2, 9],
          ],
          GLOW(3),
        );
      }
      break;
  }
  lay(b, s);
}

export const AEGIS_HARRIER: EnemyDesign = {
  id: 'aegis_harrier',
  w: W,
  h: H,
  rooms: HARRIER_ROOMS,
  style: {
    back: [SPACE[0], SPACE[1], VIOLET[0], VIOLET[1]] as unknown as Ramp,
    lip: PEARL,
    frame: PEARL,
    dress,
  },
  hull,
  parts: [{ name: 'burn', frames: 3, ms: 90, behind: true, x: 390, y: 78, still: 0, paint: burn }],
  muzzles: {
    guns: [
      { x: 10, y: 129 },
      { x: 10, y: 145 },
    ],
    bays: [{ x: 259, y: 206 }],
  },
  // it hunts: a quick restless sway fore and aft
  idle: (ms) => ({
    dx: Math.round(Math.sin((ms / 3400) * Math.PI * 2) * 2),
    dy: Math.round(Math.sin((ms / 2300) * Math.PI * 2) * 1.4),
  }),
};
