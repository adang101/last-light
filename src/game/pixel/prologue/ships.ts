/**
 * P7: the prologue's ships for the plot strip (bible: Steadfast and the prologue's ships; Ship engagements), side-on
 * and small enough for a phone's strip (24 to ~130 art px), each readable by silhouette alone:
 *   UTSC      the sparring frigate and the defense fleet (cruiser, destroyer, corvette) in the Ember's language: split
 *             prows with a glowing gun mouth, a stepped tower leaning aft, an engine block taller than the hull,
 *             gunmetal plate with a lit belt and stencilled numbers. The frigate wears the training livery (an
 *             orange-and-white checker band and a drill-orange tower crown). Defense ships can show battle damage.
 *   the Pale  the harvest fleet: long bone-white spines with dorsal ribs and hooked arms, no lights and no glow but
 *             the pale chartreuse drain where they feed (a harvester and the smaller reapers).
 *   the Aegis the Vigil: a pearl lens-ship with violet fins and a teal eye (watching, charging, firing), and its
 *             swarms: clouds of tiny teal-eyed drones that thin with the contact's hull.
 *   the wing  the Kindling wing in flight, up to sixteen swarm sprites in a loose formation that thins from the back.
 * Ships are drawn bow to the right; `facing` mirrors a contact so it faces the Ember across the strip. Hull numbers are
 * art (stencils), not text. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  ACCENT,
  AMBER,
  BILE,
  BONE,
  EMBER,
  FLASH,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  PEARL,
  ROCK,
  SINEW,
  STAR,
  TEAL,
  VIOLET,
} from '../palette';
import { hash } from '../tiles';
import { kindlingSwarm } from '../ember/kindling';
import { micro } from '../ember/marks';
import { PLATE } from '../ember/side';
import { SideKit, Z_GLOW, Z_RECESS, crop, mirror, tn, type Pt } from './kit';

const G = (t: number): number => tn(PLATE, t);

// --- the UTSC hull family -----------------------------------------------------------------------------------------
interface UtscSpec {
  /** Stern face to bow tip, px. */
  len: number;
  /** Hull depth, px. */
  depth: number;
  /** Tower foot (x from the stern face, width) and its decks. */
  towerX: number;
  towerW: number;
  decks: number;
  deckH: number;
  /** Engine block width and how far it stands above and below the hull. */
  blockW: number;
  over: number;
  /** Dorsal turrets (x from the stern face). */
  turrets: readonly number[];
  /** Stencilled hull number (digits). */
  number: string;
  /** Training livery (the sparring frigate). */
  drill?: boolean;
  /** A recessed hangar band along the flank (the cruiser). */
  gallery?: boolean;
  /** Battle damage, 0 (none) to 2 (burning). */
  damage?: number;
  /** The gun mouth's glow (0 dark .. 1). */
  charge?: number;
}

