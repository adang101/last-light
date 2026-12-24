/**
 * P4: the Eden contract's pieces that are not on the board: the briefing mini-map's pod glyphs (16 x 16), the
 * shuttle strip and bay icons (run orders, upgrades, the lock) and the Alert tier glyphs (24 x 24), the
 * interception cards (144 x 80) and the holo table under the map (800 x 550). Icons are drawn in the P3 ink kit
 * (src/game/pixel/icons/ink.ts) so they share its light and outline. DOM-free.
 */
import type { RunOrder, ShuttleUpgradeId } from '../../../shared/colony/types';
import type { AlertTierGlyph, InterceptOutcome, PodMark } from '../../eden/art';
import { PixelBuffer } from '../buffer';
import { undyingFlame } from '../ember/marks';
import { Sketch, ink, type Rows } from '../icons/ink';
import {
  GOLD,
  GREEN,
  OLIVE_PLATE,
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  EMBER,
  FLASH,
  GUN,
  HULL,
  IVORY,
  ORANGE,
  OUTLINE,
  PAINT,
  PEARL,
  PLANET,
  ROCK,
  SCREEN,
  SPACE,
  STAR,
  TEAL,
  VIOLET,
  VISOR,
  type Ramp,
} from '../palette';
import { AF, hash, rng, tn } from './inks';

// --- briefing pods ----------------------------------------------------------------------------------------------
export function podGlyph(mark: PodMark): PixelBuffer {
  const sk = new Sketch(16, 16);
  if (mark === 'known') {
    sk.put(
      [
        '.......r.......',
        '......rrr......',
        '.....rrrrr.....',
        '....rrrRrrr....',
        '...rrrRRRrrr...',
        '..rrrrRRRrrrr..',
        '.rrrrrrRrrrrrr.',
        '..rrrrrrrrrrr..',
        '...rrrrrrrrr...',
        '....rrrrrrr....',
        '.....rrrrr.....',
        '......rrr......',
        '.......r.......',
      ],
      0,
      1,
    );
  } else {
    sk.ring(7.5, 7.5, 6, 'r', (a) => Math.floor(((a + Math.PI) * 6) / Math.PI) % 2 === 1);
    sk.put(['.rrr.', 'r...r', '...r.', '..r..', '.....', '..r..'], 6, 5);
  }
  return ink(sk, { legend: { r: ALERT } });
}

// --- icons ---------------------------------------------------------------------------------------------------------
const SHUTTLE_ROWS: Rows = [
  '......ss......',
  '.....ssss.....',
  '....sscCss....',
  '...ssscCsss...',
  'oo.sssssssss.oo',
  'ssssssssssssss',
  '.sssoooooosss.',
  '..ss......ss..',
].map((r) => r.padEnd(15, '.'));

function icon(
  paint: (sk: Sketch) => void,
  legend: Record<string, Ramp | number> = {},
): PixelBuffer {
  const sk = new Sketch(AF.icon.w, AF.icon.h);
  paint(sk);
  return ink(sk, { legend: { s: PAINT, o: ORANGE, ...legend } });
}

const RUN_ORDER: Readonly<Record<RunOrder, () => PixelBuffer>> = {
  standard: () =>
    icon(
      (sk) => {
        sk.put(SHUTTLE_ROWS, 4, 6);
        for (let x = 2; x < 22; x += 3) sk.set(x, 18, 'b');
      },
      { b: ACCENT },
    ),
  burn: () =>
    icon(
      (sk) => {
        sk.put(SHUTTLE_ROWS, 7, 5);
        sk.put(
          ['..ff', 'fFFf', 'FFFF', 'fFFf', '..ff'].map((r) => r),
          2,
          13,
        );
        sk.line(1, 12, 6, 12, 'f').line(0, 15, 5, 15, 'f');
      },
      { f: FLASH },
    ),
  chaff: () =>
    icon(
      (sk) => {
        sk.put(SHUTTLE_ROWS, 4, 3);
        const r = rng(5);
        for (let i = 0; i < 16; i++)
          sk.set(2 + Math.floor(r() * 20), 13 + Math.floor(r() * 9), r() < 0.5 ? 'W' : 'w');
      },
      { w: IVORY },
    ),
  // Covering fire (M4c): the shuttle diving under the ship's guns, tracers streaking past it, flak bursts behind
  covering: () =>
    icon(
      (sk) => {
        sk.line(1, 2, 9, 20, 'f').line(7, 0, 15, 16, 'f').line(14, 0, 22, 12, 'f');
        for (const [x, y] of [
          [3, 4],
          [17, 3],
        ] as const)
          sk.put(['m.m.m', '.mMm.', 'mMFMm', '.mMm.', 'm.m.m'], x, y);
        sk.put(SHUTTLE_ROWS, 7, 13);
      },
      { f: FLASH, m: AMBER },
    ),
};

