/**
 * M4e: the ground war on the war table (art px, the AF frames; the contract keys in src/game/eden/art.ts):
 *
 *   pylonModel()        MODEL. The Aegis pylon (feature `pylon`): a pearl-violet obelisk on a hex foot, three blade
 *                       fins, a red-violet crystal burning at its tip and a violet field ring round its foot (what
 *                       the zone hangs on; destroy it and the zone thins).
 *   foundryRuin()       MODEL. A destroyed Foundry (its zone cleared): the carapace split open and cold, ribs broken
 *                       and fallen, the core a dead ember pit, smoke still rising.
 *   orbitalStrike(f)    MODEL on the marker layer. The Dawnbreaker firing on a hex, ORBITAL_FRAMES played once:
 *                       the targeting ring locks, the beam falls, the strike blooms, the scorch smokes.
 *   cinderDrop(f)       MODEL on the marker layer. Cinder reinforcements coming down on a hex, CINDER_DROP_FRAMES
 *                       played once: the landing ring, a burning pod streaking in, the impact flash, the pod open.
 */
import { PixelBuffer } from '../buffer';
import {
  ALERT,
  ARMOR,
  CHARCOAL,
  EMBER,
  FLASH,
  GLASS,
  GOLD,
  ORANGE,
  OUTLINE,
  PEARL,
  ROCK,
  RUST,
  SOIL,
  VIOLET,
  type Ramp,
} from '../palette';
import type { Prim } from '../rig';
import { AF, SQ, hash, planDisc, planRing, tn } from './inks';
import { box, ell, place, renderModel, strut } from './sculpt';

const M = AF.model;
export const ORBITAL_FRAMES = 4;
export const CINDER_DROP_FRAMES = 4;

/** The Cinders' scorch (soldier.ts SCORCH). */
const SCORCH: Ramp = [
  CHARCOAL[0] as number,
  CHARCOAL[1] as number,
  RUST[1] as number,
  RUST[2] as number,
  RUST[3] as number,
];

const wrap = (f: number, n: number): number => ((f % n) + n) % n;

/** The Aegis pylon. */
export function pylonModel(): PixelBuffer {
  const ps: Prim[] = [
    ell([0, 0, 0.6], [10, 9, 1.6], GLASS, 'pyl.foot', { rim: true }),
    box([0, 0, 2.4], [5, 5, 1.4], PEARL, 'pyl.plinth', { rim: true, round: 1 }),
    box([0, 0, 11], [2.8, 2.8, 8], PEARL, 'pyl.shaft', { rim: true, round: 0.8 }),
    box([0, 0, 21], [1.6, 1.6, 3], PEARL, 'pyl.neck', { rim: true, round: 0.6 }),
    ell([0, 0, 27.5], [2.4, 2.4, 4], VIOLET, 'pyl.crystal', { glow: 3 }),
    ell([0, 1.8, 27.5], [1.2, 1.2, 1.8], ALERT, 'pyl.heart', { glow: 4 }),
    box([0, 2.7, 11], [0.4, 0.2, 6], VIOLET, 'pyl.seam', { glow: 3, round: 0 }),
  ];
  for (let i = 0; i < 3; i++)
    ps.push(
      ...place(
        [strut([5.5, 0, 2.5], [2.4, 0, 22], 1.2, VIOLET, `pyl.fin${i}`, { rim: true })],
        (i * 2 * Math.PI) / 3 + 0.4,
        [0, 0, 0],
      ),
    );
  return renderModel(ps, {
    shadow: [12, 9],
    under: (b) => {
      planRing(b, M.ax, M.ay, 15, 15, (a) => (Math.floor(a * 5) % 2 ? tn(VIOLET, 3) : null));
      planRing(b, M.ax, M.ay, 13.5, 13.5, tn(VIOLET, 1));
    },
  });
}