/** One ship of the UTSC family, bow right, cropped. */
function utscShip(o: UtscSpec): PixelBuffer {
  const towerTop = o.decks * o.deckH + 3;
  const top = Math.max(towerTop, o.over) + 2;
  const bells = 4;
  const sx = bells + 2; // stern face
  const W = sx + o.len + 3;
  const H = top + o.depth + o.over + 4;
  const k = new SideKit(W, H);
  const yT = top;
  const yB = top + o.depth;
  const bow = sx + o.len;
  // the prow: the dorsal line slopes down to the upper jaw; the jaws split around the gun mouth
  const prow = sx + Math.round(o.len * 0.74);
  const split = sx + Math.round(o.len * 0.84);
  const gapY = yT + Math.round(o.depth * 0.5);
  const gapH = Math.max(1, Math.round(o.depth * 0.14));
  const hull: Pt[] = [
    [sx, yT],
    [prow, yT],
    [bow, yT + Math.round(o.depth * 0.28)],
    [bow, gapY],
    [split, gapY],
    [split, gapY + gapH],
    [bow - 2, gapY + gapH],
    [bow - 3, yB - 1],
    [bow - Math.round(o.len * 0.1), yB],
    [sx, yB],
  ];
  const belt = yT + Math.round(o.depth * 0.42);
  k.poly(hull, (x, y) => {
    if (y >= gapY + gapH && x > split) return G(2);
    if (y > belt) return y > yB - 2 ? G(1) : G(2);
    return y - yT < 1.5 ? G(4) : G(3);
  });
  // the tower: decks stacked and set back, leaning aft
  for (let i = 0; i < o.decks; i++) {
    const y1 = yT - i * o.deckH;
    const y0 = y1 - o.deckH;
    const x0 = sx + o.towerX + i;
    const x1 = sx + o.towerX + o.towerW - i * Math.max(2, Math.round(o.towerW / (o.decks + 2)));
    k.poly(
      [
        [x0, y1],
        [x0 + 1, y0],
        [x1 - 1, y0],
        [x1 + 1, y1],
      ],
      (x, y) => (x1 - x < 2 ? G(2) : y - y0 < 1 ? G(4) : G(3)),
    );
  }
  // the crown: a mast
  const topDeckY = yT - o.decks * o.deckH;
  k.vl(sx + o.towerX + 3, topDeckY - 3, topDeckY - 1, G(4));
  // the engine block: taller than the hull, ribbed
  const bx1 = sx + o.blockW;
  k.poly(
    [
      [sx, yT - o.over + 1],
      [sx + 1, yT - o.over],
      [bx1 - 1, yT - o.over],
      [bx1 + 1, yT - o.over + 2],
      [bx1 + 1, yB + o.over - 2],
      [bx1 - 1, yB + o.over],
      [sx, yB + o.over],
    ],
    (_x, y) => (y - (yT - o.over) < 1.5 ? G(4) : y > yB + o.over - 3 ? G(1) : G(2)),
  );
  // the drive bells
  const bellY = [yT - o.over + 2, yB + o.over - 2 - Math.max(2, Math.round(o.depth * 0.3))];
  const bellH = Math.max(2, Math.round(o.depth * 0.3));
  for (const by of o.depth > 8 ? bellY : [yT + Math.round(o.depth * 0.3)])
    k.poly(
      [
        [sx, by + 1],
        [sx - bells, by],
        [sx - bells, by + bellH + 1],
        [sx, by + bellH],
      ],
      (_x, y) => (y < by + 1 ? G(3) : G(1)),
    );
  // turrets
  for (const tx of o.turrets) {
    const x = sx + tx;
    k.rect(x, yT - 2, 4, 2, G(3));
    k.hl(x + 4, x + 6, yT - 2, G(4));
  }
  k.rim(PLATE);
  // the armour belt, plate seams, ribs
  if (o.depth >= 7) {
    k.hl(sx + o.blockW + 2, prow, belt, G(5));
    k.hl(sx + o.blockW + 2, prow, belt + 1, G(1));
  }
  for (let x = sx + o.blockW + 6; x < prow; x += 9 + Math.floor(hash(x, 1, 3) * 5))
    for (let y = yT + 2; y < belt; y++) k.onPlate(x, y, G(2));
  for (let x = sx + 2; x < bx1; x += 2)
    for (let y = yT - o.over + 2; y < yB + o.over - 2; y++)
      if ((y - yT) % 6 !== 5) k.onPlate(x, y, G(1));
  if (o.gallery) {
    const g0 = sx + o.towerX + o.towerW + 4;
    const g1 = prow - 4;
    k.rect(g0, belt + 2, g1 - g0, Math.max(2, yB - belt - 4), tn(HULL, 0), Z_RECESS);
    for (let x = g0; x < g1; x += 5) k.put(x, belt + 2, tn(ORANGE, 3), Z_RECESS);
  }
  if (o.drill) {
    // the training livery: a checker band behind the prow and a drill-orange crown on the tower
    const cx = prow - 6;
    for (let x = cx; x < cx + 4; x++)
      for (let y = yT + 1; y < yB; y++) k.onPlate(x, y, (x + y) % 2 ? tn(ORANGE, 3) : tn(IVORY, 4));
    const tdx = sx + o.towerX + o.decks;
    for (let x = tdx; x < tdx + 6; x++) k.onPlate(x, topDeckY, tn(ORANGE, 4));
  }
  // the hull number
  if (o.depth >= 8) micro(k.b, o.number, split - 10, yT + 2, tn(IVORY, 4));
  k.outline();
  // glows: the bridge band, ports, the gun mouth, the plume
  for (let x = sx + o.towerX + o.decks + 1; x < sx + o.towerX + o.towerW - o.decks * 3; x += 2)
    k.put(x, topDeckY + 1, tn(LAMP, 2), Z_GLOW);
  for (let x = sx + o.blockW + 4; x < prow - 2; x += 3)
    if (hash(x, 7, 9) > 0.35) k.put(x, belt + (o.depth > 9 ? 3 : 2), tn(LAMP, 1), Z_GLOW);
  const charge = o.charge ?? 0.4;
  for (let y = gapY; y < gapY + gapH; y++)
    k.put(split, y, charge > 0.5 ? tn(EMBER, 4) : charge > 0 ? tn(EMBER, 3) : tn(HULL, 1), Z_GLOW);
  for (const by of o.depth > 8 ? bellY : [yT + Math.round(o.depth * 0.3)])
    for (let y = by + 1; y < by + bellH; y++) {
      k.put(sx - bells - 1, y, tn(IVORY, 5), Z_GLOW);
      k.put(sx - bells - 2, y, tn(STAR, 2), Z_GLOW);
      if (y === by + 1 + ((bellH - 2) >> 1)) k.put(sx - bells - 3, y, tn(ACCENT, 4), Z_GLOW);
    }
  k.put(bow - 1, yT + Math.round(o.depth * 0.28), tn(ACCENT, 4), Z_GLOW);
  if (o.damage) burn(k, sx + o.blockW + 2, bow - 4, yT, yB, o.damage);
  return crop(k.b);
}

