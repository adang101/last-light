/**
 * The Dawnbreaker in section: the ship's great gun and the bay it hangs in, one machine from its breech at the
 * bulkhead to the muzzle out in front of the prow (bible: "The rooms follow the ship: 24 by 7 round the gun"). It stands
 * proud of the decks it runs between, its shadow on the rooms under it. `GunState` is how far it is mended after the
 * fight over Eden: cold and holed, then a step better with every forward section opened. DOM-free and deterministic.
 */
import { AMBER, EMBER, FLASH, HAZARD, HULL, IVORY, ORANGE, OUTLINE, ROCK, RUST, SCREEN, SHADOW, type Ramp } from '../palette'; // prettier-ignore
import { PixelBuffer } from '../buffer';
import { DARKER } from '../remap';
import type { Pt } from '../shipbattle/sculpt';
import { hash } from '../tiles';
import { G, Plater, tone, Z } from './plater';
import { BLOCK, BULKHEAD, GUN, LIP, MUZZLE } from './shipPlan';

/** As the yard built it, never lit; or mended so far, 0 (as the fight left it) to 4 (whole, its breech alight). */
export type GunState = 'new' | 0 | 1 | 2 | 3 | 4;

const R = Math.round;
const CY = GUN.y;
const { x: B0 } = GUN.breech;
/** Where the barrel leaves the breech, and where it goes through the prow. */
const B1 = GUN.barrel.x;
const NECK = BLOCK.w + LIP + 13;
/** Two cells: the ship holds the barrel once in every such length. */
const BAY = 352;
const STEEL: Ramp = [...ROCK, IVORY[4] as number];
/** The tone of round steel, 0 its upper edge, 1 its lower. */
const round = (v: number): number =>
  v < 0.03 ? 2 : v < 0.09 ? 4 : v < 0.2 ? 5 : v < 0.27 ? 6 : v < 0.36 ? 5 : v < 0.5 ? 4 : v < 0.68 ? 3 : v < 0.87 ? 2 : 1; // prettier-ignore

/** The part of her picture this is: a little round the bay, and out to the muzzle. */
export const GUN_BOX = {
  x: BULKHEAD.x + 130,
  y: GUN.breechBay.y0 - 14,
  w: MUZZLE + 6 - BULKHEAD.x - 130,
  h: GUN.breechBay.y1 - GUN.breechBay.y0 + 46,
} as const;

/** The dark it hangs in, and the deck's edges along it. */
export function gunBay(p: Plater): void {
  const put = (x: number, y: number, w: number, h: number, t: number): void =>
    p.rect(x, y, w, h, tone(HULL, t), Z.recess);
  const { breechBay: b, bay: a } = GUN;
  const end = BLOCK.w + LIP;
  put(B0, b.y0, B1 - B0, b.y1 - b.y0, 0);
  for (let x = B0 + 14; x < B1; x += 44) {
    put(x, b.y0 + 4, 12, b.y1 - b.y0 - 8, 1);
    put(x, b.y0 + 4, 2, b.y1 - b.y0 - 8, 2);
  }
  for (const y of [CY - 188, CY - 8, CY + 172]) {
    put(B0, y, B1 - B0, 8, 2);
    put(B0, y, B1 - B0, 2, 4);
  }
  put(B1, a.y0, end - B1, a.y1 - a.y0, 0);
  for (let x = B1 + 16; x < end - 8; x += 44) {
    put(x, a.y0 + 8, 10, a.y1 - a.y0 - 16, 1);
    put(x, a.y0 + 8, 2, a.y1 - a.y0 - 16, 2);
  }
  const rail = (x0: number, x1: number, y: number, thick = 13): void => {
    p.slab([[x0, y], [x1, y], [x1, y + thick], [x0, y + thick]], { tone: 3, c: 3 }); // prettier-ignore
    for (let x = x0 + 6; x < x1; x += 22) p.rect(x, y + (thick >> 1) - 1, 5, 4, G(1), Z.recess);
  };
  rail(B1, end, a.y0);
  rail(B1, end, a.y1 - 13);
  rail(B0, B1, b.y0, 34);
  rail(B0, B1, b.y1 - 34, 34);
  for (const [y0, y1] of [
    [b.y0, a.y0 + 13],
    [a.y1 - 13, b.y1],
  ] as const)
    p.slab([[B1 - 12, y0], [B1 + 6, y0], [B1 + 6, y1], [B1 - 12, y1]], { tone: 3, c: 3 }); // prettier-ignore
}

