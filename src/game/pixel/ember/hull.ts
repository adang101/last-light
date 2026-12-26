/**
 * The Ember with her decks open, painted (where everything lies: ./shipPlan.ts; bible: "The Ember (redesign, M4j)",
 * "The rooms follow the ship"). Gunmetal in four tones laid in slabs: thick plates bolted on in steps, a trench of pipework
 * along the lip over and under the rooms, what serves her in clusters along the edges with calm plate between. The rooms are
 * seen through a hole in her flank that is stepped as they are; name, badge and number stand clear of it. `half` leaves
 * her as the yard did, a week from her trials: frames where plate is still to come, poles and planks where they work.
 * Nothing in here knows whether a battle or the everyday view is asking. DOM-free and deterministic.
 */
import type { PixelBuffer } from '../buffer';
import { ALERT, AMBER, GREEN, HAZARD, HULL, IVORY, LAMP, OLIVE, ORANGE, OUTLINE, RUST, TRANSPARENT } from '../palette'; // prettier-ignore
import type { Pt } from '../shipbattle/sculpt';
import { hash } from '../tiles';
import { onEdge, patch, scorch } from './fittings';
import { stencilWidth } from './marks';
import { mount, outline } from './mount';
import { G, Plater, tone, Z } from './plater';
import {
  BACK,
  BELLS,
  BELLS_X,
  BELLY,
  BLOCK,
  BULKHEAD,
  CITADEL,
  CUT_X,
  FOOT,
  GUN,
  JAWS,
  KEEL,
  LIFT_WELL,
  LIP,
  MASTS,
  MOUNTS,
  OPENINGS,
  PROW,
  STERN,
  TOP,
  TURRETS,
  deckTop,
  dorsal,
  roomsRing,
} from './shipPlan';
import { Yard } from './yard';

export interface HullPaint {
  /** Half built. */
  half?: boolean;
}
export interface HullPicture {
  b: PixelBuffer;
  /** Where the rooms' corner lies in it. */
  x: number;
  y: number;
}
const R = Math.round;
/** The hull's own picture: all of her but the gun's far end. */
export const HULL_BOX = {
  x: BELLS_X - 10,
  y: TOP - 14,
  w: PROW + 40 - BELLS_X,
  h: FOOT + 28 - TOP,
} as const;
const { w: IW, h: IH } = BLOCK;
/** Aft of the bulkhead and forward of it. */
const A1 = BULKHEAD.x;
const F0 = BULKHEAD.x + BULKHEAD.w;

/** Her hull in steps, so that whoever paints it can do something else between them. */
export function* hullSteps(o: HullPaint = {}): Generator<void, HullPicture> {
  const half = o.half ?? false;
  const p = new Plater(HULL_BOX.w, HULL_BOX.h, -HULL_BOX.x, -HULL_BOX.y);
  const y = new Yard(p);
  for (const b of BELLS) y.bell(b, b.r > 200 ? 120 : 90);
  keel(y);
  yield;
  body(y);
  yield;
  prow(y);
  yield;
  engines(y);
  citadel(y, half);
  yield;
  belts(y);
  yield;
  lip(p);
  bulkhead(y);
  yield;
  fittings(y);
  yield;
  if (half) unfinished(y);
  for (const g of TURRETS) if (!half || g.x < 4900) y.gun(g.x, g.y, g.k, g.down);
  for (const [x, q] of MOUNTS) mount(p, x, q);
  if (half) scaffold(p);
  yield;
  p.wear();
  for (const [x, q, r, t] of [
    [MASTS[0]!.x - 2, CITADEL[2]!.y1 - 68, ALERT, 2],
    [5200, 176, GREEN, 4],
    [STERN + 44, -236, AMBER, 2],
    [4058, BACK - 3, AMBER, 2],
  ] as const)
    p.rect(x, q, 5, 5, tone(r, t));
  yield;
  outline(p);
  for (const [x0, y0, x1, y1] of OPENINGS) p.rect(x0, y0, x1 - x0, y1 - y0, TRANSPARENT);
  // the gun's bay comes with the gun
  const { bay, breechBay } = GUN;
  p.rect(F0, breechBay.y0 + 2, GUN.breech.w, breechBay.y1 - breechBay.y0 - 4, TRANSPARENT);
  p.rect(GUN.barrel.x, bay.y0 + 2, IW + LIP - 2 - GUN.barrel.x, bay.y1 - bay.y0 - 4, TRANSPARENT);
  return { b: p.b, x: -HULL_BOX.x, y: -HULL_BOX.y };
}
export function paintHull(o: HullPaint = {}): HullPicture {
  const steps = hullSteps(o);
  for (let r = steps.next(); ; r = steps.next()) if (r.done) return r.value;
}