const UPGRADE: Readonly<Record<ShuttleUpgradeId, () => PixelBuffer>> = {
  armor_plating: () =>
    icon(
      (sk) => {
        sk.put(
          [
            '..gggggggggggg..',
            '.gsssssssssssssg',
            'gssSSSSSSSSSSssg',
            'gssssssssssssssg',
            'gssssssssssssssg',
            'gggggggggggggggg',
            '.gssssssssssssg.',
            '.gsSSSSSSSSSSsg.',
            '.gssssssssssssg.',
            '..gggggggggggg..',
            '...gssssssssg...',
            '...gssssssssg...',
            '....gggggggg....',
          ],
          4,
          5,
        );
      },
      { s: ARMOR, g: GUN },
    ),
  countermeasure_pods: () =>
    icon(
      (sk) => {
        sk.put(['.gggggg.', 'gssssssg', 'gsSSSSsg', 'gssssssg', '.gggggg.'], 3, 4);
        sk.put(['.gggggg.', 'gssssssg', 'gsSSSSsg', 'gssssssg', '.gggggg.'], 3, 11);
        for (const [x, y] of [
          [14, 5],
          [17, 8],
          [15, 12],
          [19, 13],
          [16, 17],
          [20, 19],
        ] as const)
          sk.set(x, y, 'F').set(x - 1, y, 'f');
      },
      { s: ARMOR, g: GUN, f: FLASH },
    ),
  tail_turret: () =>
    icon(
      (sk) => {
        sk.disc(9, 13, 5.5, 's');
        sk.rect(4, 13, 11, 5, 's');
        sk.line(12, 10, 21, 5, 'g').line(12, 11, 21, 6, 'g').line(12, 13, 21, 9, 'g');
        sk.set(10, 11, 'A');
      },
      { s: ARMOR, g: GUN, a: AMBER },
    ),
  escort_drone: () =>
    icon(
      (sk) => {
        sk.put(
          [
            'gg..........gg',
            'gggg......gggg',
            '..ggssssssgg..',
            '...ssssssss...',
            '..sssCCCCsss..',
            '...ssssssss...',
            '....ssssss....',
            '.....b..b.....',
          ],
          5,
          7,
        );
      },
      { s: ARMOR, g: GUN, c: VISOR, b: ACCENT },
    ),
  baffled_hull: () =>
    icon(
      (sk) => {
        sk.put(SHUTTLE_ROWS, 1, 8);
        for (const r of [3, 5])
          for (let a = -0.8; a <= 0.8; a += 0.2) {
            const x = Math.round(16 + Math.cos(a) * r);
            const y = Math.round(12 + Math.sin(a) * r);
            sk.set(x + 2, y, 'c');
          }
        sk.line(17, 6, 23, 18, 'r');
      },
      { c: SCREEN, r: ALERT },
    ),
  // M4f: the hauler from above, two rotor pods, twin booms and a gold tail, with a plus: one more shuttle
  second_shuttle: () =>
    icon(
      (sk) => {
        sk.put(
          [
            '........cc........',
            '.......iCCi.......',
            '..g...iiiiii...g..',
            '.ggg..iiiiii..ggg.',
            '.gFgssiiiiiissgFg.',
            '.gFgssyyyyyyssgFg.',
            '.ggg..iiiiii..ggg.',
            '..g...iiiiii...g..',
            '......s....s......',
            '......s....s......',
            '......s....s......',
            '.....yyyyyyyy.....',
          ],
          1,
          3,
        );
        sk.put(['..e..', '..e..', 'eeeee', '..e..', '..e..'], 18, 17);
      },
      { i: OLIVE_PLATE, y: GOLD, g: GUN, s: ARMOR, c: VISOR, f: FLASH, e: GREEN },
    ),
};

export const runOrderIcon = (o: RunOrder): PixelBuffer => RUN_ORDER[o]();
export const upgradeIcon = (u: ShuttleUpgradeId): PixelBuffer => UPGRADE[u]();

