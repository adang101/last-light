/**
 * The Ember with her decks open, painted (shape: `cutawayShape.ts`; bible: "The Ember (redesign, M4j)", "In section").
 * Gunmetal in four tones laid in slabs, big calm plates with the detail in clusters: the block's radiators, the tower's windows,
 * the hatches on the terraces, the throat of the Dawnbreaker, the gallery's doors, the keel's lights. The rooms are
 * seen through a hole cut in her flank: a stepped lip of layered plate, conduits and rib ends in deep shadow at its
 * edge, and unfitted hull bays beyond the last room. `half` leaves her as the yard did: frames, spars and scaffolding
 * where plate is still to come, so that she is all there, and you can see through her.
 *
 * Nothing in here knows whether a battle or the everyday view is asking. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  ALERT,
  AMBER,
  GREEN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  OLIVE,
  ORANGE,
  OUTLINE,
  RUST,
  TRANSPARENT,
} from '../palette';
import type { Pt } from '../shipbattle/sculpt';
import { hash } from '../tiles';
import { hullShape, type Bell, type HullShape } from './cutawayShape';
import { cluster, fittings } from './fittings';
import { stencil, stencilWidth, undyingFlame } from './marks';
import { G, Plater, tone, Z } from './plater';

/** The pitch of the decks and the height of a room (src/game/colony/art.ts), repeated so this stays free of the scene. */
const PITCH = 180;
const ROOM = 136;
/** Clear space round the drawing, px. */
export const MARGIN = 10;
/** And aft of the bells, for their fire. */
const WAKE = 34;

export interface HullPaint {
  /** The block of rooms, the lift with it, px. */
  iw: number;
  ih: number;
  /** How many of the lowest decks are sealed: wrecked bays in her belly, which closes over their ends. */
  sealed?: number;
  /** Half built. */
  half?: boolean;
  /** Deck guns, by where they stand along the rooms. */
  guns: readonly { x: number }[];
  /** The middle of each gallery door along the rooms. */
  doors: readonly { x: number }[];
}

export interface HullPicture {
  b: PixelBuffer;
  /** Where the rooms' corner lies in it. */
  x: number;
  y: number;
}

const R = Math.round;
const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

export function pictureSize(s: HullShape): { w: number; h: number; x: number; y: number } {
  return {
    w: s.x1 - s.x0 + MARGIN * 2 + WAKE,
    h: s.y1 - s.y0 + MARGIN * 2,
    x: MARGIN + WAKE - s.x0,
    y: MARGIN - s.y0,
  };
}

/** How far the hole runs on past the last room on each deck. */
function bays(s: HullShape): number[] {
  const decks = Math.round((s.live - ROOM) / PITCH) + 1;
  const bow = s.tip - s.iw;
  return Array.from({ length: decks }, (_, l) =>
    R(bow * (l === 0 ? 0.13 : l === decks - 1 ? 0.075 : 0.17 - 0.05 * hash(l, 3, 7))),
  );
}

/** How high over the rooms the hole goes on its `i`th run: as far as the armour there is deep. */
function topCut(s: HullShape, i: number, n: number): number {
  const deep = -Math.max(s.dorsal((s.iw * i) / n), s.dorsal((s.iw * (i + 1)) / n));
  return Math.max(13, deep * [0.3, 0.52, 0.34, 0.46, 0.28, 0.5, 0.38][i % 7]!);
}

/** The hole's edge, `e` px outside the cut: it steps with the plates it was cut through. */
function opening(s: HullShape, k: number, e: number): Pt[] {
  const { iw, live: ih } = s;
  const pts: Pt[] = [];
  const c = 7;
  // along the top
  const n = Math.max(3, R(iw / 190));
  let was = 0;
  for (let i = 0; i < n; i++) {
    const x = -14 + ((iw + 14) * i) / n;
    const y = -R(topCut(s, i, n)) - e;
    if (i === 0) pts.push([-14 - e, y + 10], [-4 - e, y]);
    else pts.push([R(x) - Math.abs(y - was), was], [R(x), y]);
    was = y;
  }
  // down past the bays
  const list = bays(s);
  list.forEach((w, l) => {
    const x = iw + w + e;
    const top = l === 0 ? Math.max(was, s.dorsal(x) + 26 * k - e) : l * PITCH - 30;
    if (l === 0) pts.push([iw, was], [x - 14, R(top)], [x, R(top) + 14]);
    else pts.push([x, top + Math.abs(x - (pts[pts.length - 1] as Pt)[0])]);
    const next = list[l + 1];
    if (next !== undefined) pts.push([x, (l + 1) * PITCH - 30]);
  });
  const last = iw + (list[list.length - 1] as number) + e;
  // and back along the foot
  const low = (i: number): number => ih + R((5 + 8 * hash(i, 2, 61)) * Math.min(1.2, k)) + e;
  pts.push([last, low(0) - c], [last - c, low(0)]);
  let y0 = low(0);
  for (let i = 1; i < n; i++) {
    const x = iw - (iw * i) / n;
    const y = low(i);
    pts.push([R(x) + Math.abs(y - y0), y0], [R(x), y]);
    y0 = y;
  }
  pts.push([-8 - e, y0], [-16 - e, y0 - 8]);
  pts.push(
    [-16 - e, R(ih * 0.72)],
    [-8 - e, R(ih * 0.72) - 8],
    [-8 - e, R(ih * 0.4)],
    [-14 - e, R(ih * 0.4) - 6],
  );
  return pts;
}