const COIL_W = 66;
/** Where its coils begin, breech first: three to a bay. */
const COILS: readonly number[] = Array.from(
  { length: Math.ceil((BLOCK.w - 100 - B1) / BAY) },
  (_, k) => [0, 1, 2].map((i) => B1 + k * BAY + 54 + i * 88),
)
  .flat()
  .filter((x) => x + 70 < NECK);
/** Which of them the fight over Eden tore open, until they are mended. */
const tornCoil = (state: GunState, n: number): boolean =>
  state !== 'new' && ((n === 4 && state < 1) || ((n === 9 || n === 13) && state < 2));

/** The gun's own parts, each laid over the one before. */
class Smith {
  constructor(
    readonly p: Plater,
    readonly state: GunState,
  ) {}
  /** Still to be mended at a step: everything is made good at 4, and was never hurt when new. */
  hurt = (until: number): boolean => this.state !== 'new' && this.state < until;
  /** The fire in it: nothing, a dull red, all of it. */
  get heat(): 0 | 1 | 2 {
    return this.state === 4 ? 2 : this.state === 2 || this.state === 3 ? 1 : 0;
  }
  rect(x: number, y: number, w: number, h: number, c: number): void {
    this.p.rect(x, y, w, h, c, Z.recess);
  }
  glow(t: number): number {
    const { heat } = this;
    return heat === 0
      ? tone(HULL, t > 2 ? 1 : 0)
      : tone(EMBER, Math.max(0, heat === 1 ? t - 1 : t));
  }
  /** A length of round steel; the ends catch light aft and lie dark forward. */
  cyl(x0: number, x1: number, r0: number, r1 = r0, lift = 0): void {
    const { p } = this;
    const flat = r0 === r1;
    for (let x = x0; x < x1; x++) {
      const e = x < x0 + 3 ? 1 : x >= x1 - 3 ? -1 : 0;
      if (flat && !e) continue;
      const r = R(r0 + ((r1 - r0) * (x - x0)) / Math.max(1, x1 - x0));
      for (let j = -r; j <= r; j++) p.put(x, CY + j, tone(STEEL, Math.max(1, round((j + r) / (2 * r)) + lift + e)), Z.plate); // prettier-ignore
    }
    if (flat)
      for (let j = -r0; j <= r0; j++)
        p.rect(x0 + 3, CY + j, x1 - x0 - 6, 1, tone(STEEL, Math.max(1, round((j + r0) / (2 * r0)) + lift)), Z.plate); // prettier-ignore
  }
  /** The shadow a thicker part throws on the thinner one forward of it. */
  cast(x0: number, w: number, r: number): void {
    const { p } = this;
    for (let j = -r; j <= r; j++)
      for (let x = x0; x < x0 + w; x++) {
        const i = p.at(x, CY + j);
        const t = STEEL.indexOf(p.b.px[i] as number);
        if (t > 1) p.b.px[i] = tone(STEEL, Math.max(1, t - (x < x0 + w / 2 ? 2 : 1)));
      }
  }
  /** A bar lying along it, in front. */
  rod(x0: number, x1: number, y: number, r: number, ramp: Ramp = STEEL): void {
    this.rect(x0, y - r - 1, x1 - x0, r * 2 + 3, OUTLINE);
    for (let j = -r; j <= r; j++)
      this.rect(x0, y + j, x1 - x0, 1, tone(ramp, round((j + r) / (2 * r))));
  }
  slab(pts: readonly Pt[], t: number, c: number, drop = 0, ramp?: Ramp): void {
    this.p.slab(pts, { tone: t, c, drop, ramp });
  }
  bolts(x: number, r: number): void {
    for (let a = -8; a <= 8; a++) {
      const y = CY + R(Math.sin((a / 9) * 1.45) * r);
      this.rect(x - 5, y - 5, 10, 9, G(1));
      this.rect(x - 4, y - 4, 7, 5, tone(STEEL, 5));
    }
  }