/** Battle damage: scorched patches of plate, breaches with fire in them. */
function burn(k: SideKit, x0: number, x1: number, yT: number, yB: number, d: number): void {
  for (let y = yT; y < yB; y++)
    for (let x = x0; x < x1; x++) {
      const v = k.get(x, y);
      if (!v || v === OUTLINE) continue;
      const patch = hash(Math.floor(x / 5), Math.floor(y / 3), 501 + d);
      if (patch < 0.12 * d) k.b.set(x, y, hash(x, y, 503) < 0.6 ? tn(PLATE, 1) : tn(ROCK, 0));
    }
  const n = d * 2;
  for (let i = 0; i < n; i++) {
    const x = x0 + Math.round(((i + 0.5) / n) * (x1 - x0) + (hash(i, 3, 502) - 0.5) * 6);
    const y = yT + 1 + Math.floor(hash(i, 4, 502) * (yB - yT - 2));
    k.b.set(x, y, tn(EMBER, 2));
    k.b.set(x + 1, y, tn(FLASH, 2));
    k.b.set(x, y - 1, tn(FLASH, 3));
    if (d > 1) {
      k.b.set(x, y - 2, tn(EMBER, 3));
      k.b.set(x - 1, y - 3, tn(ROCK, 3));
    }
  }
}

const FRIGATE: UtscSpec = {
  len: 58,
  depth: 9,
  towerX: 12,
  towerW: 16,
  decks: 2,
  deckH: 3,
  blockW: 7,
  over: 2,
  turrets: [32, 40],
  number: '12',
  drill: true,
};
const CRUISER: UtscSpec = {
  len: 86,
  depth: 13,
  towerX: 16,
  towerW: 24,
  decks: 3,
  deckH: 4,
  blockW: 11,
  over: 4,
  turrets: [44, 52, 60],
  number: '41',
  gallery: true,
};
const DESTROYER: UtscSpec = {
  len: 56,
  depth: 8,
  towerX: 26,
  towerW: 12,
  decks: 2,
  deckH: 3,
  blockW: 7,
  over: 2,
  turrets: [14, 42],
  number: '58',
};
const CORVETTE: UtscSpec = {
  len: 30,
  depth: 6,
  towerX: 8,
  towerW: 8,
  decks: 1,
  deckH: 3,
  blockW: 5,
  over: 1,
  turrets: [18],
  number: '7',
};

