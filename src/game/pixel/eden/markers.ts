/**
 * P4: what stands or flies over the war table: the beacons (battle pending, the next story mission, a counterattack
 * warning, the Foundry's launch flare, a salvage find) in the MODEL frame, the squad and the Aegis strike force on
 * their holo discs (MARKER, 32 x 40, disc centred on (16, 31)), and the craft (SHUTTLE, 36 x 40, shadow on (18,
 * 33)): the Ember's shuttle, the dropship and the Aegis drop pods. Light columns are drawn as broken emissive
 * stripes (no alpha). DOM-free.
 */
import { PixelBuffer } from '../buffer';
import { Sketch, ink, type Rows } from '../icons/ink';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  EMBER,
  FLASH,
  GOLD,
  GUN,
  HULL,
  LAMP,
  OLIVE_PLATE,
  ORANGE,
  OUTLINE,
  PEARL,
  RED,
  SHADOW,
  SUIT,
  TEAL,
  VIOLET,
  VISOR,
  type Ramp,
} from '../palette';
import type { Prim } from '../rig';
import { AF, SQ, planDisc, planRing, tn } from './inks';
import { PLATE } from '../ember/side';
import { box, cap, ell, place, renderModel, strut } from './sculpt';

const M = AF.model;
const K = AF.marker;

/** A light column from the ground up `h` px: a bright core and broken side stripes that thin out upward. */
function column(b: PixelBuffer, x: number, y0: number, h: number, ramp: Ramp): void {
  for (let i = 0; i < h; i++) {
    const y = y0 - i;
    const k = i / h;
    if (i % 2 === 0 || k < 0.5) b.set(x, y, tn(ramp, ramp.length - 1 - (k > 0.7 ? 1 : 0)));
    if (k < 0.75 && (i + 1) % 3 !== 0) {
      b.set(x - 1, y, tn(ramp, 1));
      b.set(x + 1, y, tn(ramp, 1));
    }
  }
}

/** A ground ring of two tones, a little dashed on its back half. */
function groundRing(b: PixelBuffer, cx: number, cy: number, r: number, ramp: Ramp): void {
  planRing(b, cx, cy, r, r, (a) =>
    Math.sin(a) < -0.2 && Math.floor(a * 6) % 2 ? null : tn(ramp, 2),
  );
  planRing(b, cx, cy, r - 1.5, r - 1.5, tn(ramp, 1));
}

function badge(rows: Rows, legend: Record<string, Ramp | number>): PixelBuffer {
  return ink(new Sketch(rows[0]!.length, rows.length).put(rows), { legend });
}

const DIAMOND: Rows = [
  '....a....',
  '...aaa...',
  '..aa#aa..',
  '.aaa#aaa.',
  'aaaa#aaaa',
  '.aaaaaaa.',
  '..aa#aa..',
  '...aaa...',
  '....a....',
];
const TRIANGLE: Rows = [
  '....a....',
  '...aaa...',
  '...a#a...',
  '..aa#aa..',
  '..aa#aa..',
  '.aaaaaaa.',
  '.aaa#aaa.',
  'aaaaaaaaa',
];
const STAR: Rows = [
  '....A....',
  '....a....',
  '...aaa...',
  '..aaaaa..',
  'Aaaaaaaaa',
  '..aaaaa..',
  '...aaa...',
  '....a....',
  '....A....',
];

/** A beacon: ground ring, light column and a badge riding on top. */
function beacon(ramp: Ramp, rows: Rows, ring = 12, height = 30): PixelBuffer {
  const b = new PixelBuffer(M.w, M.h);
  groundRing(b, M.ax, M.ay, ring, ramp);
  column(b, M.ax, M.ay - 1, height, ramp);
  const bd = badge(rows, { a: ramp });
  b.blit(bd, M.ax - Math.floor(bd.w / 2), M.ay - height - bd.h + 2);
  return b;
}

export const battleBeacon = (): PixelBuffer => beacon(AMBER, DIAMOND);
export const storyBeacon = (): PixelBuffer =>
  beacon([GOLD[1], GOLD[2], LAMP[1], LAMP[2], LAMP[3]] as Ramp, STAR);