export function lockIcon(): PixelBuffer {
  return icon(
    (sk) => {
      sk.put(['..kkk..', '.k...k.', '.k...k.', 'mmmmmmm', 'mmmMmmm', 'mmm#mmm', 'mmmmmmm'], 15, 15);
    },
    { k: ROCK, m: AMBER },
  );
}

/** Alert tiers: an Aegis eye opening tier by tier inside a hex, with that many pips under it (the AEGIS_INK hues). */
const TIER_RAMP: readonly Ramp[] = [
  TEAL,
  [ARMOR[1], ARMOR[2], ARMOR[3], ARMOR[4], ARMOR[5]] as Ramp,
  VIOLET,
  ORANGE,
  ALERT,
];
export function alertTierIcon(tier: AlertTierGlyph): PixelBuffer {
  const sk = new Sketch(24, 24);
  // the hex frame
  const hex: [number, number][] = [
    [12, 1],
    [21, 6],
    [21, 15],
    [12, 20],
    [3, 15],
    [3, 6],
  ];
  for (let i = 0; i < 6; i++) {
    const [x0, y0] = hex[i] as [number, number];
    const [x1, y1] = hex[(i + 1) % 6] as [number, number];
    sk.line(x0, y0, x1, y1, 'a');
  }
  // the eye: lids open wider per tier
  const open = [0.5, 1.5, 2.5, 3.5, 4.5][tier - 1] as number;
  for (let x = 6; x <= 18; x++) {
    const k = 1 - ((x - 12) / 6.5) ** 2;
    const h = Math.round(open * k);
    sk.set(x, 10 - h, 'p').set(x, 10 + h, 'p');
    for (let y = 10 - h + 1; y < 10 + h; y++) sk.set(x, y, 'v');
  }
  if (tier >= 2) sk.disc(12, 10, Math.min(2.2, open * 0.6), 'A');
  else sk.line(8, 10, 16, 10, 'A');
  for (let i = 0; i < tier; i++) sk.set(12 - (tier - 1) + i * 2, 22, 'A');
  return ink(sk, { accent: TIER_RAMP[tier - 1] as Ramp, legend: { p: PEARL, v: VIOLET } });
}

// --- interception cards --------------------------------------------------------------------------------------------
const C = AF.card;

function spaceScene(seed: number): PixelBuffer {
  const b = new PixelBuffer(C.w, C.h);
  const r = rng(seed);
  for (let y = 0; y < C.h; y++)
    for (let x = 0; x < C.w; x++) b.set(x, y, tn(SPACE, y < 30 ? 0 : y < 50 ? 1 : 2));
  for (let i = 0; i < 60; i++)
    b.set(Math.floor(r() * C.w), Math.floor(r() * 50), tn(STAR, r() < 0.2 ? 2 : r() < 0.6 ? 1 : 0));
  // Eden's limb: a big arc across the bottom, an atmosphere line on it
  const cx = C.w * 0.55;
  const cy = C.h + 150;
  const rad = 180;
  for (let y = 0; y < C.h; y++)
    for (let x = 0; x < C.w; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > rad + 1.5) continue;
      if (d > rad) {
        b.set(x, y, tn(SCREEN, 2));
        continue;
      }
      const lit = x < cx - 20;
      const n = hash(x >> 2, y >> 1, seed);
      let t = d > rad - 2 ? 3 : lit ? (n < 0.5 ? 2 : 3) : n < 0.6 ? 1 : 2;
      if (x > C.w * 0.8) t = Math.max(0, t - 1);
      b.set(x, y, tn(PLANET, t));
    }
  return b;
}

const SHUTTLE_SIDE: Rows = [
  '......cc...........',
  '....ssCcssss.......',
  '..sssssssssssss....',
  'ssssooooooooossss..',
  '.ssssssssssssssssss',
  '...gg.......gg.....',
];
const DRONE: Rows = ['..pp..', '.pppp.', 'pptppp', '.vvvv.'];

function stamp(
  b: PixelBuffer,
  rows: Rows,
  x: number,
  y: number,
  legend: Record<string, Ramp | number>,
): void {
  const sk = new Sketch(rows[0]!.length, rows.length).put(rows);
  b.blit(ink(sk, { legend }), x, y);
}

const CRAFT = { s: PAINT, o: ORANGE, c: VISOR, g: GUN };
const DRONE_INK = { p: PEARL, t: TEAL, v: VIOLET };