export type DefenseHull = 'cruiser' | 'destroyer' | 'corvette';
export const DEFENSE_HULLS: readonly DefenseHull[] = ['cruiser', 'destroyer', 'corvette'];
const DEFENSE_SPECS: Readonly<Record<DefenseHull, UtscSpec>> = {
  cruiser: CRUISER,
  destroyer: DESTROYER,
  corvette: CORVETTE,
};

/** The UTSC sparring frigate (the fleet exercise's contact), facing left (toward the Ember). `hit` 0..2 scorches it. */
export function sparringFrigate(hit = 0): PixelBuffer {
  return mirror(utscShip({ ...FRIGATE, damage: hit }));
}

/** One ship of the defense fleet, bow right (they face the Pale). `damage` 0 (fresh) .. 2 (burning). */
export function defenseShip(h: DefenseHull, damage = 0): PixelBuffer {
  return utscShip({ ...DEFENSE_SPECS[h], damage, charge: damage > 1 ? 0 : 0.8 });
}

/** The defense fleet as one strip contact: a cruiser, a destroyer and two corvettes in a loose line, bow right. */
export function defenseFleet(damage = 0): PixelBuffer {
  const b = new PixelBuffer(140, 56);
  const put = (s: PixelBuffer, x: number, y: number): void => b.blit(s, x, y);
  put(defenseShip('destroyer', Math.min(2, damage + 1)), 0, 0);
  put(defenseShip('corvette', damage), 96, 4);
  put(defenseShip('cruiser', damage), 30, 18);
  put(defenseShip('corvette', Math.min(2, damage + 1)), 4, 42);
  return crop(b);
}

// --- the Pale harvest fleet ---------------------------------------------------------------------------------------
/** A bone spine with dorsal ribs and hooked arms, bow right. `feeding` lights the drain at the hooks. */
function paleSpine(len: number, arms: number, feeding: boolean, seed: number): PixelBuffer {
  const H = Math.round(len * 0.42) + 6;
  const k = new SideKit(len + 8, H);
  const y0 = Math.round(H * 0.3);
  const thick = Math.max(2, Math.round(len * 0.035));
  const spineY = (x: number): number => y0 + Math.round(Math.sin((x / len) * Math.PI) * -2);
  // the spine: segmented vertebrae, thicker toward the head
  for (let x = 2; x < len; x++) {
    const t = x / len;
    // vertebrae: each segment swells in the middle and pinches at its joint, thicker toward the head
    const ph = (x % 7) / 7;
    const swell = Math.sin(ph * Math.PI) * 0.8;
    const th = Math.max(1, Math.round(thick * (0.35 + t * 0.9) + swell));
    const y = spineY(x);
    const joint = x % 7 === 0;
    for (let j = -th; j <= th; j++)
      k.put(
        x,
        y + j,
        joint && j > -th
          ? tn(SINEW, 2)
          : j < -th / 3
            ? tn(BONE, 4)
            : j > th / 2
              ? tn(BONE, 2)
              : tn(BONE, 3),
      );
    // dorsal ribs: thin spines leaning aft
    if (x % 7 === 3 && t > 0.1 && t < 0.85) {
      const rh = 2 + Math.round(hash(x, 1, seed) * (len * 0.06));
      for (let j = 1; j <= rh; j++) k.put(x - Math.floor(j / 2), y - th - j, tn(BONE, 3));
    }
  }
  // the head: a hooked beak curling down at the bow
  const hx = len;
  const hy = spineY(len - 1);
  k.poly(
    [
      [hx - 8, hy - thick - 1],
      [hx + 3, hy - 1],
      [hx + 5, hy + 3],
      [hx + 3, hy + 6],
      [hx + 1, hy + 3],
      [hx - 8, hy + thick + 1],
    ],
    (x, y) => (y < hy ? tn(BONE, 4) : x > hx + 1 ? tn(BONE, 2) : tn(BONE, 3)),
  );
  // the arms: hanging from the spine, a joint, then a hook curling forward
  const tips: Pt[] = [];
  for (let i = 0; i < arms; i++) {
    const ax = Math.round(len * (0.25 + (0.55 * i) / Math.max(1, arms - 1 || 1)));
    const ay = spineY(ax) + thick;
    const reach = Math.round(H * (0.38 + hash(i, 2, seed) * 0.2));
    const jx = ax - 3 - Math.round(hash(i, 3, seed) * 4);
    const jy = ay + Math.round(reach * 0.55);
    line(k, ax, ay, jx, jy, tn(BONE, 3), tn(SINEW, 2));
    const ex = jx + 4;
    const ey = ay + reach;
    line(k, jx, jy, ex, ey, tn(BONE, 3), tn(BONE, 2));
    // the hook: up and forward
    k.put(ex + 1, ey, tn(BONE, 3));
    k.put(ex + 2, ey - 1, tn(BONE, 4));
    k.put(ex + 2, ey - 2, tn(BONE, 4));
    tips.push([ex + 1, ey + 1]);
  }
  k.rim(BONE);
  k.outline();
  if (feeding)
    for (const [x, y] of tips) {
      k.put(x, y, tn(BILE, 3), Z_GLOW);
      k.put(x + 1, y, tn(BILE, 2), Z_GLOW);
      k.put(x, y + 1, tn(BILE, 4), Z_GLOW);
    }
  return crop(k.b);
}