/** A drive bell seen side-on: round, flaring aft, hooped, its lip sooted. */
function bell(p: Plater, b: Bell, len: number): void {
  for (let i = 0; i <= len; i++) {
    const v = i / len;
    const h = b.r * (1 - 0.4 * v ** 0.8);
    const hoop = i < 5 || (i > 10 && i % 13 < 3);
    const e = R(h + (hoop ? 2 : 0));
    for (let j = -e; j <= e; j++) {
      const q = (j + e) / (2 * e);
      const t = q < 0.05 ? 4 : q < 0.16 ? 3 : q < 0.3 ? 4 : q < 0.5 ? 3 : q < 0.82 ? 2 : 1;
      p.put(b.x + i, b.y + j, G(t + (hoop ? 1 : 0) - (i < 2 ? 2 : 0)), Z.detail);
    }
    if (!hoop) for (const j of [-e, e]) p.put(b.x + i, b.y + j, G(j < 0 ? 3 : 1), Z.detail);
  }
}

/** The insignia at any size: drawn small and doubled, so that its strokes stay as heavy as at 20 px. */
function flame(p: Plater, x: number, y: number, size: number): void {
  const m = Math.max(1, R(size / 20));
  const n = R(size / m);
  const b = new PixelBuffer(n + 4, n + 4);
  undyingFlame(b, 2, 2, n, { backing: G(1) });
  for (let j = 0; j < b.h; j++)
    for (let i = 0; i < b.w; i++) {
      const c = b.get(i, j);
      if (c !== TRANSPARENT) p.rect(x + (i - 2) * m, y + (j - 2) * m, m, m, c);
    }
}

/** A deck gun: a low armoured turret with two barrels, its muzzle at (x, y). */
function gun(p: Plater, x: number, y: number, k: number): void {
  const u = (v: number): number => R(v * k);
  p.slab([[x - u(86), y + u(23)], [x - u(80), y + u(13)], [x - u(28), y + u(13)], [x - u(22), y + u(23)]], { tone: 2, c: 2, drop: 2 }); // prettier-ignore
  p.slab(
    [
      [x - u(80), y + u(13)],
      [x - u(76), y - u(3)],
      [x - u(66), y - u(10)],
      [x - u(44), y - u(10)],
      [x - u(30), y - u(2)],
      [x - u(30), y + u(13)],
    ],
    { tone: 3, c: 3 },
  );
  for (const dy of [-u(3), u(4)]) {
    p.tube(x - u(32), x - 6, y + dy, Math.max(1, u(2)));
    p.tube(x - 8, x, y + dy, Math.max(2, u(3)));
  }
  p.box(x - u(68), y - u(5), u(12), u(6), 2);
  p.rect(x - u(74), y + u(8), u(8), 2, tone(ORANGE, 3));
}

/** A point-defence mount, small. */
function mount(p: Plater, x: number, y: number): void {
  p.box(x - 10, y - 6, 20, 7, 2);
  p.box(x - 7, y - 14, 14, 9, 3);
  p.tube(x + 6, x + 24, y - 11, 1);
}