/** A destroyed Foundry. */
export function foundryRuin(): PixelBuffer {
  const ps: Prim[] = [
    ell([0, 0, 0.5], [15, 12, 2], GLASS, 'fr.base', { rim: true }),
    // the shell split in two halves leaning apart
    ...place([ell([0, 0, 2.6], [8, 4, 6], CHARCOAL, 'fr.shellL', { rim: true })], 0.5, [-3, -6, 0]),
    ...place(
      [ell([0, 0, 2.2], [7, 3.4, 5], CHARCOAL, 'fr.shellR', { rim: true })],
      -0.6,
      [5, 4, 0],
    ),
    ell([0, 0, 1.4], [4.6, 3.6, 1.4], EMBER, 'fr.pit', { glow: 2 }),
  ];
  // broken ribs: stumps standing, one fallen across the base
  for (let i = 0; i < 4; i++) {
    const a = -1.1 + i * 0.7;
    ps.push(
      ...place(
        [strut([0, 0, 1], [0, 0, 5 + (i % 2) * 3], 0.9, GLASS, `fr.rib${i}`, { rim: true })],
        a + Math.PI,
        [Math.sin(a) * 10, -Math.cos(a) * 8 - 1, 0],
      ),
    );
  }
  ps.push(strut([-9, 6, 1.4], [5, 9, 1], 0.8, GLASS, 'fr.fallen', { rim: true }));
  return renderModel(ps, {
    shadow: [16, 12],
    under: (b) =>
      planDisc(b, M.ax, M.ay, 18, 15, (x, y) => (hash(x, y, 31) < 0.3 ? tn(SOIL, 0) : null)),
    over: (b) => {
      // smoke rising from the pit, broken wisps
      for (let i = 0; i < 18; i++) {
        const y = M.ay - 8 - i;
        const x = M.ax + Math.round(Math.sin(i * 0.5) * 2 + i * 0.2);
        if (i % 3 !== 2) b.set(x, y, tn(ROCK, i > 10 ? 2 : 3));
        if (i % 4 === 0) b.set(x + 1, y, tn(ROCK, 2));
      }
    },
  });
}

/** A falling streak from the top of the frame to (x, y): a white-hot core and an ember sheath. */
function streak(
  b: PixelBuffer,
  x: number,
  y: number,
  len: number,
  w: number,
  core: Ramp,
  sheath: Ramp,
): void {
  for (let i = 0; i < len; i++) {
    const yy = y - i;
    if (yy < 0) break;
    const k = i / len;
    const hw = Math.max(0, Math.round(w * (1 - k * 0.6)));
    for (let dx = -hw - 1; dx <= hw + 1; dx++) {
      const edge = Math.abs(dx) > hw;
      if (edge && (i + dx) % 2) continue;
      b.set(x + dx, yy, edge ? tn(sheath, 2) : tn(core, k < 0.3 ? 4 : 3));
    }
  }
}

/** A ground burst: a plan disc in layers, hot centre out. */
function bloom(b: PixelBuffer, r: number, hot: number): void {
  planDisc(b, M.ax, M.ay, r, r, (x, y, k) => {
    if (k > 0.8 && hash(x, y, 5) < 0.4) return null;
    return k < 0.25 ? tn(FLASH, 3) : k < 0.55 ? tn(FLASH, hot) : tn(EMBER, k < 0.8 ? 3 : 2);
  });
}

/** The orbital strike on a hex, frame 0..ORBITAL_FRAMES-1. */
export function orbitalStrike(frame: number): PixelBuffer {
  const f = wrap(frame, ORBITAL_FRAMES);
  const b = new PixelBuffer(M.w, M.h);
  const ring = (r: number, c: number, dash: boolean) =>
    planRing(b, M.ax, M.ay, r, r, (a) => (dash && Math.floor(a * 4) % 2 ? null : c));
  if (f === 0) {
    // the targeting ring locks: gold brackets closing on the hex and a thin ranging line from the sky
    ring(18, tn(GOLD, 3), true);
    ring(10, tn(GOLD, 2), false);
    for (let y = 0; y < M.ay - 4; y += 3) b.set(M.ax, y, tn(GOLD, 3));
    for (const s of [-1, 1]) {
      b.hline(M.ax + s * 3, M.ax + s * 6, M.ay, tn(GOLD, 4));
    }
  } else if (f === 1) {
    // the beam falls: a gold-white lance to the ground, the ring flaring
    ring(16, tn(GOLD, 4), false);
    streak(b, M.ax, M.ay - 1, M.ay, 2, FLASH, GOLD);
    bloom(b, 6, 2);
  } else if (f === 2) {
    // the strike blooms: a wide flash, the beam thinning, debris flung out
    streak(b, M.ax, M.ay - 10, M.ay - 10, 1, FLASH, GOLD);
    bloom(b, 17, 3);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const r = 16 + (i % 3) * 3;
      b.set(
        Math.round(M.ax + Math.cos(a) * r),
        Math.round(M.ay + Math.sin(a) * r * SQ - 6),
        tn(EMBER, 3),
      );
    }
  } else {
    // the scorch: a black crater ring, embers, a column of smoke
    planDisc(b, M.ax, M.ay, 14, 14, (x, y, k) =>
      k > 0.6
        ? hash(x, y, 9) < 0.5
          ? tn(CHARCOAL, 0)
          : null
        : k < 0.12
          ? tn(EMBER, 2)
          : tn(CHARCOAL, 1),
    );
    for (let i = 0; i < 26; i++) {
      const y = M.ay - 4 - i;
      const w = 1 + Math.floor(i / 7);
      for (let dx = -w; dx <= w; dx++)
        if (hash(M.ax + dx, y, 13) < 0.7)
          b.set(M.ax + dx + Math.round(i * 0.15), y, tn(ROCK, i > 16 ? 2 : 3));
    }
  }
  return b;
}