  /** A coil: two flanges with the winding between them, a shoe across it with its lamp. */
  coil(x: number, w: number, r: number, torn: boolean, lit: boolean): void {
    const { p } = this;
    this.cyl(x, x + 14, r);
    this.cyl(x + w - 14, x + w, r);
    for (let q = x + 14; q < x + w - 14; q++) {
      const s = (q - x - 14) % 7;
      const rr = torn ? r - 22 - R(16 * hash(q >> 2, x, 3)) : r - 9;
      for (let j = -rr; j <= rr; j++) {
        const v = round((j + rr) / (2 * rr));
        const c = torn
          ? tone(HULL, s < 2 ? 0 : Math.max(0, v - 2))
          : tone(RUST, s === 0 ? 0 : Math.max(0, Math.min(4, v - (s > 4 ? 2 : 1))));
        p.put(q, CY + j, c, Z.plate);
      }
    }
    if (torn) return;
    const m = x + (w >> 1);
    this.slab([[m - 15, CY - 26], [m + 15, CY - 26], [m + 15, CY + 26], [m - 15, CY + 26]], 3, 3, 3); // prettier-ignore
    this.rect(m - 7, CY - 17, 14, 34, OUTLINE);
    const g = (t: number): number => (lit ? tone(EMBER, t) : tone(HULL, t > 2 ? 1 : 0));
    this.rect(m - 5, CY - 15, 10, 30, g(1));
    this.rect(m - 3, CY - 12, 6, 24, g(2));
    if (lit) this.rect(m - 1, CY - 8, 2, 16, g(3));
  }

  barrel(): void {
    const { p, state } = this;
    this.cyl(B1 - 64, NECK + 60, 84);
    for (const [j, w] of [
      [-46, 4],
      [-14, 5],
      [22, 5],
      [52, 4],
    ] as const) {
      this.rect(B1 + 6, CY + j, NECK - B1, w, G(1));
      this.rect(B1 + 6, CY + j + w, NECK - B1, 2, tone(STEEL, 5));
    }
    // three coils to a bay
    COILS.forEach((x, n) => {
      const lit = state === 4 || (state === 3 && n < 9) || (state === 2 && n < 3);
      this.coil(x, COIL_W, 106, tornCoil(state, n), lit);
      this.cast(x + COIL_W, 14, 84);
    });
    // recoil gear: two rams from the breech forward
    for (const s of [-1, 1]) {
      const y = CY + s * 72;
      this.rod(B1 - 84, B1 + 336, y, 9);
      this.rod(B1 - 84, B1 + 176, y, 15);
      for (const x of [B1 - 84, B1 + 36, B1 + 156])
        this.slab([[x, y - 20], [x + 20, y - 20], [x + 20, y + 20], [x, y + 20]], 3, 3, 3); // prettier-ignore
      const x = B1 + 326;
      this.slab(
        [
          [x, y - 18],
          [x + 32, y - 18],
          [x + 32, y + 18],
          [x, y + 18],
        ],
        4,
        3,
        3,
      );
    }
    // coolant: a line over the coils and one under them, a branch to each
    for (const [y, ramp] of [
      [CY - 113, HULL],
      [CY + 112, RUST],
    ] as const) {
      this.rod(B1 - 104, NECK + 30, y, 5, ramp);
      for (let x = B1 - 64; x < NECK; x += 88) {
        this.rect(x, y - 8, 10, 17, G(1));
        this.rect(x + 1, y - 7, 8, 14, G(4));
        this.rect(x + 1, y - 7, 8, 2, tone(STEEL, 5));
      }
    }
    // the clamps the ship holds it by, their feet on both decks
    for (let x = B1 + BAY; x < BLOCK.w; x += BAY) {
      for (const s of [-1, 1]) {
        const y = (v: number): number => CY + s * v;
        this.slab([[x - 50, y(125)], [x + 50, y(125)], [x + 50, y(112)], [x + 30, y(94)], [x - 30, y(94)], [x - 50, y(112)]], 3, 4, 4); // prettier-ignore
        for (const q of [-40, -14, 14, 40]) this.rect(x + q - 3, y(117) - 3, 6, 6, G(0));
      }
      this.cyl(x - 24, x + 24, 114, 114, -1);
      for (const j of [-84, -56, 48, 76])
        for (const q of [-16, 8]) this.rect(x + q, CY + j, 8, 8, G(0));
      for (let j = -34; j < 34; j++)
        for (let q = -23; q < 23; q++)
          p.put(x + q, CY + j, ((q + j + 99) >> 3) % 2 ? tone(HAZARD, j < 0 ? 1 : 0) : OUTLINE, Z.recess); // prettier-ignore
      this.cast(x + 24, 18, 84);
    }
  }