export function paintHull(o: HullPaint): HullPicture {
  const steps = hullSteps(o);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** The same in steps, so that a loading screen can draw a frame between them. */
export function* hullSteps(o: HullPaint): Generator<void, HullPicture> {
  const s = hullShape(o.iw, o.ih, o.sealed);
  const { iw, live: ih } = s;
  const half = o.half ?? false;
  const size = pictureSize(s);
  const p = new Plater(size.w, size.h, size.x, size.y);
  const { k } = s;
  const u = (v: number): number => R(v * k);
  const bow = s.tip - iw;
  const bl = (s.block[0] as Pt)[0];
  const br = (s.block[4] as Pt)[0];
  const by0 = (s.block[2] as Pt)[1];
  const by1 = (s.block[6] as Pt)[1];
  const bw = br - bl;
  const bh = by1 - by0;
  const T = s.terraces as readonly [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }]; // prettier-ignore
  const { gap } = s;
  const yc = (gap.y0 + gap.y1) / 2;

  // --- aft: pods, fins and bells, then the block over them -------------------------------------------------------
  for (const b of [...s.bells, ...s.podBells]) bell(p, b, u(b.r > u(20) ? 56 : 34));
  s.pods.forEach((q) => p.slab(q, { tone: 3, c: 4 }));
  s.fins.forEach((q, i) => p.slab(q, { tone: i % 2 ? 2 : 3, c: 3 }));
  // the fins' roots run on over the block's edge
  p.slab(s.block, { tone: 3, c: 7 });
  const at = (x: number): number => bl + bw * x;
  const up = (y: number): number => by0 + bh * y;
  // the aft face: a heavy collar where the bells come through
  p.slab([[bl, up(0.07)], [at(0.13), up(0.03)], [at(0.17), up(0.07)], [at(0.17), up(0.9)], [at(0.12), up(0.95)], [bl, up(0.93)]], { tone: 3, c: 4, drop: 3 }); // prettier-ignore
  // two banks of radiators, deep, with the belt between them
  for (const [a, z] of [
    [0.13, 0.45],
    [0.56, 0.86],
  ] as const) {
    p.slab(rect(at(0.24), up(a), at(0.72), up(z)), { tone: 2, c: 3 });
    for (let x = R(at(0.28)); x < at(0.7) - 4; x += Math.max(8, u(9))) {
      const y0 = R(up(a)) + 7;
      const h = R(up(z)) - 7 - y0;
      p.rect(x, y0, 3, h, G(0), Z.recess);
      p.rect(x + 3, y0, 1, h, G(5), Z.recess);
      p.rect(x + 4, y0, 1, h, G(4), Z.recess);
    }
  }
  p.slab([[at(0.02), up(0.475)], [br + 2, up(0.475)], [br + 2, up(0.535)], [at(0.02), up(0.535)]], { tone: 3, c: 3, drop: 4 }); // prettier-ignore
  // a shoulder plate and the primer the yard never painted over
  p.slab([[at(0.77), up(0.1)], [at(0.95), up(0.1)], [at(0.95), up(0.3)], [at(0.86), up(0.35)], [at(0.77), up(0.35)]], { ramp: RUST, tone: 3, c: 2, drop: 2 }); // prettier-ignore
  p.slab(rect(at(0.79), up(0.68), at(0.97), up(0.84)), { ramp: RUST, tone: 2, c: 2, drop: 2 });
  p.vent(R(at(0.79)), R(up(0.58)), R(bw * 0.15), u(16));
  p.seam(at(0.74), up(0.02), at(0.74), up(0.98));
  p.seam(at(0.2), up(0.9), br, up(0.9));

  yield;
  // --- the tower: four decks, each set back from the one below ----------------------------------------------------
  const deckLines: { a: number; f: number; y0: number; y1: number }[] = [];
  s.decks.forEach((d, i) => {
    p.slab(d, { tone: 3, c: i === 3 ? 4 : 5, drop: 0 });
    const [a, a1, f1, f] = d as [Pt, Pt, Pt, Pt];
    deckLines.push({ a: Math.max(a[0], a1[0]), f: f1[0], y0: a1[1], y1: a[1] });
    // the raked forward face turns from the light
    p.slab([[f1[0] - u(9), a1[1] + 3], [f1[0] - 1, a1[1] + 3], [f[0] - 2, f[1]], [f[0] - u(12), f[1]]], { tone: 2, c: 1, bare: true }); // prettier-ignore
    if (i > 0) for (let x = a[0] + 4; x < f[0] + u(8); x++) p.shade(R(x), a[1] + 1, -1);
  });
  for (const m of s.masts) {
    p.rect(m.x, m.y0, 3, m.y1 - m.y0, G(4), Z.plate);
    p.rect(m.x + 2, m.y0, 1, m.y1 - m.y0, G(2), Z.plate);
  }
  const m0 = s.masts[0] as { x: number; y0: number; y1: number };
  const m1 = s.masts[1] as { x: number; y0: number; y1: number };
  p.rect(m0.x - u(10), m0.y0 + u(14), u(20) + 3, 3, G(4), Z.plate);
  p.rect(m0.x - u(6), m0.y0 + u(24), u(12) + 3, 2, G(3), Z.plate);
  // the dish on the second mast
  for (let i = -u(13); i <= u(13); i++) {
    const d = R((i * i) / (u(13) * 2.2));
    p.rect(m1.x + i, m1.y0 + u(8) + R(i * 0.4) - d, 1, 3, G(d < 2 ? 5 : 4), Z.plate);
  }

  yield;
  // --- the hull -------------------------------------------------------------------------------------------------------
  p.slab(s.collar, { tone: 2, c: 5 });
  p.slab(s.keel, { tone: 2, c: 6 });
  p.slab(s.hull, { tone: 2, c: 5, drop: 5 });
  // the dorsal armour: a belt as deep as each terrace, its lower edge stepping with it
  const [e1, e2, e3] = [T[0].x, T[1].x, T[2].x];
  const deep = (t: number): number => R(-t * 0.62);
  p.slab(
    [
      [-34, T[0].y],
      [e1, T[0].y],
      [e1 + (T[1].y - T[0].y) * 1.4, T[1].y],
      [e1 + (T[1].y - T[0].y) * 1.4 - u(24), T[0].y + deep(T[0].y)],
      [-34, T[0].y + deep(T[0].y)],
    ],
    { tone: 3, c: 5, drop: 3 },
  );
  p.slab(
    [
      [e1 + (T[1].y - T[0].y) * 1.4 + 2, T[1].y],
      [e2, T[1].y],
      [e2 + (T[2].y - T[1].y) * 1.4, T[2].y],
      [e2 + (T[2].y - T[1].y) * 1.4 - u(16), T[1].y + deep(T[1].y)],
      [e1 + u(34), T[1].y + deep(T[1].y)],
    ],
    { tone: 3, c: 4, drop: 3 },
  );
  yield;
  // the prow's upper armour, from the last terrace to the end of the jaw: three overlapping plates
  const lie = (x: number, d: number): Pt => [x, s.dorsal(x) + d];
  const J = (f: number): number => iw + bow * f;
  p.slab([[e2 + (T[2].y - T[1].y) * 1.4 + 2, T[2].y], [e3, T[2].y], lie(J(0.2), 0), lie(J(0.17), u(30)), [e3 + 6, T[2].y + u(20)], [e2 + u(50), T[2].y + u(20)]], { tone: 3, c: 4, drop: 3 }); // prettier-ignore
  p.slab(s.lowerJaw, { tone: 2, c: 5, drop: 5 });
  p.slab(s.upperJaw, { tone: 3, c: 6, drop: 7 });
  p.slab([lie(J(0.2), 1), lie(J(0.435), 0), lie(J(0.4), u(44)), lie(J(0.3), u(52)), lie(J(0.2), u(38))], { tone: 3, c: 4, drop: 4 }); // prettier-ignore
  // the cheek: the deep flank forward of the rooms, plated in two rakes that point at the throat
  const cheekTop = s.dorsal(J(0.22)) + u(66);
  p.slab(
    [
      [J(0.19), cheekTop],
      [J(0.36), gap.y0 - u(26)],
      [J(0.4), gap.y0 - u(14)],
      [J(0.35), gap.y0 + u(6)],
      [J(0.2), gap.y0 + u(6)],
    ],
    { tone: 3, c: 4, drop: 4 },
  );
  p.slab(
    [
      [J(0.13), gap.y1 + u(14)],
      [J(0.35), gap.y1 + u(14)],
      [J(0.4), gap.y1 + u(30)],
      [J(0.3), s.belly(J(0.3)) - u(20)],
      [J(0.13), s.belly(J(0.12)) - u(14)],
    ],
    { tone: 2, c: 4, drop: 4 },
  );
  yield;
  // the trench between the jaws, back to the breech: conduits, clamps, the barrel lying in it
  const breech = J(0.24);
  p.slab(rect(breech, gap.y0 + 2, gap.x0 + 8, gap.y1 - 2), { tone: 1, c: 1 });
  p.rect(breech + 2, gap.y0 + 3, gap.x0 + 6 - breech, gap.y1 - gap.y0 - 6, tone(HULL, 0), Z.recess);
  const muzzle = dawnMuzzle(s);
  const br0 = R(12 + 2 * k);
  p.tube(breech + 4, muzzle, yc, br0);
  for (let x = muzzle - 114 - 26; x > breech + 30; x -= 40)
    p.rect(x, yc - 3, 16, 6, OUTLINE, Z.recess);
  for (const dx of [114, 88, 62, 36])
    p.rect(muzzle - dx, yc - 3, dx === 36 ? 10 : 14, 6, OUTLINE, Z.recess);
  for (let x = muzzle - 5; x > breech + 10; x -= 26 * (x > muzzle - 110 ? 1 : 3)) {
    const near = x > muzzle - 8;
    p.slab(rect(x - (near ? 6 : 5), yc - br0 - (near ? 6 : 4), x + (near ? 4 : 5), yc + br0 + (near ? 6 : 4)), { tone: 3, c: 3 }); // prettier-ignore
  }
  p.slab([[breech - u(18), yc - u(24)], [breech + u(22), yc - u(20)], [breech + u(22), yc + u(20)], [breech - u(18), yc + u(24)]], { tone: 3, c: 5, drop: 3 }); // prettier-ignore

  yield;
  // the gallery's sponson and its armour
  p.slab(s.gallery, { tone: 3, c: 4, drop: 6 });

  // --- joints: few, long, and never at one spacing ------------------------------------------------------------------------
  for (let i = 0, x = 20; x < e3; i++, x += u(74) + R(hash(i, 1, 5) * u(110))) {
    const top = s.dorsal(x);
    p.seam(x, top + 5, x, top + deep(top) - 2);
    const h = hash(i, 4, 5);
    const named = x + u(62) > e1 + u(40) && x < e1 + (e2 - e1) * 0.75;
    if (h > 0.72 && x > deckLines[0]!.f && !named) p.slab(rect(x + 5, top + u(12), x + u(62), top + deep(top) - 5), { ramp: RUST, tone: 3, c: 2 }); // prettier-ignore
  }
  for (const f of [0.27, 0.52, 0.66, 0.8, 0.9]) {
    const x = J(f);
    p.seam(x, s.dorsal(x) + 4, x - u(16), gap.y0 - 3);
  }
  for (const f of [0.5, 0.63, 0.77, 0.87])
    p.seam(J(f), gap.y1 + 2, J(f) + u(12), s.belly(J(f)) - 2);
  p.seam(J(0.45), s.dorsal(J(0.45)) + u(24), s.tip - u(30), gap.y0 - u(16));
  // no-step edges and hatches on the jaws
  p.slab([[J(0.55), gap.y0 - u(26)], [J(0.74), gap.y0 - u(24)], [J(0.75), gap.y0 - u(10)], [J(0.55), gap.y0 - u(10)]], { tone: 2, c: 2 }); // prettier-ignore
  p.vent(R(J(0.57)), gap.y0 - u(21), R(bow * 0.13), u(8));
  p.slab([[s.tip - u(66), s.dorsal(s.tip - u(66)) + u(4)], [s.tip - u(30), s.dorsal(s.tip - u(30)) + u(2)], [s.tip - u(12), gap.y0 - u(16)], [s.tip - u(16), gap.y0 - 2], [s.tip - u(66), gap.y0 - 2]], { tone: 4, c: 3, drop: 3 }); // prettier-ignore
  p.slab([[gap.x1 - u(58), gap.y1 + 2], [gap.x1 - 2, gap.y1 + 2], [gap.x1 - 3, gap.y1 + u(18)], [gap.x1 - u(24), s.belly(gap.x1 - u(26)) - 3], [gap.x1 - u(58), s.belly(gap.x1 - u(58)) - 3]], { tone: 3, c: 3, drop: 2 }); // prettier-ignore

  yield;
  // --- detail in clusters -----------------------------------------------------------------------------------------------
  detail(p, s, k, deckLines, half);

  // the gallery's doors, numbered and banded; a Kindling leaves by any of them
  const gy = ih + R(26 * k);
  o.doors.forEach((d, i) => door(p, d.x, gy + 1, u(27), i, half));
  yield;
  // the keel: frames, the sleepers' lights in their rows
  const kd = (s.keel[4] as Pt)[1] - (s.keel[0] as Pt)[1];
  const [k0, k1, ky] = [(s.keel[0] as Pt)[0], (s.keel[1] as Pt)[0], (s.keel[0] as Pt)[1]];
  const bays_ = Math.max(4, R((k1 - k0) / (u(100) + 20)));
  for (let i = 1; i < (s.wreck ? 0 : bays_); i++) {
    const x = k0 + ((k1 - k0) * i) / bays_;
    p.seam(x, ky + 4, x, ky + kd - 5);
    p.seam(x + 1, ky + 4, x + 1, ky + kd - 5, 1);
    if (i % 2) stencilOn(p, String(10 + i), x + 8, ky + kd - u(18), G(4), k > 1.2 ? 2 : 1);
  }
  if (s.wreck) {
    // the sleepers' lights in the foot of the belly
    const [a, z] = [(s.keel[4] as Pt)[0] + u(16), (s.keel[3] as Pt)[0] - u(10)];
    for (let r = 0; r < 3; r++)
      for (let x = a; x < z; x += 6)
        if (hash(x, r, 17) > 0.3) p.rect(x, s.ih + u(16) + r * u(8), 2, 2, tone(AMBER, 1));
  }
  for (let r = 0; r < (s.wreck ? 0 : 4); r++)
    for (let x = k0 + u(34); x < k1 - u(40); x += 6) {
      const y = ky + R(kd * 0.26) + r * u(9);
      const h = hash(x, r, 17);
      if (h < 0.34 || p.get(x, y) !== G(2)) continue;
      p.rect(x, y, 2, 2, tone(AMBER, h > 0.93 ? 2 : 1));
    }

  yield;
  fittings(p, s, k, deckLines);
  yield;

  // --- half built: the plate that is not on yet -----------------------------------------------------------------------
  if (half) unfinished(p, s, k, deckLines);

  yield;
  // --- the hole in her flank --------------------------------------------------------------------------------------------
  cutaway(p, s, k, half);

  yield;
  if (s.wreck) {
    const hole = s.wreck;
    const mid = hole.reduce((a, q) => [a[0] + q[0] / 6, a[1] + q[1] / 6] as const, [0, 0] as const);
    const grow = (e: number): Pt[] =>
      hole.map((q) => [q[0] + Math.sign(q[0] - mid[0]) * e, q[1] + Math.sign(q[1] - mid[1]) * e]);
    p.slab(grow(9), { tone: 3, c: 2 });
    p.slab(grow(4), { tone: 1, c: 2 });
    const lo = new Map<number, number>();
    const hi = new Map<number, number>();
    p.fill(hole, (x, y) => {
      p.put(x, y, TRANSPARENT);
      if (!lo.has(x)) lo.set(x, y);
      hi.set(x, y);
    });
    // the frames that held, with the belt of plate still on them: she is torn open between them
    for (let x = R(iw * 0.21), i = 0; x < iw; x += 440, i++) {
      const w = 38 + R(20 * hash(i, 5, 7));
      const [t0, t1] = [lo.get(x), lo.get(x + w)];
      const [f0, f1] = [hi.get(x), hi.get(x + w)];
      if (t0 === undefined || t1 === undefined || f0 === undefined || f1 === undefined) continue;
      p.slab(
        [
          [x, t0 - 3],
          [x + w, t1 - 3],
          [x + w, f1 + 4],
          [x, f0 + 4],
        ],
        { tone: 2, c: 3 },
      );
      const mid = (t0 + Math.min(f0, f1)) / 2;
      const jag = 12 + R(40 * hash(i, 9, 7));
      p.slab([[x - jag, mid - 15], [x + w + 40, mid - 15], [x + w + 26, mid], [x + w + 48, mid + 16], [x - jag + 18, mid + 16], [x - jag + 8, mid + 3]], { tone: 3, c: 3, drop: 2 }); // prettier-ignore
      cluster(p, x + 2, mid - 10, w + 20, 12, 200 + i);
    }
  }

  // --- what stands on her ------------------------------------------------------------------------------------------------
  const gk = gunScale(k);
  for (const g of o.guns) gun(p, g.x, s.dorsal(g.x - 50 * gk) - R(23 * gk), gk);
  for (const x of [R(iw * 0.815), iw + R(bow * 0.1)]) mount(p, x, s.dorsal(x + 10));
  if (half) scaffold(p, s, k);

  yield;
  p.wear();
  yield;
  lights(p, s, k, bl, by0);
  outline(p);
  // the rooms' own box is left open, and the wrecked bays'
  for (let y = 0; y < ih; y++) {
    const i = p.at(0, y);
    p.b.px.fill(TRANSPARENT, i, i + iw);
  }
  return { b: p.b, x: size.x, y: size.y };
}