function line(
  k: SideKit,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  c: number,
  c2: number,
): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n);
    const y = Math.round(y0 + ((y1 - y0) * i) / n);
    k.put(x, y, i % 4 === 3 ? c2 : c);
    k.put(x + 1, y, c);
  }
}

export type PaleHull = 'harvester' | 'reaper';
export const PALE_HULLS: readonly PaleHull[] = ['harvester', 'reaper'];

/** A Pale ship, facing left (they come at Steadfast from the right of the strip). */
export function paleShip(h: PaleHull, feeding = false): PixelBuffer {
  return mirror(h === 'harvester' ? paleSpine(100, 4, feeding, 11) : paleSpine(52, 2, feeding, 23));
}

/** The harvest fleet as one strip contact: a harvester with a reaper above it, facing left. `feeding` lights the drain. */
export function harvestFleet(feeding = false): PixelBuffer {
  const b = new PixelBuffer(150, 64);
  b.blit(paleShip('reaper', feeding), 74, 0);
  b.blit(paleShip('harvester', feeding), 4, 10);
  return crop(b);
}

// --- the Aegis Vigil and its swarms -------------------------------------------------------------------------------
export const VIGIL_STATES = ['watching', 'charging', 'firing'] as const;
export type VigilState = (typeof VIGIL_STATES)[number];

/**
 * The Vigil, facing left: a long pearl hull tapering aft, swept violet fins above and below, teal seams, and at its
 * bow the lens: an upright pearl ring round a teal eye that brightens as it charges a lance.
 */