export function attackWarning(): PixelBuffer {
  const b = beacon(ALERT, TRIANGLE, 13, 26);
  // four chevrons on the ring, closing in
  const chev: Rows = ['a...a', '.a.a.', '..a..'];
  const c = badge(chev, { a: ALERT });
  const up = badge([...chev].reverse(), { a: ALERT });
  const side: Rows = ['a..', '.a.', '..a', '.a.', 'a..'];
  const l = badge(side, { a: ALERT });
  const r = badge(
    side.map((s) => [...s].reverse().join('')),
    { a: ALERT },
  );
  b.blit(c, M.ax - 3, M.ay - 15 * SQ - 3);
  b.blit(up, M.ax - 3, M.ay + 15 * SQ - 1);
  b.blit(l, M.ax - 18, M.ay - 3);
  b.blit(r, M.ax + 15, M.ay - 3);
  return b;
}

/** The Foundry's launch flare: a red-violet column bursting at the top. */
export function aegisLaunch(): PixelBuffer {
  const b = new PixelBuffer(M.w, M.h);
  const top = M.ay - 40;
  for (let y = M.ay - 6; y > top; y--) {
    const k = (M.ay - 6 - y) / 34;
    b.set(M.ax, y, tn(EMBER, k < 0.6 ? 4 : 3));
    if (y % 2 === 0) {
      b.set(M.ax - 1, y, tn(VIOLET, 4));
      b.set(M.ax + 1, y, tn(EMBER, 2));
    }
  }
  // the burst
  const burst: Rows = ['..v.v..', 'v.eee.v', '.eEEEe.', 'veEEEev', '.eEEEe.', 'v.eee.v', '..v.v..'];
  const bd = ink(new Sketch(7, 7).put(burst), { legend: { e: EMBER, v: VIOLET }, outline: false });
  b.blit(bd, M.ax - 3, top - 5);
  return b;
}

export function salvagePickup(): PixelBuffer {
  const b = new PixelBuffer(M.w, M.h);
  groundRing(b, M.ax, M.ay, 8, TEAL);
  column(b, M.ax, M.ay - 1, 18, TEAL);
  const shard: Rows = ['..P..', '.pPp.', '.ppp.', 'ppPpp', '.ppp.', '.ppp.', '..p..'];
  const s = ink(new Sketch(5, 7).put(shard), { legend: { p: PEARL } });
  b.blit(s, M.ax - 2, M.ay - 28);
  for (const [dx, dy] of [
    [-6, -24],
    [6, -20],
    [-4, -14],
    [5, -30],
  ] as const) {
    b.set(M.ax + dx, M.ay + dy, tn(TEAL, 4));
    b.set(M.ax + dx, M.ay + dy - 1, tn(TEAL, 3));
  }
  return b;
}

// --- the squad and the strike force on their discs -----------------------------------------------------------------
function holoDisc(b: PixelBuffer, rim: Ramp, fill: number): void {
  planDisc(b, K.ax, K.ay, 12, 12, (_x, _y, k) =>
    k > 0.8 ? tn(rim, 3) : k > 0.62 ? tn(rim, 1) : fill,
  );
  planRing(b, K.ax, K.ay, 12.6, 12.6, OUTLINE);
}

const TROOPER: Rows = ['.s.', 'sCs', 'bbb', 'kbk', 'k.k'];

export function squadMarker(): PixelBuffer {
  const b = new PixelBuffer(K.w, K.h);
  holoDisc(b, ACCENT, tn(ACCENT, 0));
  // the mast beacon at the back
  for (let y = K.ay - 8; y > K.ay - 26; y--) b.set(K.ax + 7, y, tn(ARMOR, 3));
  b.set(K.ax + 7, K.ay - 27, tn(ACCENT, 4));
  b.set(K.ax + 7, K.ay - 28, tn(VISOR, 4));
  b.set(K.ax + 6, K.ay - 27, tn(ACCENT, 3));
  b.set(K.ax + 8, K.ay - 27, tn(ACCENT, 3));
  // four tiny UTSC troopers, back pair then front pair
  const sk = new Sketch(20, 9);
  sk.put(TROOPER, 3, 0).put(TROOPER, 11, 0);
  sk.put(TROOPER, 0, 4).put(TROOPER, 7, 4).put(TROOPER, 14, 4);
  const t = ink(sk, { legend: { s: ARMOR, c: VISOR, b: ACCENT, k: SUIT } });
  b.blit(t, K.ax - 10, K.ay - 11);
  return b;
}