/** The Dawnbreaker's mouth: just inside the lower jaw's tip. */
export const dawnMuzzle = (s: HullShape): number => s.gap.x1 - 24;

function stencilOn(p: Plater, t: string, x: number, y: number, c: number, k = 1): void {
  stencil(p.b, t, R(x) + p.ox, R(y) + p.oy, c, k);
}

function door(p: Plater, cx: number, y: number, h: number, i: number, half: boolean): void {
  const w = 46;
  const x = R(cx) - 23;
  p.rect(x - 2, y - 1, w + 4, h + 2, G(0), Z.recess);
  p.rect(x, y, w, h, tone(HULL, 1), Z.recess);
  p.rect(x, y, w, 5, tone(HULL, 0), Z.recess);
  for (let j = 0; j < 4; j++)
    for (let q = 0; q < w; q++)
      p.put(x + q, y + j, ((q + j) >> 2) % 2 ? tone(ORANGE, 3) : OUTLINE, Z.recess);
  p.rect(x, y + 4, 1, h - 4, tone(ORANGE, 2), Z.recess);
  p.rect(x + w - 1, y + 4, 1, h - 4, tone(ORANGE, 1), Z.recess);
  const label = `K-${String(i * 2 + 1).padStart(2, '0')}`;
  stencilOn(p, label, R(cx) - (stencilWidth(label) >> 1), y + 7, tone(IVORY, 4));
  // the cradle
  p.rect(x + 5, y + h - 5, w - 10, 1, tone(HULL, 4), Z.recess);
  p.rect(x + 5, y + h - 4, w - 10, 1, tone(HULL, 2), Z.recess);
  for (const q of [11, w - 13]) p.rect(x + q, y + h - 10, 2, 5, tone(HULL, 3), Z.recess);
  if (!half || i % 3 !== 1) p.rect(x + 3, y + 8, 2, 2, tone(AMBER, 1), Z.recess);
}

