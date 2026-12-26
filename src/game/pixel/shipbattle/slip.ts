/**
 * K3: slip nine, at the Ember's own scale (one px here is one px of the cutaway): the gantry overhead with its lamps, the
 * tower beside her with a number and a rail, eight clamps along her flank, the yard's people in suits with a torch, and the
 * tug. `steadfastBelow` (worlds.ts) hangs behind it all. `slipLamps` is the lamps going out in a row. DOM-free.
 */
import { PixelBuffer } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  EMBER,
  FLASH,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  ROCK,
  RUST,
  STAR,
  SUIT,
  VISOR,
} from '../palette';
import { stencil, stencilWidth } from '../ember/marks';
import { hash } from '../tiles';
import { Sculpt, tn, type Finish } from './sculpt';

const IRON: Finish = { ramp: HULL, bands: [-0.05, 0.4, 0.8], bias: 1 };
const PAINTED: Finish = { ramp: HAZARD, bands: [0.15, 0.7], hi: 2 };

const box = (
  s: Sculpt,
  x: number,
  y: number,
  w: number,
  h: number,
  F: Finish,
  bevel = 2,
  z = 0,
): void => {
  s.plate(
    [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    F,
    bevel,
    z,
  );
};

/** The gantry overhead: repeats every 176 px, two lamps hang from each length. */
export const TRUSS = { w: 176, h: 44, lamps: [44, 132] } as const;
export function slipTruss(): PixelBuffer {
  const { w, h } = TRUSS;
  const s = new Sculpt(w + 24, h);
  for (const x of [-10, 34, 78, 122, 166, 210]) {
    s.limb(
      [
        [x, 8, 2, 1],
        [x + 22, 34, 2, 1],
        [x + 44, 8, 2, 1],
      ],
      IRON,
    );
    s.limb(
      [
        [x + 22, 8, 2.4, 2],
        [x + 22, 34, 2.4, 2],
      ],
      IRON,
    );
  }
  box(s, -6, 1, w + 40, 9, IRON, 2, 5);
  box(s, -6, 31, w + 40, 7, IRON, 2, 5);
  const all = s.render();
  const b = new PixelBuffer(w, h);
  b.blit(all, -12, 0);
  for (const x of TRUSS.lamps) {
    b.rect(x - 9, 37, 18, 6, OUTLINE);
    b.rect(x - 8, 38, 16, 4, tn(HULL, 4));
  }
  for (let x = 8; x < w; x += 22) b.set(x, 5, tn(HULL, 2));
  return b;
}

/** What hangs from the truss at a lamp: on (0), the filament dying (1), out (2). */
export const LAMP_LOOKS = 3;
export function slipLamp(look: number): PixelBuffer {
  const w = 72;
  const h = 96;
  const b = new PixelBuffer(w, h);
  const c = 36;
  const on = look === 0;
  if (on)
    for (let y = 9; y < h; y++) {
      // a cone of lit dust, thinning as it falls
      const half = 7 + y * 0.3;
      for (let x = Math.ceil(c - half); x <= c + half; x++) {
        const k = y / h;
        const inner = Math.abs(x - c) < half * 0.55;
        const step = k < 0.35 ? 2 : k < 0.7 ? 4 : 6;
        if ((x + y * (step === 2 ? 1 : 3)) % step === 0 && (y % 2 === 0 || step === 2))
          b.set(x, y, tn(LAMP, inner ? 1 : 0));
      }
    }
  b.rect(c - 10, 0, 20, 7, OUTLINE);
  b.rect(c - 9, 1, 18, 5, tn(HAZARD, 1));
  b.hline(c - 9, c + 8, 1, tn(HAZARD, 2));
  b.rect(c - 7, 6, 14, 4, OUTLINE);
  b.rect(c - 6, 6, 12, 3, on ? tn(LAMP, 3) : look === 1 ? tn(EMBER, 2) : tn(HULL, 1));
  if (on) b.hline(c - 6, c + 5, 9, tn(LAMP, 2));
  return b;
}

/** Whether lamp `i` of `n` is lit `ms` after the ring feed went: they go in a row, the far end (0) first. */
export const LAMP_STEP_MS = 140;
export const LAMP_DYING_MS = 90;
export function slipLamps(i: number, n: number, ms: number, reduced = false): 0 | 1 | 2 {
  if (ms < 0) return 0;
  if (reduced) return 2;
  const own = ms - Math.min(i, n - 1) * LAMP_STEP_MS;
  return own < 0 ? 0 : own < LAMP_DYING_MS ? 1 : 2;
}

/** The tower beside the ship: a lift shaft with platforms and rails, its slip's number, lamps on or off. */
export const TOWER = { w: 112, h: 520 } as const;
export function slipTower(lit = true, slip = 9): PixelBuffer {
  const { w, h } = TOWER;
  const s = new Sculpt(w, h);
  for (const x of [22, 88])
    s.limb(
      [
        [x, -4, 5, 4],
        [x, h + 4, 5, 4],
      ],
      IRON,
    );
  for (let y = 10; y < h; y += 80) {
    s.limb(
      [
        [22, y, 2.2, 0],
        [88, y + 40, 2.2, 0],
        [22, y + 80, 2.2, 0],
      ],
      IRON,
    );
    s.limb(
      [
        [88, y, 2.2, 0],
        [22, y + 40, 2.2, 0],
        [88, y + 80, 2.2, 0],
      ],
      IRON,
    );
  }
  const b0 = s.render();
  for (let y = 46; y < h; y += 118) {
    const p = new Sculpt(w, h);
    box(p, 4, y, 104, 9, IRON, 2, 8);
    for (const x of [8, 40, 72, 103])
      p.limb(
        [
          [x, y, 1.2, 6],
          [x, y - 26, 1.2, 6],
        ],
        PAINTED,
      );
    p.limb(
      [
        [8, y - 26, 1.4, 6],
        [103, y - 26, 1.4, 6],
      ],
      PAINTED,
    );
    b0.blit(p.render(), 0, 0);
    for (let x = 6; x < 106; x++) b0.set(x, y + 6, ((x + 2) >> 2) % 2 ? tn(HAZARD, 1) : OUTLINE);
    b0.rect(50, y + 10, 12, 5, OUTLINE);
    b0.rect(51, y + 10, 10, 4, lit ? tn(LAMP, 3) : tn(HULL, 1));
    if (lit)
      for (let k = 0; k < 26; k++)
        for (let x = -5 - (k >> 2); x <= 5 + (k >> 2); x++)
          if ((x + k * 3) % 4 === 0) b0.set(56 + x, y + 15 + k, tn(LAMP, 0));
  }
  // the number: a plate as tall as a man
  b0.rect(28, 76, 54, 62, OUTLINE);
  b0.rect(29, 77, 52, 60, tn(HULL, 2));
  for (let x = 29; x < 81; x++)
    for (let k = 0; k < 5; k++) b0.set(x, 77 + k, ((x + k) >> 2) % 2 ? tn(HAZARD, 1) : OUTLINE);
  const t = String(slip);
  stencil(b0, t, 55 - (stencilWidth(t, 8) >> 1), 90, tn(IVORY, lit ? 5 : 3), 8);
  return b0;
}

/** One of the clamps on the ship's flank, hanging from the gantry: its jaw is at the bottom middle. */
export const CLAMP = { w: 72, h: 74, ax: 36, ay: 66 } as const;
/** 0 shut, 1 letting go, 2 open and drawn up, 3 shut and jammed (its light red), 4 cut through. */
export const CLAMP_LOOKS = 5;
export function slipClamp(look: number, n: number): PixelBuffer {
  const { w, h } = CLAMP;
  const s = new Sculpt(w, h);
  const open = look === 1 ? 5 : look === 2 ? 11 : look === 4 ? 8 : 0;
  const up = look === 2 ? 16 : 0;
  s.limb(
    [
      [36, -4, 5, 0],
      [36, 30 - up, 5, 0],
    ],
    { ramp: ROCK },
  );
  box(s, 21, 22 - up, 30, 18, PAINTED, 3, 8);
  for (const e of [-1, 1]) {
    if (look === 4 && e === 1) {
      s.limb(
        [
          [36 + e * 12, 40, 4, 4],
          [36 + e * 17, 48, 4, 4],
        ],
        { ramp: ROCK },
      );
      continue;
    }
    s.limb(
      [
        [36 + e * 12, 38 - up, 4.4, 4],
        [36 + e * (17 + open), 52 - up, 4.4, 4],
        [36 + e * (9 + open * 1.3), 68 - up, 3, 4],
      ],
      { ramp: ROCK },
    );
    s.dome(36 + e * 12, 39 - up, 4, 4, 3, IRON, 8);
  }
  const b = s.render();
  const label = String(n);
  b.rect(29, 25 - up, 14, 12, OUTLINE);
  stencil(b, label, 36 - (stencilWidth(label, 2) >> 1), 26 - up, tn(IVORY, 5), 2);
  b.rect(45, 25 - up, 4, 4, OUTLINE);
  b.rect(46, 26 - up, 2, 2, look === 3 ? tn(ALERT, 2) : look === 0 ? tn(AMBER, 1) : tn(VISOR, 3));
  if (look === 4)
    for (let i = 0; i < 6; i++) b.set(50 + (i % 3), 50 + (i >> 1), tn(EMBER, 3 + (i % 2)));
  return b;
}

/** A yard hand in a suit, kneeling to a seam with a torch: 0-3 welding (loop 90 ms), 4 looking up, 5 waving. Works right. */
export const YARD = { w: 84, h: 72, ax: 28, ay: 70, frames: 6, ms: 90 } as const;
export function yardHand(frame: number): PixelBuffer {
  const { w, h } = YARD;
  const s = new Sculpt(w, h);
  const work = frame < 4;
  const suit: Finish = { ramp: ORANGE, bands: [0.05, 0.55, 0.9], hi: 4 };
  const dark: Finish = { ramp: SUIT, bias: 1 };
  // the far leg, the near knee on the plate
  s.limb(
    [
      [24, 46, 6, 0],
      [34, 56, 5, 0],
      [32, 67, 4.4, 0],
    ],
    suit,
  );
  s.limb(
    [
      [31, 68, 4, 1],
      [37, 68.6, 3, 1],
    ],
    dark,
  );
  s.limb(
    [
      [24, 46, 6.4, 4],
      [30, 64, 5, 4],
      [18, 67, 4.4, 4],
    ],
    suit,
  );
  s.limb(
    [
      [17, 68, 4, 5],
      [11, 68.6, 3, 5],
    ],
    dark,
  );
  // pack, body, helmet
  s.limb(
    [
      [14, 28, 6, 0],
      [13, 42, 6, 0],
    ],
    { ramp: ROCK },
  );
  s.limb(
    [
      [24, 44, 7.4, 4],
      [27, 28, 8.4, 4],
    ],
    suit,
  );
  const hx = work ? 34 : 31;
  const hy = work ? 17 : 13;
  s.dome(hx, hy, 9.6, 9.6, 9, { ramp: IVORY, bands: [-0.1, 0.35, 0.75] }, 4);
  if (frame === 5)
    s.limb(
      [
        [29, 27, 4.4, 8],
        [42, 20, 4, 8],
        [45, 8, 3.6, 8],
      ],
      suit,
    );
  else if (frame === 4)
    s.limb(
      [
        [29, 28, 4.4, 8],
        [36, 40, 4, 8],
        [44, 47, 3.6, 8],
      ],
      suit,
    );
  else
    s.limb(
      [
        [29, 29, 4.4, 8],
        [36, 42, 4, 8],
        [47, 46, 3.6, 8],
      ],
      suit,
    );
  const b = s.render();
  // the visor, and in it whatever they look at
  const vx = work ? 38 : 35;
  const vy = work ? 18 : 12;
  for (let y = -5; y <= 5; y++)
    for (let x = -4; x <= 5; x++)
      if (Math.hypot(x / 5, y / 5.4) < 1) b.set(vx + x, vy + y, tn(VISOR, y < -2 ? 2 : 1));
  if (work && frame % 2 === 0) b.rect(vx + 1, vy, 3, 3, tn(IVORY, 5));
  else b.rect(vx - 1, vy - 3, 3, 2, tn(VISOR, 3));
  // the torch
  if (frame !== 5) {
    b.rect(47, 44, 9, 4, OUTLINE);
    b.rect(48, 45, 7, 2, tn(ROCK, 4));
  }
  if (work) {
    const x0 = 59;
    const y0 = 50;
    const r = [5, 3, 6, 4][frame] as number;
    for (let i = 0; i < 18; i++) {
      const a = -2.7 + hash(i, frame, 800) * 3.9;
      const far = 6 + hash(i, frame, 801) * 20;
      for (let j = 0; j < 4; j++) {
        const d = far - j;
        b.set(
          Math.round(x0 + Math.cos(a) * d),
          Math.round(y0 + Math.sin(a) * d + d * d * 0.012),
          j < 2 ? tn(FLASH, 3) : tn(EMBER, 3),
        );
      }
    }
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++)
        if (Math.abs(x) + Math.abs(y) <= r)
          b.set(x0 + x, y0 + y, Math.abs(x) + Math.abs(y) < r - 1 ? tn(IVORY, 5) : tn(VISOR, 4));
    for (let d = -r * 2; d <= r * 2; d++) b.set(x0 + d, y0, tn(IVORY, 5));
  }
  return b;
}