/** Under her: the keel's armour with its bays, and the cryo keel slung from it, the sleepers' lights in their rows. */
function keel(y: Yard): void {
  const { p } = y;
  const [k0, k1, top] = [420, 2380, KEEL - 8];
  p.slab([[k0, top], [k1, top], [k1 - 90, FOOT], [k0 + 60, FOOT]], { tone: 2, c: 7 }); // prettier-ignore
  const n = 14;
  for (let i = 1; i < n; i++) {
    const x = k0 + R(((k1 - k0) * i) / n);
    y.box(x - 7, top, x + 7, FOOT - 3, i % 2 ? 3 : 2, [0, 0, 0, 0], 2);
    if (i % 2) y.stencil(String(10 + i), x + 16, FOOT - 24, G(5), 3);
  }
  for (let r = 0; r < 4; r++)
    for (let x = k0 + 60, i = 0; x < k1 - 96; x += 13, i++) {
      const h = hash(i, r, 17);
      const q = KEEL + 12 + r * 14;
      if (h > 0.4 && p.zone[p.at(x, q)] === Z.plate)
        p.rect(x, q, 4, 4, tone(AMBER, h > 0.9 ? 2 : 1), Z.recess);
    }
  p.slab([[-20, 1290], [3560, 1290], [3440, KEEL], [220, KEEL]], { tone: 2, c: 9, drop: 8 }); // prettier-ignore
  y.skin(240, 1350, 3440, KEEL - 10, 43, 1, 50);
  // the shuttles' and boats' bays
  for (let i = 0; i < 6; i++) {
    const x = 2500 + i * 112;
    y.box(x - 5, 1352, x + 91, 1412, 3, [1, 1, 1, 1], 0);
    p.rect(x, 1357, 86, 50, tone(HULL, 0), Z.recess);
    p.rect(x + 5, 1399, 76, 3, tone(HULL, 4), Z.recess);
    for (let v = x + 10; v < x + 78; v += 15) p.rect(v, 1360, 5, 2, tone(LAMP, 1), Z.recess);
  }
}

/** The long body: what of it is seen round the rooms. */
function body(y: Yard): void {
  y.p.slab([[-80, BACK], [4060, BACK], [4196, -34], [4196, 1214], [4060, BELLY], [-80, BELLY]], { tone: 2, c: 10 }); // prettier-ignore
}