/** Windows, hatches, vents and stencils on the terraces, the tower and the bow. */
function detail(
  p: Plater,
  s: HullShape,
  k: number,
  decks: readonly { a: number; f: number; y0: number; y1: number }[],
  half: boolean,
): void {
  const u = (v: number): number => R(v * k);
  const { iw } = s;
  const bow = s.tip - iw;
  // the bridge: one wide band of windows round the top deck
  const top = decks[3]!;
  const wy = top.y0 + u(12);
  const wh = Math.max(5, u(8));
  p.rect(top.a + u(12), wy - 2, top.f - top.a - u(18), wh + 4, G(0), Z.recess);
  for (let x = top.a + u(13); x < top.f - u(9); x += u(11)) {
    const w = Math.min(u(9), top.f - u(8) - x);
    p.rect(x, wy, w, wh, tone(LAMP, half ? 0 : 2), Z.recess);
    p.rect(x, wy + (wh >> 1), w, wh - (wh >> 1), tone(LAMP, half ? 0 : 1), Z.recess);
    if (half && hash(x, 1, 3) < 0.45) p.rect(x, wy, w, wh, tone(LAMP, 1), Z.recess);
  }
  // ports along the lower decks
  decks.slice(0, 3).forEach((d, i) => {
    const y = d.y0 + R((d.y1 - d.y0) * 0.52);
    const from = i === 0 ? d.a + u(20) : d.a + u(i === 1 ? 134 : 66);
    for (let x = from; x < d.f - u(14); x += u(11)) {
      const h = hash(x, i, 23);
      if (h < 0.34) continue;
      p.rect(x, y, 4, 3, h > 0.9 ? tone(LAMP, 2) : h > (half ? 0.62 : 0.45) ? tone(LAMP, 1) : tone(HULL, 1)); // prettier-ignore
    }
  });
  // the flame and the number on the tower
  const d2 = decks[2]!;
  const d1 = decks[1]!;
  const fl = u(40);
  flame(p, d2.a + u(9), d2.y0 + u(6), fl);
  stencilOn(p, 'CV-77', d1.a + u(58), d1.y0 + u(16), tone(IVORY, 5), Math.max(2, u(3)));
  // the terraces: missile hatches in two rows, vents, the name
  const T = s.terraces;
  const t1 = (T[0] as { y: number }).y;
  const hx = R(iw * 0.5) - u(150);
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 8; i++) {
      const x = hx + i * u(15);
      const y = t1 + u(9) + r * u(14);
      p.rect(x, y, u(11), u(10), G(1), Z.recess);
      p.rect(x + 1, y + 1, u(11) - 2, u(10) - 2, G(i % 5 === 3 ? 4 : 3), Z.recess);
      p.rect(x + 1, y + 1, u(11) - 2, 1, G(5), Z.recess);
      p.rect(x + u(5), y + u(5), 2, 1, tone(ORANGE, 3), Z.recess);
    }
  const name = 'EMBER IN THE DARK';
  const nk = k > 1.3 ? 3 : 2;
  stencilOn(p, name, R(iw * 0.5) + u(60), (T[1] as { y: number }).y + u(8), tone(IVORY, 4), Math.min(nk, stencilWidth(name, nk) > iw * 0.24 ? nk - 1 : nk)); // prettier-ignore
  p.vent(u(6), t1 + u(16), u(46), u(20));
  for (const f of [0.13, 0.24, 0.33]) p.box(R(iw * f), t1 + u(38), u(30), u(12), 2);
  // the number on the bow, where everybody sees it
  const bk = Math.max(3, u(6));
  const bx = iw + R(bow * 0.47);
  const mid = (s.dorsal(bx + stencilWidth('CV-77', bk) / 2) + s.gap.y0) / 2;
  stencilOn(p, 'CV-77', bx, mid - bk * 1.6, tone(IVORY, 5), bk);
  // conduits and hatches on the cheek
  const cy = s.dorsal(iw + bow * 0.24) + u(100);
  p.box(iw + bow * 0.235, cy, u(26), u(18), 2);
  p.vent(R(iw + bow * 0.235), R(cy + u(26)), u(34), u(12));
  const low = s.gap.y1 + u(30);
  for (let i = 0; i < 3; i++)
    p.box(iw + bow * 0.17 + i * u(24), low, u(17), u(24), i === 1 ? 3 : 2);
  p.vent(R(iw + bow * 0.17), R(low + u(34)), u(62), u(12));
}