/** Rask's cut: a white line eating along the clamp, `k` 0..1 (52 x 24, laid across the clamp's arm). */
export function torchCut(k: number, frame = 0): PixelBuffer {
  const b = new PixelBuffer(52, 24);
  const x1 = Math.round(4 + 44 * Math.max(0, Math.min(1, k)));
  for (let x = 4; x < x1; x++) {
    const age = x1 - x;
    const c =
      age < 8 ? tn(IVORY, 5) : age < 18 ? tn(FLASH, 3) : age < 30 ? tn(EMBER, 3) : tn(EMBER, 2);
    b.set(x, 11, c);
    b.set(x, 12, c);
    if (age < 8) b.set(x, 10, tn(FLASH, 3));
  }
  if (k < 1)
    for (let i = 0; i < 14; i++) {
      const a = hash(i, frame, 810) * Math.PI * 2;
      const L = 3 + hash(i, frame, 811) * 9;
      for (let j = 2; j < L; j++)
        b.set(
          Math.round(x1 + Math.cos(a) * j),
          Math.round(11.5 + Math.sin(a) * j),
          j < 5 ? tn(IVORY, 5) : tn(FLASH, 2),
        );
    }
  return b;
}

/** The tug, all engine and bumper: 0-1 pushing (its lamp on), 2 coasting. Its name reads the right way whichever way it faces. */
export const TUG = { w: 164, h: 92, ax: 152, ay: 46, frames: 3, ms: 90 } as const;
export function tug(frame: number, facing: 1 | -1 = 1): PixelBuffer {
  const { w, h } = TUG;
  const s = new Sculpt(w, h);
  const push = frame < 2;
  // engine bells
  for (const y of [32, 60]) {
    s.plate(
      [
        [44, y - 8],
        [30, y - 13],
        [30, y + 13],
        [44, y + 8],
      ],
      { ramp: ROCK, bias: -1 },
      3,
      4,
      0.8,
    );
    s.limb(
      [
        [44, y, 9, 2],
        [58, y, 9, 2],
      ],
      { ramp: ROCK },
    );
  }
  // the body: a blunt block
  s.plate(
    [
      [54, 20],
      [104, 16],
      [122, 26],
      [124, 66],
      [104, 76],
      [54, 72],
    ],
    { ramp: HAZARD, hi: 2, bands: [-0.2, 0.75] },
    6,
    6,
    0.4,
  );
  // the bumper: a wall of tyres
  s.plate(
    [
      [122, 22],
      [136, 18],
      [136, 74],
      [122, 70],
    ],
    { ramp: RUST, hi: 4 },
    3,
    8,
  );
  for (let y = 22; y < 74; y += 12) s.dome(142, y + 2, 7, 6.6, 6, { ramp: SUIT, bias: 1 }, 8);
  // the wheelhouse on top
  s.plate(
    [
      [74, 20],
      [78, 4],
      [102, 4],
      [110, 18],
    ],
    { ramp: ROCK },
    3,
    8,
  );
  s.limb(
    [
      [70, 18, 1.2, 4],
      [68, 2, 1, 4],
    ],
    { ramp: ROCK },
  );
  // the patches
  s.plate(
    [
      [62, 58],
      [84, 57],
      [86, 70],
      [63, 71],
    ],
    { ramp: RUST, hi: 4 },
    2,
    16,
  );
  let b = s.render();
  b.rect(83, 7, 9, 8, OUTLINE);
  b.rect(84, 8, 7, 6, tn(LAMP, 2));
  b.rect(95, 8, 8, 7, OUTLINE);
  b.rect(96, 9, 6, 5, tn(LAMP, 1));
  // whoever is driving
  b.rect(86, 10, 3, 4, OUTLINE);
  for (let x = 58; x < 118; x++)
    for (let y = 0; y < 5; y++)
      if (HAZARD.includes(b.get(x, 24 + y)))
        b.set(x, 24 + y, ((x + y) >> 2) % 2 ? OUTLINE : tn(HAZARD, 2));
  if (push) {
    for (const y of [32, 60]) {
      const L = frame ? 28 : 22;
      for (let x = 0; x < L; x++) {
        const half = 9 * (1 - x / L) ** 0.6;
        for (let d = -half; d <= half; d++)
          b.set(
            29 - x,
            Math.round(y + d),
            Math.abs(d) < half * 0.5 && x < L * 0.6
              ? tn(IVORY, 5)
              : x < L * 0.75
                ? tn(STAR, 2)
                : tn(ACCENT, 3),
          );
      }
    }
    b.rect(67, 1, 3, 3, frame ? tn(ALERT, 2) : tn(AMBER, 2));
  } else b.rect(67, 1, 3, 3, tn(ALERT, 1));
  if (facing === -1) {
    const o = new PixelBuffer(w, h);
    o.blit(b, 0, 0, true);
    b = o;
  }
  const label = 'TUG 4';
  const lw = stencilWidth(label, 2);
  const mid = facing === 1 ? 92 : w - 1 - 92;
  stencil(b, label, mid - (lw >> 1), 40, OUTLINE, 2);
  return b;
}