/** The prow: two great wedges in steps, the upper one the longer, parted by the gun, which hangs in a frame between them. */
function prow(y: Yard): void {
  const { p } = y;
  p.rect(4100, 440, 950, 340, tone(HULL, 0), Z.recess);
  for (let x = 4470; x < 5040; x += 44) {
    p.rect(x, 440, 14, 340, tone(HULL, 2), Z.recess);
    p.rect(x, 440, 3, 340, tone(HULL, 4), Z.recess);
  }
  p.slab(JAWS.lower, { tone: 2, c: 10, drop: 8 });
  p.slab(JAWS.upper, { tone: 3, c: 10, drop: 10 });
  // the steps' raked faces, the upper in the light, the lower out of it
  for (const [x0, y0, x1, y1] of [[4060, BACK, 4196, -34], [4590, -34, 4660, 56], [4980, 56, 5056, 150], [5170, 150, PROW, 250]] as const) // prettier-ignore
    p.slab([[x0, y0], [x1, y1], [x1 - 6, y1 + 8], [x0 - 6, y0 + 8]], { tone: 4, c: 0, bare: true }); // prettier-ignore
  for (const [x0, y0, x1, y1] of [[4060, BELLY, 4196, 1214], [4480, 1214, 4560, 1120], [4800, 1120, 4880, 1030], [5010, 1030, 5096, 930]] as const) // prettier-ignore
    p.slab([[x0, y0], [x1, y1], [x1 - 6, y1 - 8], [x0 - 6, y0 - 8]], { tone: 1, c: 0, bare: true }); // prettier-ignore
  // their lips along the gun
  p.slab(
    [
      [4440, 416],
      [PROW - 6, 416],
      [5206, 466],
      [4440, 466],
    ],
    { tone: 3, c: 8, drop: 4 },
  );
  p.slab(
    [
      [4440, 750],
      [5056, 750],
      [5088, 796],
      [4440, 796],
    ],
    { tone: 3, c: 8, drop: 4 },
  );
  for (let x = 4470; x < 5200; x += 58) p.rect(x, 436, 10, 10, G(1), Z.recess);
  for (let x = 4470; x < 5040; x += 58) p.rect(x, 768, 10, 10, G(1), Z.recess);
  y.skin(4210, -14, 4560, 400, 201, 5, 40);
  y.skin(4660, 80, 4960, 400, 203, 4, 40);
  y.skin(5060, 170, 5160, 400, 205, 3, 40);
  y.skin(4210, 810, 4470, 1190, 207, 5, 40);
  y.skin(4480, 810, 4800, 1010, 209, 3, 44);
  // thick plates in steps on them; the uppermost carries the number
  y.arm(4470, 130, 5010, 372, 1, 3, 0);
  const m = 21;
  y.stencil('CV-77', 4760 - R(stencilWidth('CV-77', m) / 2), 251 - R(m * 2.5), tone(IVORY, 5), m);
  y.arm(4446, 0, 4600, 112, 1, 3, 0);
  y.arm(5080, 196, 5226, 390, 1, 3, 0.4);
  y.arm(4470, 830, 4960, 990, 1, 3, 0.55);
  y.arm(4980, 826, 5074, 940, 1, 2, 0, RUST);
  y.arm(4440, 1040, 4760, 1100, -1, 3, 0.5);
  y.fill(4230, 1080, 4430, 1190, 211);
  y.fill(4446, 804, 4466, 1020, 212);
  y.fill(5020, 180, 5074, 400, 213);
  y.fill(4610, 74, 4960, 122, 214);
  y.fill(4440, 380, 5060, 408, 215, 11);
}

/** Two blocks behind one collar, stepped over and under the ship's own lines: coolers, primer, the belt between them. */
function engines(y: Yard): void {
  const { p } = y;
  const [a, b] = [STERN, -30];
  p.slab([[a, -90], [a + 40, -232], [a + 300, -232], [a + 392, BACK - 8], [b, BACK + 60], [b, BELLY - 60], [a + 392, BELLY + 8], [a + 300, BELLY + 56], [a + 40, BELLY + 56], [a, 1246]], { tone: 3, c: 14, drop: 10 }); // prettier-ignore
  for (const [y0, y1, low] of [
    [-190, 500, 0],
    [656, 1346, 1],
  ] as const) {
    y.box(a + 46, y0 + 10, a + 318, y1 - 14, 3, low ? [4, 4, 14, 8] : [8, 14, 4, 4], 3);
    y.cooler(a + 76, y0 + 84, a + 288, y1 - 84);
    y.skin(a + 336, y0 + 30, b - 14, y1 - 20, 81 + low, 6, 30);
    // the forward column: primer the yard never painted over
    if (low) y.box(a + 342, y0 + 130, b - 18, y0 + 460, 2, [4, 0, 4, 0], 3, RUST);
    else y.arm(a + 338, y0 + 150, b - 14, y0 + 480, 1, 3, 0, RUST);
    y.fill(a + 336, y0 + 490, b - 12, y1 - 18, 132 + low);
    y.fill(a + 336, y0 + 70, b - 14, y0 + 126, 134 + low);
    y.row(a + 60, a + 300, y0 + 24, 10, 52, 9, 18 + low);
    y.row(a + 60, a + 300, y1 - 66, 10, 52, 9, 20 + low);
  }
  y.box(a, 508, b, 648, 3, [0, 0, 0, 0], 4);
  y.trench(a + 60, 546, a + 330, 610, 5);
  y.fill(a + 344, 530, b - 14, 630, 136);
  for (const { y: q, r } of BELLS) if (r > 200) scorch(p, a + 20, q, 90, q);
}