/** Where the yard has not been yet. */
function unfinished(
  p: Plater,
  s: HullShape,
  k: number,
  decks: readonly { a: number; f: number; y0: number; y1: number }[],
): void {
  const u = (v: number): number => R(v * k);
  const { iw, gap } = s;
  const bow = s.tip - iw;
  const J = (f: number): number => iw + bow * f;
  const lie = (f: number, d: number): Pt => [J(f), s.dorsal(J(f)) + d];
  // the upper jaw is frames but for the plate that carries the number and the start of the next
  p.strip([lie(0.76, -2), [s.tip + 4, s.dorsal(s.tip) - 4], [s.tip + 4, gap.y0 + 2], [J(0.73), gap.y0 + 2]], { pitch: u(26), lean: 0.35 }); // prettier-ignore
  p.strip([lie(0.215, -2), lie(0.43, -2), lie(0.395, u(46)), lie(0.215, u(40))], { pitch: u(28), lean: 0.3 }); // prettier-ignore
  // the lower jaw is only a keelson and its frames
  p.strip([[J(0.44), gap.y1 - 1], [s.tip, gap.y1 - 1], [s.tip, s.live + 60], [J(0.4), s.live + 60]], { pitch: u(26), lean: -0.3 }); // prettier-ignore
  p.strip([[J(0.14), gap.y1 + u(62)], [J(0.3), gap.y1 + u(56)], [J(0.3), s.live + 60], [J(0.14), s.live + 60]], { pitch: u(26) }); // prettier-ignore
  // runs of the dorsal armour
  const belt = (a: number, b: number): void =>
    p.strip([[iw * a, s.dorsal(iw * a) - 3], [iw * b, s.dorsal(iw * b) - 3], [iw * b, s.dorsal(iw * b) + u(60)], [iw * a, s.dorsal(iw * a) + u(60)]], { pitch: u(27) }); // prettier-ignore
  belt(0.27, 0.345);
  belt(0.79, 0.865);
  // the block's forward upper corner, a run of the keel, the tower's top deck
  const [bx, by] = [(s.block[4] as Pt)[0], (s.block[3] as Pt)[1]];
  const bot = (s.block[6] as Pt)[1];
  const bl = (s.block[0] as Pt)[0];
  const bw = bx - bl;
  p.strip([[bl + bw * 0.2, by + (bot - by) * 0.545], [bl + bw * 0.74, by + (bot - by) * 0.545], [bl + bw * 0.74, by + (bot - by) * 0.7], [bl + bw * 0.2, by + (bot - by) * 0.7]], { pitch: u(24), blind: true }); // prettier-ignore
  p.strip([[bl + bw * 0.3, bot - u(34)], [bx + 4, bot - u(34)], [bx + 4, bot + 4], [bl + bw * 0.3, bot + 4]], { pitch: u(24) }); // prettier-ignore
  const [q0, q1, ky] = [(s.keel[0] as Pt)[0], (s.keel[1] as Pt)[0], (s.keel[0] as Pt)[1]];
  const at = (f: number): number => q0 + (q1 - q0) * f;
  p.strip([[at(0.62), ky + 2], [at(0.84), ky + 2], [at(0.84), ky + u(90)], [at(0.62), ky + u(90)]], { pitch: u(26) }); // prettier-ignore
  const d = decks[3]!;
  const e = decks[2]!;
  p.strip([[d.a + (d.f - d.a) * 0.52, d.y0 - 2], [d.f + u(60), d.y0 - 2], [d.f + u(60), d.y1 - 1], [d.a + (d.f - d.a) * 0.52, d.y1 - 1]], { pitch: u(20), lean: -0.6 }); // prettier-ignore
  p.strip([[e.f - u(40), e.y0 + 5], [e.f + u(60), e.y0 + 5], [e.f + u(60), e.y1 - 1], [e.f - u(40), e.y1 - 1]], { pitch: u(20), lean: -0.6 }); // prettier-ignore
  // fresh primer along the edges of what is on
  p.slab([lie(0.725, u(3)), lie(0.765, u(3)), [J(0.735), gap.y0 - 2], [J(0.695), gap.y0 - 2]], { ramp: RUST, tone: 3, c: 2 }); // prettier-ignore
  p.slab([[J(0.35), gap.y1 + u(14)], [J(0.43), gap.y1 + u(14)], [J(0.41), s.belly(J(0.4)) - 4], [J(0.35), s.belly(J(0.35)) - 4]], { ramp: RUST, tone: 3, c: 2 }); // prettier-ignore
}