export function interceptCard(o: InterceptOutcome): PixelBuffer {
  const b = spaceScene(o === 'evaded' ? 3 : o === 'damaged' ? 5 : 7);
  const drones: [number, number][] = [
    [18, 10],
    [32, 24],
    [104, 14],
    [118, 30],
  ];
  for (const [x, y] of drones) stamp(b, DRONE, x, y, DRONE_INK);
  if (o === 'evaded') {
    // chaff behind, the shuttle climbing clear with its burn
    const r = rng(11);
    for (let i = 0; i < 30; i++)
      b.set(30 + Math.floor(r() * 36), 30 + Math.floor(r() * 20), tn(IVORY, r() < 0.5 ? 5 : 3));
    for (let x = 58; x < 70; x++) b.set(x, 40 + ((x - 58) >> 2), tn(FLASH, x > 64 ? 3 : 2));
    stamp(b, SHUTTLE_SIDE, 70, 30, CRAFT);
    // a teal bolt that missed
    for (let i = 0; i < 18; i++) b.set(40 + i * 3, 12 + i, tn(TEAL, 3));
  } else if (o === 'damaged') {
    stamp(b, SHUTTLE_SIDE, 62, 34, CRAFT);
    // smoke trailing back, a scorch on the hull
    for (let i = 0; i < 40; i++) {
      const x = 60 - i;
      const y = 38 + Math.round(Math.sin(i * 0.4) * 2) + (i >> 3);
      b.set(x, y, tn(ROCK, i < 10 ? 3 : 2));
      if (i % 3 === 0) b.set(x, y - 1, tn(ROCK, 1));
    }
    b.set(70, 37, tn(EMBER, 4));
    b.set(71, 37, tn(EMBER, 3));
    for (let i = 0; i < 14; i++) b.set(100 - i * 2, 18 + i, tn(TEAL, 3));
  } else {
    // falling, nose down, in flames
    const sk = new Sketch(SHUTTLE_SIDE[0]!.length, SHUTTLE_SIDE.length).put(SHUTTLE_SIDE);
    const s = ink(sk, { legend: CRAFT });
    // rotate 90 degrees: nose down
    const rot = new PixelBuffer(s.h, s.w);
    for (let y = 0; y < s.h; y++)
      for (let x = 0; x < s.w; x++) rot.set(s.h - 1 - y, x, s.get(x, y));
    b.blit(rot, 80, 40);
    for (let i = 0; i < 26; i++) {
      const y = 40 - i;
      b.set(82 + ((i >> 2) % 2), y, tn(i < 8 ? FLASH : EMBER, i < 8 ? 3 : 2));
      b.set(84, y - 1, tn(ROCK, 2));
    }
    for (let i = 0; i < 16; i++) b.set(60 + i * 2, 4 + i * 2, tn(TEAL, 3));
  }
  // a thin UI frame
  for (let x = 0; x < C.w; x++) {
    b.set(x, 0, tn(HULL, 3));
    b.set(x, C.h - 1, OUTLINE);
  }
  for (let y = 0; y < C.h; y++) {
    b.set(0, y, tn(HULL, 3));
    b.set(C.w - 1, y, OUTLINE);
  }
  return b;
}

// --- the holo table -----------------------------------------------------------------------------------------------
export function tableBackdrop(): PixelBuffer {
  const B = AF.backdrop;
  const b = new PixelBuffer(B.w, B.h);
  for (let y = 0; y < B.h; y++)
    for (let x = 0; x < B.w; x++) {
      // the projector's pool of light: three hard bands round the centre
      const d = Math.hypot((x - B.ax) / B.w, (y - B.ay) / B.h);
      let c = d < 0.3 ? tn(HULL, 1) : tn(SPACE, 2);
      // a fine grid of holo lines and brighter crossings
      const gx = (x - B.ax) % 24 === 0;
      const gy = (y - B.ay) % 18 === 0;
      if (gx && gy) c = tn(SCREEN, d < 0.36 ? 1 : 0);
      else if ((gx && y % 2 === 0) || (gy && x % 2 === 0))
        c = d < 0.5 ? tn(SCREEN, 0) : tn(HULL, 1);
      b.set(x, y, c);
    }
  // the UTSC's Undying Flame projected faintly on the table's frame (P7), bottom right, in the holo's tones
  const mark = new PixelBuffer(41, 41);
  undyingFlame(mark, 0, 0, 41, {
    ring: tn(SCREEN, 1),
    blade: tn(SCREEN, 2),
    bladeDark: tn(SCREEN, 1),
  });
  b.blit(mark, B.w - 64, B.h - 62);
  return b;
}