/** Three low decks set back from one another, built into her back; the uppermost is the bridge. */
function citadel(y: Yard, half: boolean): void {
  const { p } = y;
  CITADEL.forEach((d, i) => {
    const foot = d.y0 + (i ? 0 : 8);
    p.slab([[d.a, d.y0 + 8], [d.a, d.y1 + 8], [d.a + 8, d.y1], [d.b - 43, d.y1], [d.b, foot]], { tone: 3, c: 7, drop: 5 }); // prettier-ignore
    // its forward face turns from the light
    p.slab([[d.b - 60, d.y1 + 3], [d.b - 46, d.y1 + 3], [d.b - 8, d.y0 - 2], [d.b - 28, d.y0 - 2]], { tone: 2, c: 1, bare: true }); // prettier-ignore
    if (i < 2) {
      y.skin(d.a + 10, d.y1 + 8, d.b - 66, d.y0 - 5, 51 + i, 1, 46);
      y.ports(d.a + 26, d.b - 76, d.y1 + 18, 1, 5 + i, half ? 0.3 : 0.62);
      return;
    }
    p.rect(d.a + 18, d.y1 + 10, d.b - d.a - 84, 18, G(0), Z.recess);
    for (let x = d.a + 20; x < d.b - 80; x += 15) {
      const dark = half && hash(x, 1, 3) > 0.45;
      p.rect(x, d.y1 + 12, 12, 14, tone(LAMP, dark ? 0 : 2), Z.recess);
      p.rect(x, d.y1 + 20, 12, 6, tone(LAMP, dark ? 0 : 1), Z.recess);
    }
  });
  const [low, , up] = CITADEL as readonly [(typeof CITADEL)[0], unknown, (typeof CITADEL)[0]];
  y.box(low.a - 18, BACK - 5, low.b + 13, BACK + 10, 3, [2, 3, 0, 0], 2);
  for (const { x, h } of MASTS) {
    p.rect(x, up.y1 - h, 3, h, G(4), Z.plate);
    p.rect(x - 8, up.y1 - R(h * 0.7), 18, 2, G(3), Z.plate);
  }
}

/** Armour over and under the rooms: long stepped plates and close work by turns, a trench of pipes along the lip. */
function belts(y: Yard): void {
  const run = (up: boolean, seed: number, rust: number, skip: readonly Pt[]): void => {
    const [t0, t1, l0, l1] = up
      ? [BACK + 10, -76, -72, -LIP - 4]
      : [IH + LIP + 40, BELLY - 6, IH + LIP + 4, IH + LIP + 34];
    const [x0, x1] = [-20, 4070];
    y.skin(x0, t0, x1, t1, seed, 1, 60);
    y.trench(x0, l0, x1, l1, up ? 9 : 4);
    for (let q = x0 + 4, i = 0; q < x1 - 20; i++) {
      const plate = i % 2 === 1;
      const h = hash(i, seed, 5);
      const wide = plate ? 210 + R(230 * h) : 50 + R(120 * h);
      const hit = skip.find(([a, b]) => q < b && q + wide > a);
      if (hit && q >= hit[0] - 40) {
        q = hit[1];
        continue;
      }
      const e = Math.min(hit ? hit[0] - 6 : q + wide, x1);
      if (!plate) y.warren(q, t0 + 2, e, t1 - 3, seed + i, 13);
      else if (e - q > 90)
        y.arm(q + 6, t0 + 3, e - 8, t1 - 3, i % 4 === 1 ? 1 : -1, 3, 0.5, i === rust ? RUST : undefined); // prettier-ignore
      q = e + 6;
    }
  };
  const hatch = [A1 - 20, F0 + 20] as const;
  run(true, 71, 5, [hatch, [F0 + 74, 3010]]);
  run(false, 73, 9, [hatch]);
  // the step forward, over and under the decks that go on
  y.skin(4090, 0, 4420, 140, 91, 2, 40);
  y.arm(4110, 6, 4420, 118, 1, 3, 0.5);
  y.arm(4110, 1096, 4400, 1196, -1, 3, 0.5);
  // the name, the flame before it
  const m = 11;
  const name = 'EMBER IN THE DARK';
  y.arm(2020, BACK + 10, 2210 + stencilWidth(name, m), -74, 1, 3, 0);
  y.flame(2056, BACK + 17, 80);
  y.stencil(name, 2160, BACK + 31, tone(IVORY, 4), m);
}