export function aegisForce(): PixelBuffer {
  const b = new PixelBuffer(K.w, K.h);
  holoDisc(b, RED, tn(VIOLET, 0));
  // two opened drop pods
  const pod: Rows = ['.p..p.', 'pp..pp', 'pp..pp', 'pptttpp', '.ppppp.'].map((r) =>
    r.padEnd(7, '.'),
  );
  const p = ink(new Sketch(7, 5).put(pod), { legend: { p: PEARL, t: TEAL } });
  b.blit(p, K.ax - 11, K.ay - 7);
  b.blit(p, K.ax + 3, K.ay - 4);
  // three hovering drones
  const drone: Rows = ['.ppp.', 'pptpp', '.vvv.'];
  const d = ink(new Sketch(5, 3).put(drone), { legend: { p: PEARL, t: TEAL, v: VIOLET } });
  for (const [dx, dy] of [
    [-9, -20],
    [1, -25],
    [8, -17],
  ] as const) {
    b.blit(d, K.ax + dx, K.ay + dy);
    b.set(K.ax + dx + 2, K.ay + dy + 5, SHADOW);
  }
  return b;
}

// --- craft -------------------------------------------------------------------------------------------------------
const S = AF.shuttle;

function hull(len: number, body: Ramp, stripe: Ramp, name: string): Prim[] {
  return [
    strut([-len, 0, 0], [len * 0.7, 0, 0], 3, body, `${name}.hull`, { rim: true }),
    ell([len * 0.75, 0, 0.6], [3.6, 2.6, 2.4], body, `${name}.nose`, { rim: true }),
    ell([len * 0.82, 0, 1.6], [2, 1.8, 1.2], VISOR, `${name}.glass`, { glow: 2 }),
    box([0, 0, -0.2], [len * 0.5, 3.2, 0.6], stripe, `${name}.stripe`, { round: 0.4 }),
    box([-len * 0.2, 0, 0], [3.4, 9, 0.5], HULL, `${name}.wing`, { rim: true, round: 0.4 }),
    cap([-len - 1, 2, 0], 1.4, 1, GUN, `${name}.eng1`),
    cap([-len - 1, -2, 0], 1.4, 1, GUN, `${name}.eng2`),
  ];
}

export function shuttleCraft(): PixelBuffer {
  // the Ember's shuttle in the flagship's gunmetal and hazard orange (P7)
  const ps = hull(8, PLATE, ORANGE, 'shut');
  ps.push(box([-9, 0, 3], [2, 0.4, 2.4], PLATE, 'shut.fin', { rim: true }));
  ps.push(ell([-10.4, 0, 0], [0.8, 1.6, 1], FLASH, 'shut.burn', { glow: 2 }));
  return renderModel(place(ps, -0.5), {
    frame: S,
    shadow: [9, 6],
    lift: 13,
    yaw: 0,
  });
}

/**
 * The second shuttle (M4f): a settler hauler, nothing like the first. A slab-sided olive cargo box slung between two
 * tail booms, a high wing with a rotor pod at each tip, a gold stripe and a loading ramp; its nose points the other way.
 */
export function secondShuttleCraft(): PixelBuffer {
  const ps: Prim[] = [
    box([0, 0, 0], [7, 4, 3], OLIVE_PLATE, 'haul.box', { rim: true, round: 0.8, bias: 1 }),
    box([-0.5, 0, 0.6], [5.6, 4.3, 0.6], GOLD, 'haul.stripe', { round: 0.2 }),
    ell([7.4, 0, 0.8], [3, 3, 2.4], OLIVE_PLATE, 'haul.nose', { rim: true, bias: 1 }),
    ell([8.6, 0, 1.8], [2, 2.2, 1.2], VISOR, 'haul.glass', { glow: 2 }),
    box([1, 0, 3.6], [2, 12, 0.6], HULL, 'haul.wing', { rim: true, round: 0.3 }),
    strut([-4, 4.4, 1.8], [-14, 4.4, 2.4], 1, PLATE, 'haul.boom1', { rim: true }),
    strut([-4, -4.4, 1.8], [-14, -4.4, 2.4], 1, PLATE, 'haul.boom2', { rim: true }),
    box([-14, 0, 4.2], [1.3, 6, 0.5], GOLD, 'haul.tail', { rim: true, round: 0.3 }),
  ];
  for (const y of [-12, 12]) {
    ps.push(cap([1, y, 3], 2.2, 1.6, GUN, `haul.pod${y}`, { rim: true }));
    ps.push(ell([1, y, 0.4], [1.3, 1.3, 1], FLASH, `haul.burn${y}`, { glow: 2 }));
  }
  return renderModel(place(ps, Math.PI + 0.45), {
    frame: S,
    shadow: [10, 7],
    lift: 13,
    yaw: 0,
  });
}