export function vigilShip(state: VigilState = 'watching'): PixelBuffer {
  const W = 100;
  const H = 52;
  const k = new SideKit(W, H);
  const cy = 26;
  const x0 = 6;
  const x1 = 80;
  // the hull: a long lens-shaped body
  k.poly(
    [
      [x0, cy],
      [x0 + 12, cy - 5],
      [x1 - 16, cy - 8],
      [x1, cy - 6],
      [x1 + 4, cy],
      [x1, cy + 5],
      [x1 - 18, cy + 8],
      [x0 + 14, cy + 5],
    ],
    (_x, y) =>
      y < cy - 4
        ? tn(PEARL, 4)
        : y < cy + 2
          ? tn(PEARL, 3)
          : y < cy + 5
            ? tn(PEARL, 2)
            : tn(VIOLET, 2),
  );
  // the fins: swept aft above and below, violet
  for (const s of [-1, 1])
    k.poly(
      [
        [x1 - 30, cy + s * 6],
        [x1 - 14, cy + s * 7],
        [x0 + 10, cy + s * 22],
        [x0 + 4, cy + s * 21],
      ],
      (_x, y) => (s < 0 ? (y < cy - 14 ? tn(VIOLET, 4) : tn(VIOLET, 3)) : tn(VIOLET, 2)),
    );
  // a dorsal crest
  k.poly(
    [
      [x0 + 28, cy - 6],
      [x0 + 44, cy - 7],
      [x0 + 36, cy - 12],
    ],
    () => tn(PEARL, 4),
  );
  // the lens: an upright ring at the bow
  const lx = x1 + 6;
  for (let y = -18; y <= 18; y++)
    for (let x = -8; x <= 8; x++) {
      const d = Math.hypot(x / 7, y / 18);
      if (d <= 1 && d > 0.62)
        k.put(lx + x, cy + y, y < -6 ? tn(PEARL, 4) : y < 8 ? tn(PEARL, 3) : tn(PEARL, 2));
    }
  k.rim(PEARL);
  k.rim(VIOLET);
  k.outline();
  // teal seams along the hull and the fins
  for (let x = x0 + 12; x < x1 - 2; x++) if (x % 7 !== 0) k.put(x, cy + 1, tn(TEAL, 2), Z_GLOW);
  for (let i = 0; i < 12; i++) {
    k.put(x0 + 10 + i * 1.6, cy - 20 + i * 1.1, tn(TEAL, 1), Z_GLOW);
    k.put(x0 + 10 + i * 1.6, cy + 20 - i * 1.1, tn(TEAL, 1), Z_GLOW);
  }
  // the eye
  const lvl = state === 'watching' ? 2 : state === 'charging' ? 3 : 4;
  for (let y = -6; y <= 6; y++)
    for (let x = -3; x <= 3; x++) {
      const d = Math.hypot(x / 3, y / 6);
      if (d > 1) continue;
      k.put(
        lx + x,
        cy + y,
        d < 0.4 ? tn(TEAL, Math.min(4, lvl + 1)) : tn(TEAL, lvl - (d > 0.75 ? 1 : 0)),
        Z_GLOW,
      );
    }
  if (state !== 'watching') {
    // the charge gathers: motes drawn into the eye
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = state === 'firing' ? 11 : 9;
      k.put(lx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r, tn(TEAL, 3), Z_GLOW);
    }
  }
  if (state === 'firing') {
    for (let x = lx + 4; x < W; x++) k.put(x, cy, tn(TEAL, 4), Z_GLOW);
    k.put(lx + 4, cy - 1, tn(TEAL, 4), Z_GLOW);
    k.put(lx + 4, cy + 1, tn(TEAL, 4), Z_GLOW);
  }
  return mirror(crop(k.b));
}

/** A swarm drone facing left: a pearl dart with a violet belly and a teal eye at its nose (5 x 3). */
function drone(b: PixelBuffer, x: number, y: number, eyeLit: boolean): void {
  b.set(x + 1, y, tn(PEARL, 4));
  b.set(x + 2, y, tn(PEARL, 4));
  b.set(x + 3, y, tn(PEARL, 3));
  b.set(x, y + 1, eyeLit ? tn(TEAL, 4) : tn(TEAL, 3));
  b.set(x + 1, y + 1, tn(PEARL, 3));
  b.set(x + 2, y + 1, tn(PEARL, 2));
  b.set(x + 3, y + 1, tn(PEARL, 2));
  b.set(x + 4, y + 1, tn(VIOLET, 3));
  b.set(x + 2, y + 2, tn(VIOLET, 2));
  b.set(x + 3, y + 2, tn(VIOLET, 2));
}

export const SWARM_FRAMES = 2;
/** The swarm's most drones (a full hull). */
export const SWARM_MAX = 22;
const SWARM_W = 56;
const SWARM_H = 32;

/** Slots of a swarm, nearest the centre first (so it thins from the edges): a jittered grid in an ellipse. */
const SWARM_SLOTS: readonly Pt[] = (() => {
  const out: [number, number, number][] = [];
  for (let gy = 0; gy < 6; gy++)
    for (let gx = 0; gx < 8; gx++) {
      const x = 3 + gx * 6.4 + (gy % 2) * 3 + (hash(gx, gy, 71) - 0.5) * 3;
      const y = 2 + gy * 4.6 + (hash(gx, gy, 72) - 0.5) * 2;
      const d = Math.hypot((x + 2 - SWARM_W / 2) / 26, (y + 1 - SWARM_H / 2) / 14);
      if (d < 1) out.push([Math.round(x), Math.round(y), d + hash(gx, gy, 73) * 0.25]);
    }
  return out.sort((a, b) => a[2] - b[2]).map(([x, y]) => [x, y] as const);
})();