/** The hole's lip, stepped as the rooms are: thick plate, a dark gap, a line of old red; a clamp at every deck's end. */
function lip(p: Plater): void {
  p.slab(roomsRing(LIP, 20), { tone: 3, c: 5, drop: 8 });
  p.slab(roomsRing(15, 9), { tone: 2, c: 2 });
  const line = (e: number, c: number, ink: number): void =>
    p.fill(roomsRing(e, c), (x, y) => p.put(x, y, ink, Z.recess));
  line(11, 8, tone(HULL, 0));
  line(4, 0, tone(ORANGE, 1));
  line(2, 0, tone(HULL, 0));
  for (let d = 0; d < 6; d++)
    for (const side of [-1, 1]) {
      if (side > 0 && (d === 2 || d === 3)) continue;
      const f = deckTop(d) + 158;
      const e = d === 0 || d === 5 ? CUT_X : IW;
      const [x0, x1] = side < 0 ? [-LIP - 4, -13] : [e + 13, e + LIP + 4];
      p.slab([[x0, f - 15], [x0 + 4, f - 19], [x1 - 4, f - 19], [x1, f - 15], [x1, f + 15], [x1 - 4, f + 19], [x0 + 4, f + 19], [x0, f + 15]], { tone: 3, c: 2, drop: 2 }); // prettier-ignore
      p.rect((x0 + x1) / 2 - 1, f - 2, 3, 3, tone(AMBER, 2), Z.recess);
    }
}

/** The bulkhead amidships: armour from keel to back, the ship's one lift in it, a door each way on every deck. */
export function bulkhead(y: Yard): void {
  const { p } = y;
  const [w0, w1] = [LIFT_WELL.x, LIFT_WELL.x + LIFT_WELL.w];
  for (const [a, z] of [
    [BACK + 3, -LIP + 8],
    [IH + LIP - 8, BELLY - 2],
  ] as const) {
    y.box(A1 - 14, a, F0 + 14, z, 3, [4, 4, 4, 4], 5);
    y.box(w0, a + 7, w1, z - 7, 2, [8, 8, 8, 8], 0);
    for (const q of [A1 - 2, F0 - 8])
      for (let v = a + 12; v < z - 12; v += 22) p.rect(q, v, 10, 9, G(1), Z.recess);
    for (let q = w0 + 14; q < w1 - 12; q += 12)
      p.rect(q, a + 16, 5, z - a - 32, G((q - w0) % 24 ? 1 : 3), Z.recess);
  }
  for (const [a, b, side] of [
    [A1, w0, -1],
    [w1, F0, 1],
  ] as const) {
    p.slab([[a, -8], [b, -8], [b, IH + 8], [a, IH + 8]], { tone: 3, c: 3 }); // prettier-ignore
    p.rect(a + 12, 0, 8, IH, G(2), Z.recess);
    p.rect(a + 12, 0, 1, IH, G(0), Z.recess);
    p.rect(a + 19, 0, 1, IH, G(5), Z.recess);
    for (let d = 0; d < 7; d++) {
      const f = deckTop(d) + 136;
      y.box(a - 1, f - 2, b + 1, f + 46, 2, [3, 3, 3, 3], 2);
      for (let q = a + 4; q < b - 4; q++)
        p.rect(q, f + 3, 1, 4, (q >> 2) & 1 ? tone(HAZARD, 1) : OUTLINE, Z.recess);
      for (const q of [f - 118, f - 106]) p.rect(a + 8, q, b - a - 16, 3, G(1), Z.recess);
      // no way through where the gun's breech stands
      if (side > 0 && d > 1 && d < 5) continue;
      p.rect(a + 3, f - 82, b - a - 6, 80, OUTLINE, Z.recess);
      p.rect(a + 5, f - 80, b - a - 10, 78, tone(HULL, 1), Z.recess);
      p.rect(a + 5, f - 80, b - a - 10, 3, tone(HAZARD, 1), Z.recess);
      p.rect(a + 5, f - 10, b - a - 10, 8, tone(HULL, 3), Z.recess);
      p.rect(a + 14, f - 92, 5, 4, tone(AMBER, 2), Z.recess);
    }
  }
}