/**
 * Covering fire (M4c), over the shuttle marker: Point Defense tracers streaking down past the craft from the ship
 * above and flak bursts on its pursuers behind it. Two frames (alternate ~120 ms) while a run flies with it.
 */
export function coveringFire(frame: number): PixelBuffer {
  const b = new PixelBuffer(S.w, S.h);
  const f = frame % 2;
  // tracer streaks: dashes along three diagonals, shifted each frame
  for (const [x0, len] of [
    [2, 22],
    [12, 26],
    [24, 16],
  ] as const)
    for (let i = 0; i < len; i++) {
      if ((i + f * 3) % 6 > 2) continue;
      b.set(x0 + Math.round(i * 0.45), i, (i + f * 3) % 6 === 0 ? tn(FLASH, 3) : tn(AMBER, 1));
    }
  // flak bursts behind the craft: a flash and a fireball, swapping each frame
  const bursts: [number, number][] = [
    [7, 8],
    [29, 6],
  ];
  bursts.forEach(([x, y], i) => {
    if ((i + f) % 2 === 0) {
      b.rect(x - 1, y - 1, 3, 3, tn(FLASH, 3));
      for (const [dx, dy] of [
        [0, -2],
        [0, 2],
        [-2, 0],
        [2, 0],
      ] as const)
        b.set(x + dx, y + dy, tn(FLASH, 2));
    } else {
      b.rect(x - 2, y - 1, 5, 3, tn(EMBER, 3));
      b.rect(x - 1, y - 2, 3, 5, tn(EMBER, 3));
      b.set(x, y, tn(FLASH, 3));
      b.set(x + 2, y - 2, tn(SUIT, 2));
      b.set(x - 2, y + 2, tn(SUIT, 2));
    }
  });
  return b;
}

export function dropshipCraft(): PixelBuffer {
  const ps = hull(10, ARMOR, ACCENT, 'drop');
  ps.push(box([-10, 2.6, 3.4], [2, 0.4, 2.8], ARMOR, 'drop.fin1', { rim: true }));
  ps.push(box([-10, -2.6, 3.4], [2, 0.4, 2.8], ARMOR, 'drop.fin2', { rim: true }));
  ps.push(box([0, 0, -2.6], [4, 2.4, 1.2], GUN, 'drop.bay'));
  ps.push(ell([2, 0, 3.4], [0.9, 0.9, 0.9], ACCENT, 'drop.beacon', { glow: 4 }));
  // nose to the front-left, the other way round from the shuttle
  return renderModel(place(ps, Math.PI + 0.55), { frame: S, shadow: [11, 6], lift: 12, yaw: 0 });
}

export function aegisInbound(): PixelBuffer {
  const b = new PixelBuffer(S.w, S.h);
  const pods: [number, number][] = [
    [S.ax - 8, S.ay - 14],
    [S.ax + 3, S.ay - 22],
    [S.ax + 10, S.ay - 10],
  ];
  const pod: Rows = ['.pp.', 'pPpp', 'ptpp', 'pppp', '.vv.'];
  const p = ink(new Sketch(4, 5).put(pod), { legend: { p: PEARL, t: TEAL, v: VIOLET } });
  for (const [x, y] of pods) {
    // the red-hot trail behind (above) the pod
    for (let i = 1; i < 12; i++) {
      const yy = y - i;
      if (yy < 0) break;
      b.set(x + 1, yy, tn(EMBER, i < 4 ? 4 : i < 8 ? 3 : 2));
      if (i < 6) b.set(x + 2, yy, tn(EMBER, 3));
    }
    b.blit(p, x, y);
  }
  // the target ring on the ground
  planRing(b, S.ax, S.ay, 9, 9, (a) => (Math.floor(a * 4) % 2 ? tn(ALERT, 2) : null));
  return b;
}