/** The yard's poles and planks where the work goes on, with its lamps and tape. */
function scaffold(p: Plater, s: HullShape, k: number): void {
  const u = (v: number): number => R(v * k);
  const bow = s.tip - s.iw;
  const pole = (x: number, y0: number, y1: number): void => {
    p.rect(x, y0, 2, y1 - y0, tone(HAZARD, 1));
    p.rect(x + 2, y0, 1, y1 - y0, tone(HAZARD, 0));
  };
  const plank = (x0: number, x1: number, y: number): void => {
    p.rect(x0, y, x1 - x0, 3, tone(OLIVE, 4));
    p.rect(x0, y + 3, x1 - x0, 1, tone(OLIVE, 1));
  };
  const run = (x0: number, x1: number, y: (x: number) => number): void => {
    const step = u(42);
    for (let x = x0; x < x1; x += step) {
      const z = Math.min(x + step, x1);
      const Y = R(Math.min(y(x), y(z))) - u(16);
      pole(R(x), Y - u(12), R(y(x)));
      plank(R(x) - 2, R(z) + 2, Y);
      p.line(R(x), Y - u(10), R(z), Y - u(10), tone(HAZARD, 1));
    }
    pole(R(x1), R(y(x1)) - u(28), R(y(x1)));
  };
  run(s.iw + bow * 0.76, s.iw + bow * 0.9, s.dorsal);
  run(s.iw + bow * 0.24, s.iw + bow * 0.37, s.dorsal);
  // work lamps
  for (const f of [0.76, 0.9, 0.37]) {
    const x = R(s.iw + bow * f);
    const y = R(s.dorsal(x)) - u(30);
    p.rect(x - 2, y - 3, 6, 4, tone(LAMP, 2));
    p.rect(x - 1, y - 2, 4, 2, tone(LAMP, 3));
  }
  // tape across the open jaws
  for (let x = s.gap.x0 + u(6); x < s.gap.x1 - 30; x++) {
    const v = (x - s.gap.x0) / (s.gap.x1 - s.gap.x0);
    const y = R(s.gap.y0 + 3 + Math.sin(v * Math.PI) * 5);
    const on = (x >> 2) % 2;
    p.put(x, y, on ? tone(HAZARD, 2) : OUTLINE);
    p.put(x, y + 1, on ? tone(HAZARD, 1) : OUTLINE);
  }
}