  /** The breech: a great drum in rings on its thrust frame, narrowing to the barrel; its fire behind bars. */
  breech(): void {
    const { p } = this;
    const [x, y] = [B0, CY];
    this.slab([[x - 38, y - 236], [x + 26, y - 236], [x + 68, y - 178], [x + 68, y + 178], [x + 26, y + 236], [x - 38, y + 236]], 2, 5, 6); // prettier-ignore
    for (let v = y - 216; v < y + 222; v += 36) {
      this.rect(x - 20, v, 12, 12, G(0));
      this.rect(x - 18, v + 9, 9, 2, G(5));
    }
    this.cyl(x + 48, x + 94, 150, 150, -1);
    this.cyl(x + 88, x + 126, 232);
    this.cyl(x + 126, x + 314, 212);
    this.cast(x + 126, 26, 212);
    this.cyl(x + 314, x + 352, 232);
    this.cyl(x + 352, x + 414, 196, 178);
    this.cast(x + 352, 24, 196);
    this.cyl(x + 414, x + 440, 186);
    this.cyl(x + 440, x + 488, 150, 128);
    this.cast(x + 440, 22, 150);
    this.cyl(x + 488, x + 516, 134);
    this.cast(x + 516, 22, 84);
    for (const j of [-150, 150]) this.rect(x + 128, y + j, 184, 3, G(1));
    // the window: slats, the fire behind them
    const [h0, h1, x0, x1] = [y - 74, y + 74, x + 148, x + 298];
    this.slab([[x0 - 16, h0 - 2], [x0, h0 - 18], [x1, h0 - 18], [x1 + 16, h0 - 2], [x1 + 16, h1 + 2], [x1, h1 + 18], [x0, h1 + 18], [x0 - 16, h1 + 2]], 3, 5, 5, STEEL); // prettier-ignore
    this.rect(x0, h0, x1 - x0, h1 - h0, OUTLINE);
    const { heat } = this;
    for (let j = h0 + 3; j < h1 - 3; j++)
      for (let q = x0 + 3; q < x1 - 3; q++) {
        const d = Math.abs(j - y) / (h1 - y) + 0.12 * hash(q >> 3, j >> 3, 5);
        const s = (q - x0) % 21;
        const fire = d < 0.16 ? 3 : d < 0.5 ? 2 : d < 0.85 ? 1 : 0;
        const c =
          s < 8 ? (s < 2 ? tone(RUST, heat + 1) : G(heat ? 2 : 1)) : heat ? this.glow(fire) : tone(HULL, d < 0.3 ? 1 : 0); // prettier-ignore
        p.put(q, j, c, Z.recess);
      }
    this.rect(x0 - 2, y - 6, x1 - x0 + 4, 12, G(3));
    this.rect(x0 - 2, y - 6, x1 - x0 + 4, 3, G(5));
    this.rect(x0 - 2, y + 5, x1 - x0 + 4, 2, G(1));
    // slits of the same fire round the taper
    for (const q of [x + 368, x + 386])
      for (let j = -132; j <= 132; j += 24) {
        this.rect(q, y + j - 8, 8, 16, OUTLINE);
        this.rect(q + 2, y + j - 6, 4, 12, this.glow(Math.abs(j) < 80 ? 2 : 1));
      }
    this.bolts(x + 107, 232);
    this.bolts(x + 333, 232);
    this.bolts(x + 427, 186);
    // the capacitors: cans shoulder to shoulder over and under it, a cable down from each
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const c0 = x + 372 + i * 46;
        const [a, b] = s < 0 ? [y - 242, y - 164] : [y + 164, y + 242];
        this.rect(c0 - 1, a - 1, 38, b - a + 2, OUTLINE);
        for (let q = 0; q < 36; q++) {
          const v = q / 35;
          this.rect(c0 + q, a, 1, b - a, tone(STEEL, v < 0.1 ? 3 : v < 0.25 ? 5 : v < 0.5 ? 4 : v < 0.8 ? 3 : 1)); // prettier-ignore
        }
        this.rect(c0, a + 14, 36, 8, tone(ORANGE, 2));
        this.rect(c0, a + 14, 8, 8, tone(ORANGE, 3));
        const on = this.state === 'new' || !this.hurt(i + 1);
        this.rect(c0 + 12, b - 20, 10, 6, on ? tone(SCREEN, 3) : i === 1 ? tone(AMBER, 0) : tone(HULL, 1)); // prettier-ignore
        for (let d = 0; d < 26; d++)
          this.rect(c0 + 14, s < 0 ? b + d : a - 1 - d, 7, 1, d % 6 < 2 ? OUTLINE : tone(HULL, 4));
      }
  }

  /** Through the prow and out: a jacket that bleeds the heat, a neck, a brake as heavy as a house. */
  muzzle(): void {
    const { p } = this;
    const x = NECK;
    this.cyl(x, x + 50, 126);
    this.cyl(x + 50, x + 850, 104);
    this.cast(x + 50, 26, 104);
    for (const j of [-64, -20, 26, 68])
      for (let i = 0; i < 7; i++) {
        const q = x + 90 + i * 106;
        const h = Math.abs(j) > 50 ? 12 : 20;
        const y = CY + j - (h >> 1);
        this.rect(q, y, 76, h, OUTLINE);
        this.rect(q, y + h, 76, 2, tone(STEEL, 5));
        this.rect(q + 2, y + 3, 72, h - 5, tone(HULL, 1));
        for (let v = 8; v < 72; v += 12) this.rect(q + v, y + 2, 3, h - 3, tone(HULL, 3));
      }
    for (const q of [x + 290, x + 560]) {
      this.cyl(q, q + 38, 118);
      this.cast(q + 38, 18, 104);
      for (const j of [-90, -58, 0, 52, 84]) this.rect(q + 14, CY + j - 4, 10, 8, G(0));
    }
    this.cyl(x + 830, x + 876, 134);
    this.cyl(x + 876, x + 1160, 96, 92);
    this.cast(x + 876, 24, 96);
    for (const j of [-52, -8, 40]) {
      this.rect(x + 904, CY + j, 238, 6, G(1));
      this.rect(x + 904, CY + j + 6, 238, 2, tone(STEEL, 5));
    }
    for (const q of [x + 960, x + 1040]) this.cyl(q, q + 22, 104);
    this.cyl(x + 1144, x + 1186, 128);
    this.cyl(x + 1186, x + 1440, 146);
    this.cast(x + 1186, 14, 146);
    // three raked ports through it
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) {
        const q = x + 1214 + i * 72;
        const pts: Pt[] = [[q, CY + s * 112], [q + 40, CY + s * 112], [q + 22, CY + s * 22], [q - 18, CY + s * 22]]; // prettier-ignore
        p.fill(pts.map(([a, b]) => [a + 5, b]), (a, b) => p.put(a, b, tone(STEEL, 5), Z.recess)); // prettier-ignore
        p.fill(pts, (a, b) => p.put(a, b, tone(HULL, 0), Z.recess));
      }
    // the band: this end toward the enemy
    for (let j = -146; j <= 146; j++)
      this.rect(x + 1398, CY + j, 20, 1, tone(ORANGE, j < -70 ? 3 : j < 40 ? 2 : 1));
    this.cyl(x + 1436, MUZZLE - 14, 158);
    for (const j of [-130, -100, 92, 122]) this.rect(x + 1452, CY + j - 5, 12, 10, G(0));
    // the barrel's own end, a hand out of the brake
    this.cyl(MUZZLE - 18, MUZZLE, 96, 96, -1);
    this.rect(MUZZLE - 6, CY - 80, 6, 160, OUTLINE);
  }

  /** What the fight left of it, less with every step. */
  damage(): void {
    const { p } = this;
    const burn = (x: number, y: number, r: number): void => {
      for (let j = -r; j <= r; j++)
        for (let i = -r * 2; i <= r; i++) {
          const d =
            Math.hypot(i < 0 ? i / 2 : i, j) / r + 0.35 * hash((x + i) >> 3, (y + j) >> 2, 9);
          const k = p.at(x + i, y + j);
          const t = STEEL.indexOf(p.b.px[k] as number);
          if (d <= 1 && t > 1) p.b.px[k] = tone(STEEL, Math.max(1, t - (d < 0.6 ? 3 : 1)));
        }
    };
    const primer = (x: number, y: number, w: number, h: number): void =>
      this.slab([[x, y], [x + w, y], [x + w, y + h], [x + 16, y + h], [x, y + h - 14]], 2, 3, 0, RUST); // prettier-ignore
    const hole = (x: number, y: number, r: number): void => {
      for (let j = -r; j <= r; j++)
        for (let i = -r; i <= r; i++) {
          const d = Math.hypot(i, j) + 12 * hash(R(Math.atan2(j, i) * 3), x, 4);
          if (d < r)
            p.put(x + i, y + j, d > r - 5 ? G(i + j < 0 ? 1 : 5) : (i + 99) % 16 < 4 ? tone(HULL, 2) : OUTLINE, Z.recess); // prettier-ignore
        }
    };
    if (this.hurt(4)) {
      burn(5450, 640, 60);
      burn(5760, 520, 60);
      primer(5110, 520, 90, 70);
    }
    if (this.hurt(3)) {
      burn(3900, 640, 70);
      burn(4640, 560, 70);
      primer(2110, 420, 80, 50);
      // the jacket off, its ribs bare
      this.slab([[4860, 512], [4970, 512], [4990, 540], [4990, 640], [4960, 668], [4880, 660], [4850, 600]], 1, 2); // prettier-ignore
      for (let x = 4866; x < 4980; x += 22) this.rect(x, 520, 6, 134, tone(HULL, 4));
      for (let y = 540; y < 650; y += 34) this.rect(4862, y, 118, 5, tone(HULL, 3));
    } else if (this.hurt(4)) primer(4856, 512, 130, 150);
    if (this.hurt(2)) {
      burn(2200, 470, 70);
      burn(3250, 590, 80);
      hole(3270, 600, 34);
      hole(5700, 500, 26);
    } else if (this.hurt(4)) primer(3230, 566, 80, 66);
    if (this.hurt(1))
      for (let i = 0; i < 300; i++)
        this.rect(3700 + i, 560 + R(Math.sin((i / 300) * Math.PI) * 34), 1, 6, (i >> 3) % 2 ? tone(HAZARD, 2) : OUTLINE); // prettier-ignore
  }
}