/** The pod as it falls (a nose-down capsule, steel and its orange band), drawn with its glowing nose at (x, y). */
function fallingPod(b: PixelBuffer, x: number, y: number): void {
  const rows = [
    '.ooooo.',
    'osssss2',
    'osssss2',
    'osaaas2',
    'osssss2',
    '.osss2.',
    '..os2..',
    '...o...',
  ];
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i < 7; i++) {
      const ch = rows[j]![i];
      if (ch === '.') continue;
      const c =
        ch === 'o'
          ? OUTLINE
          : ch === 'a'
            ? tn(ORANGE, 3)
            : ch === '2'
              ? tn(ARMOR, 1)
              : tn(ARMOR, j < 2 ? 4 : 3);
      b.set(x - 3 + i, y - rows.length + 1 + j, c);
    }
  // the heat shield glowing at the nose
  b.hline(x - 1, x + 1, y - 1, tn(SCORCH, 4));
  b.set(x, y + 1, tn(FLASH, 3));
}

/** Cinder reinforcements coming down on a hex, frame 0..CINDER_DROP_FRAMES-1. */
export function cinderDrop(frame: number): PixelBuffer {
  const f = wrap(frame, CINDER_DROP_FRAMES);
  const b = new PixelBuffer(M.w, M.h);
  // the landing ring, ember orange, on every frame (brighter once landed)
  planRing(b, M.ax, M.ay, 15, 15, (a) =>
    Math.floor(a * 5) % 2 && f < 3 ? null : tn(EMBER, f >= 2 ? 3 : 2),
  );
  if (f === 0 || f === 1) {
    // the pod streaking in from the upper left, its burn trail behind it
    const t = f === 0 ? 0.35 : 0.8;
    const px = Math.round(M.ax - 20 + 20 * t);
    const py = Math.round(12 + (M.ay - 16) * t);
    for (let i = 1; i < 22; i++) {
      const x = px - Math.round(i * 0.9);
      const y = py - Math.round(i * 2);
      if (y < 0) break;
      const hot = i < 5 ? 3 : i < 11 ? 2 : 1;
      b.set(x, y, i < 5 ? tn(FLASH, 3) : tn(EMBER, hot + 1));
      b.set(x + 1, y, i < 7 ? tn(FLASH, 2) : tn(EMBER, hot));
      if (i < 14) b.set(x, y + 1, i < 5 ? tn(FLASH, 2) : tn(EMBER, hot));
      if (i % 2 === 0 && i < 16) b.set(x - 1, y, tn(EMBER, hot));
      if (i > 12 && i % 3 === 0) b.set(x + 1, y, tn(ROCK, 3));
    }
    fallingPod(b, px, py);
  } else if (f === 2) {
    // the impact: a flash and a dust ring
    bloom(b, 10, 2);
    planRing(b, M.ax, M.ay, 13, 13, tn(SOIL, 3));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.set(
        Math.round(M.ax + Math.cos(a) * 12),
        Math.round(M.ay + Math.sin(a) * 9 - 4),
        tn(SOIL, 4),
      );
    }
  } else {
    // the pod open, steaming, the petals out
    const ps: Prim[] = [
      ell([0, 0, 0.5], [6, 6, 1], CHARCOAL, 'cd.crater', {}),
      box([0, 0, 4], [2.6, 2.6, 4], ARMOR, 'cd.body', { rim: true, round: 1.2 }),
      box([0, 0, 1.4], [3.2, 3.2, 1.2], SCORCH, 'cd.shield', { rim: true, round: 0.8 }),
      box([0, 2.7, 5.5], [2, 0.3, 0.6], ORANGE, 'cd.band', { round: 0 }),
      ell([0, 0, 8.4], [1.4, 1.4, 1], EMBER, 'cd.vent', { glow: 2 }),
    ];
    for (let i = 0; i < 4; i++)
      ps.push(
        ...place(
          [box([4.4, 0, 1.2], [2.2, 1.8, 0.4], SCORCH, `cd.petal${i}`, { rim: true, round: 0.3 })],
          (i * Math.PI) / 2 + 0.4,
          [0, 0, 0],
        ),
      );
    const pod = renderModel(ps, { shadow: [6, 5] });
    b.blit(pod, 0, 0);
    for (let i = 0; i < 10; i++) b.set(M.ax + (i % 2), M.ay - 14 - i, tn(ROCK, i > 5 ? 2 : 3));
  }
  return b;
}