/** A Vigil swarm: a cloud of tiny teal-eyed drones (facing left), `strength` 0..1 of its drones, frame 0..1. */
export function swarmCloud(strength = 1, frame = 0): PixelBuffer {
  const b = new PixelBuffer(SWARM_W, SWARM_H);
  const n = Math.min(
    SWARM_SLOTS.length,
    Math.round(SWARM_MAX * Math.max(0, Math.min(1, strength))),
  );
  for (let i = n - 1; i >= 0; i--) {
    const [sx, sy] = SWARM_SLOTS[i] as Pt;
    const jx = frame ? Math.round((hash(i, 3, 74) - 0.5) * 2.4) : 0;
    const jy = frame ? Math.round((hash(i, 4, 74) - 0.5) * 2.4) : 0;
    drone(b, sx + jx, sy + jy, (i + frame) % 3 === 0);
  }
  // a dark rim round each drone so the cloud reads on stars and on the planet
  const snap = b.px.slice();
  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= b.w || y >= b.h ? 0 : (snap[y * b.w + x] as number);
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++)
      if (!at(x, y) && (at(x + 1, y) || at(x - 1, y) || at(x, y + 1) || at(x, y - 1)))
        b.set(x, y, OUTLINE);
  return b;
}

// --- the Kindling wing --------------------------------------------------------------------------------------------
/** Formation slots for the wing, front first (so it thins from the back as numbers fall). */
const WING_SLOTS: readonly Pt[] = Array.from({ length: 16 }, (_, i) => {
  const row = i % 4;
  const col = Math.floor(i / 4);
  return [
    84 - col * 22 - (row % 2) * 9 + Math.round(hash(i, 1, 91) * 4),
    2 + row * 10 + Math.round(hash(i, 2, 91) * 3),
  ] as const;
});

/** The Kindling wing in flight (bow right), `count` 0..16 of its craft still flying, engine flicker `frame` 0..1. */
export function kindlingWing(count: number, frame = 0): PixelBuffer {
  const b = new PixelBuffer(104, 46);
  const sw = kindlingSwarm();
  const n = Math.max(0, Math.min(16, Math.round(count)));
  for (let i = n - 1; i >= 0; i--) {
    const [x, y] = WING_SLOTS[i] as Pt;
    b.blit(sw, x, y);
    if ((i + frame) % 2) {
      b.set(x, y + 3, tn(STAR, 2));
      b.set(x - 1, y + 4, tn(ACCENT, 4));
    }
  }
  return b;
}

/** A Kindling shot down: the swarm sprite tumbling nose-down with a fire trail (2 frames). */
export function kindlingFalling(frame = 0): PixelBuffer {
  const b = new PixelBuffer(22, 22);
  const sw = kindlingSwarm();
  // rotate the 16 x 8 sprite about 50 degrees nose-down by nearest sampling
  const a = 0.85 + frame * 0.25;
  const c = Math.cos(a);
  const s = Math.sin(a);
  for (let y = 0; y < 22; y++)
    for (let x = 0; x < 22; x++) {
      const dx = x - 11;
      const dy = y - 11;
      const sx = Math.round(c * dx + s * dy + 8);
      const sy = Math.round(-s * dx + c * dy + 4);
      const v = sw.get(sx, sy);
      if (v) b.set(x, y, v);
    }
  for (let i = 0; i < 6; i++) {
    const x = 7 - i;
    const y = 5 - i + (frame ? 1 : 0);
    b.set(x, y, i < 2 ? tn(FLASH, 3) : i < 4 ? tn(EMBER, 3) : tn(ROCK, 3));
  }
  b.set(8, 7, tn(AMBER, 2));
  return b;
}