/** The bay and the gun in it, over a clear ground: outline round the gun, a hard shadow under it. */
export function* gunSteps(state: GunState): Generator<void, Plater> {
  const { x, y, w, h } = GUN_BOX;
  const p = new Plater(w, h, -x, -y);
  gunBay(p);
  const s = new Smith(new Plater(w, h, -x, -y), state);
  yield;
  s.barrel();
  yield;
  s.breech();
  yield;
  s.muzzle();
  s.damage();
  yield;
  const src = s.p.b.px;
  // without its lamps the bay is dark
  if (s.hurt(2)) {
    const lamp = NECK + x * -1;
    for (let i = 0; i < src.length; i++) if (src[i] && i % w < lamp) src[i] = DARKER[src[i] as number] as number; // prettier-ignore
  }
  const dst = p.b.px;
  // a column at a time under each lower edge; over open space there is nothing to fall on
  for (let c = 0; c < Math.min(w - 13, 5050 - x); c++)
    for (let j = 0; j < h - 25; j++) {
      const i = j * w + c;
      if (!src[i] || src[i + w]) continue;
      for (let d = 1; d <= 24; d++) {
        const k = i + d * w + (d >> 1);
        if (src[k]) continue;
        const t = ROCK.indexOf(dst[k] as number);
        if (!dst[k]) dst[k] = SHADOW;
        else if (t > 1) dst[k] = G(1);
      }
    }
  for (let i = w; i < src.length - w; i++)
    if (src[i]) dst[i] = src[i] as number;
    else if (src[i - 1] || src[i + 1] || src[i - w] || src[i + w]) dst[i] = OUTLINE;
  return p;
}