/** The hole, its lip and what is seen in it beside the rooms. */
function cutaway(p: Plater, s: HullShape, k: number, half: boolean): void {
  const { iw, live: ih } = s;
  // the lip: plate cut back in two steps, thicker plates left standing on some runs of it
  p.slab(opening(s, k, 13), { tone: 3, c: 2 });
  const n = Math.max(3, R(iw / 190));
  for (let i = 0; i < n; i++) {
    if (hash(i, 8, 61) > 0.6) continue;
    const x0 = (iw * (i + 0.12)) / n;
    const x1 = x0 + (iw / n) * (0.4 + 0.35 * hash(i, 9, 61));
    const y = -R(topCut(s, i, n)) - 10;
    p.slab([[x0, y - 9], [x0 + 6, y - 14], [x1 - 6, y - 14], [x1, y - 9], [x1, y + 6], [x0, y + 6]], { tone: 3, c: 3, drop: 2 }); // prettier-ignore
    for (let x = x0 + 9; x < x1 - 6; x += 18) p.rect(x, y - 2, 2, 2, G(1));
  }
  p.slab(opening(s, k, 6), { tone: 2, c: 2 });
  // bolts in the ledge
  const dark = tone(HULL, 0);
  p.fill(opening(s, k, 0), (x, y) => p.put(x, y, dark, Z.recess));
  // rib ends, a duct and conduits in the shadow over and under the rooms
  const inside = (x: number, y: number, c: number): void => {
    const i = p.at(x, y);
    if (i >= 0 && p.zone[i] === Z.recess && p.b.px[i] === dark) p.b.px[i] = c;
  };
  for (let x = -14; x < iw; x++) {
    const rib = (x + 30) % 44;
    for (let y = -60; y < -8; y++) {
      if (rib < 7) inside(x, y, tone(HULL, rib < 1 ? 4 : rib < 5 ? 2 : 1));
      else if (y > -30 && y < -19)
        inside(x, y, tone(HULL, y < -28 ? 4 : y < -25 ? 3 : y < -21 ? 2 : 1)); // prettier-ignore
      else if (y > -42 && y < -39) inside(x, y, tone(RUST, y < -40 ? 3 : 1));
    }
    for (let y = ih; y < ih + 20; y++) if (rib < 7) inside(x, y, tone(HULL, rib < 1 ? 3 : 1));
  }
  p.rect(-10, -8, iw + 10, 1, tone(OLIVE, 3), Z.recess);
  p.rect(-10, -7, iw + 10, 2, tone(OLIVE, 1), Z.recess);
  p.rect(-10, -4, iw + 10, 1, tone(ORANGE, 1), Z.recess);
  // the bays nobody has fitted out: frames, a bare deck, a work lamp; half built, space behind them
  bays(s).forEach((w, l) => {
    const y0 = l * PITCH;
    const floor = y0 + ROOM;
    p.fill(opening(s, k, 0), (x, y) => {
      if (x < iw || y < y0 - 40 || y > floor + 44) return;
      const dx = x - iw;
      let c = tone(HULL, y > floor + 5 ? 0 : 1);
      if (y >= floor && y < floor + 6) c = tone(HULL, y === floor ? 5 : y < floor + 3 ? 3 : 1);
      else if (dx < 7) c = tone(HULL, dx < 1 ? 4 : dx < 5 ? 3 : 1);
      else if (y < floor) {
        const r = (dx + 4) % 38;
        if (r < 6) c = tone(HULL, r < 1 ? 4 : r < 4 ? 3 : 2);
        else if ((y - y0 + 200) % 44 < 3) c = tone(HULL, 2);
        else if (y > floor - 16) c = tone(HULL, 2);
        else if (
          half &&
          r > 8 &&
          r < 35 &&
          (y - y0 + 200) % 44 > 5 &&
          (y - y0 + 200) % 44 < 42 &&
          hash(((dx + 4) / 38) | 0, ((y - y0 + 200) / 44) | 0, 91 + l) < 0.62
        ) {
          // prettier-ignore
          p.put(x, y, TRANSPARENT);
          return;
        }
      } else if ((x + y) % 22 < 3 || (x - y + 4400) % 22 < 3) c = tone(HULL, 2);
      p.put(x, y, c, Z.recess);
    });
    if (w > 60) {
      const x = iw + 24;
      p.rect(x, y0 + 14, 8, 3, tone(LAMP, 2), Z.recess);
      p.rect(x + 1, y0 + 17, 6, 1, tone(LAMP, 1), Z.recess);
      p.line(x + 26, y0 + 20, x + 30, y0 + 78, tone(ORANGE, 1));
      p.box(iw + 14, floor - 18, 22, 18, 3, OLIVE);
      p.box(iw + 20, floor - 30, 14, 12, 2, OLIVE);
    }
  });
}

function lights(p: Plater, s: HullShape, k: number, bl: number, by0: number): void {
  const m = s.masts[0] as { x: number; y0: number };
  p.rect(m.x - 1, m.y0 - 1, 5, 3, tone(ALERT, 2));
  p.rect(s.tip - R(14 * k), s.dorsal(s.tip - R(14 * k)) - 1, 4, 3, tone(GREEN, 4));
  p.rect(bl + 8, by0 + R(30 * k), 4, 4, tone(AMBER, 2));
  p.rect(s.iw * 0.02, (s.terraces[0] as { y: number }).y - 1, 4, 3, tone(AMBER, 2));
}

/** One dark px round everything. */
function outline(p: Plater): void {
  const { px } = p.b;
  const { w, h } = p;
  const add: number[] = [];
  for (let i = 0; i < px.length; i++) {
    if (px[i] !== TRANSPARENT) continue;
    const x = i % w;
    if ((x > 0 && px[i - 1]) || (x < w - 1 && px[i + 1]) || (i >= w && px[i - w]) || (i < w * (h - 1) && px[i + w])) add.push(i); // prettier-ignore
  }
  for (const i of add) px[i] = OUTLINE;
}

export const gunScale = (k: number): number => Math.min(1.5, 0.35 + 0.65 * k);