/** What is bolted on wherever plate is left free for it, lit ports, burnt panels, rails along her back. */
function fittings(y: Yard): void {
  const { p } = y;
  y.row(8, 1700, BACK + 40, 60, 44, 10, 1);
  y.row(3060, 4000, BACK + 40, 60, 44, 10, 3);
  y.row(20, 4000, 1292, 70, 52, 9, 2);
  y.row(4210, 4400, 1100, 20, 40, 9, 13);
  y.row(4480, 4940, 1006, 26, 50, 8, 14);
  y.ports(260, 2480, 1376, 1, 6, 0.4);
  patch(p, 4700, 960, 60, 30, 3);
  scorch(p, 5150, 330, 40, 5);
  scorch(p, 4990, 880, 30, 8);
  onEdge(p, STERN + 60, STERN + 290, -232, 3);
  onEdge(p, 20, CITADEL[0]!.a - 30, BACK, 21);
  onEdge(p, CITADEL[0]!.b + 20, 4040, BACK, 23);
  onEdge(p, 4690, 4960, 56, 25);
  onEdge(p, 4240, 4570, -34, 27);
  CITADEL.forEach((d, i) => {
    const next = CITADEL[i + 1];
    if (next) onEdge(p, next.b + 4, d.b - 46, d.y1, 11 + i);
  });
}

/** Where the yard has not been yet: frames, and space between them. */
function unfinished(y: Yard): void {
  const { p } = y;
  const bay = (pts: readonly Pt[], pitch: number, lean = 0, blind = false): void =>
    p.strip(pts, { pitch, lean, blind });
  // the prow: the upper jaw's first step, the lower one's foot
  bay([[4446, -40], [4592, -40], [4664, 52], [4664, 120], [4446, 120]], 34, 0.3); // prettier-ignore
  bay([[4700, 1000], [5100, 820], [5100, 940], [5010, 1036], [4800, 1126], [4700, 1126]], 38, -0.3); // prettier-ignore
  bay([[5084, 146], [5174, 146], [5254, 246], [5254, 400], [5084, 400]], 34); // prettier-ignore
  // runs of her back and belly
  for (const [x0, x1] of [[3560, 3740], [230, 380]] as const) // prettier-ignore
    bay([[x0, BACK - 4], [x1, BACK - 4], [x1, -78], [x0, -78]], 33, 0, true); // prettier-ignore
  bay([[2700, 1284], [2990, 1284], [2990, 1336], [2700, 1336]], 33, 0, true); // prettier-ignore
  bay([[3100, 1346], [3480, 1346], [3440, KEEL + 4], [3100, KEEL + 4]], 34); // prettier-ignore
  bay([[1890, KEEL + 4], [2180, KEEL + 4], [2180, FOOT + 4], [1890, FOOT + 4]], 34); // prettier-ignore
  // the lower engine: its cowl is off
  bay([[STERN + 60, 750], [STERN + 310, 750], [STERN + 310, 1010], [STERN + 60, 1010]], 36, 0, true); // prettier-ignore
  // the bridge's forward half
  const d = CITADEL[2]!;
  const m = d.a + R((d.b - d.a) * 0.56);
  bay(
    [
      [m, d.y1 - 2],
      [d.b + 2, d.y1 - 2],
      [d.b + 2, d.y0 - 1],
      [m, d.y0 - 1],
    ],
    28,
    -0.5,
  );
  // fresh primer beside what is still open
  y.box(3744, BACK + 12, 3790, -80, 3, [0, 0, 0, 0], 0, RUST);
  y.box(4640, 1040, 4694, 1100, 3, [0, 0, 0, 0], 0, RUST);
}

/** The yard's poles and planks where the work goes on, with its lamps. */
function scaffold(p: Plater): void {
  const w = 3;
  const pole = (x: number, y0: number, y1: number): void => {
    p.rect(x, y0, w, y1 - y0, tone(HAZARD, 1));
    p.rect(x + w, y0, 1, y1 - y0, tone(HAZARD, 0));
  };
  const run = (x0: number, x1: number): void => {
    const up = R(Math.min(dorsal(x0), dorsal(x1))) - 28;
    for (let x = x0; x < x1; x += 69) {
      const z = Math.min(x + 69, x1);
      pole(x, up - 23, R(dorsal(x)));
      p.rect(x - 2, up, z - x + 4, w + 1, tone(OLIVE, 4));
      p.rect(x - 2, up + w + 1, z - x + 4, 1, tone(OLIVE, 1));
      p.line(x, up - 20, z, up - 20, tone(HAZARD, 1), 2);
    }
    pole(x1, up - 41, R(dorsal(x1)));
    p.rect(x1 - 3, up - 46, 10, 5, tone(LAMP, 3));
  };
  run(3540, 3760);
  run(4430, 4580);
  run(210, 390);
}