// --- its charge, in a battle -----------------------------------------------------------------------------------
/** The middles of the coils that can light, breech first. */
export const chargeCoils = (state: GunState): { x: number; y: number }[] =>
  COILS.flatMap((x, n) => (tornCoil(state, n) ? [] : [{ x: x + COIL_W / 2, y: CY }]));
/** The window in the breech, its fire's picture laid on its corner. */
export const BREECH_WINDOW = { x: B0 + 148, y: CY - 74, w: 150, h: 148 } as const;
/** A coil's lamp alight, its middle the picture's; `f` 0 or 1. */
export function coilLamp(f: number): PixelBuffer {
  const b = new PixelBuffer(26, 52);
  const e = (t: number): number => tone(EMBER, t);
  // what it throws on the shoe round it
  for (let y = 0; y < 52; y++)
    for (let x = 0; x < 26; x++)
      if ((x + y) % 2 === f && Math.hypot((x - 12.5) * 1.7, (y - 25.5) * 0.9) < 21) b.set(x, y, e(1)); // prettier-ignore
  b.rect(8, 11, 10, 30, e(2));
  b.rect(10, 14, 6, 24, e(3));
  b.rect(11, 17 + f, 4, 18, FLASH[3] as number);
  return b;
}
/** The fire behind the breech's slats, 1 (a glow) to 3 (white); clear where a slat lies. */
export function breechFire(heat: number, f: number): PixelBuffer {
  const { w, h } = BREECH_WINDOW;
  const b = new PixelBuffer(w, h);
  for (let y = 3; y < h - 3; y++) {
    // the bar across the slats
    if (Math.abs(y - 74) < 8) continue;
    for (let x = 3; x < w - 3; x++) {
      if (x % 21 < 8) continue;
      const d = Math.abs(y - 74) / 74 + 0.2 * hash((x + f * 7) >> 3, (y + f * 11) >> 3, 5);
      const t = heat + 1.6 - d * 3;
      b.set(x, y, t > 3 ? (FLASH[3] as number) : tone(EMBER, Math.max(0, Math.min(3, Math.floor(t))))); // prettier-ignore
    }
  }
  return b;
}
/** The light in the muzzle, its middle at the picture's left third; `heat` 1 or 2. */
export function mouthFire(heat: number, f: number): PixelBuffer {
  const b = new PixelBuffer(120, 240);
  for (let y = 0; y < 240; y++)
    for (let x = 0; x < 120; x++) {
      const [dx, dy] = [(x - 24) * (x < 24 ? 3 : 1.35), y - 120];
      const d = Math.hypot(dx, dy) + 14 * hash(R(Math.atan2(dy, dx) * 4), f, 3);
      const r = heat > 1 ? 108 : 74;
      if (d > r) continue;
      const q = d / r;
      if (q > 0.72 && (x + y) % 2) continue;
      b.set(x, y, q < 0.34 ? (FLASH[3] as number) : tone(EMBER, q < 0.55 ? 3 : q < 0.8 ? 2 : 1));
    }
  return b;
}
