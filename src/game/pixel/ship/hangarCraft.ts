/**
 * The craft a tall Hangar can hold (all but the wing's also in repair, work stands about them) (bible: "Two Kindlings, never sixteen"), each a picture of its own standing on the point
 * at the middle of its foot: K-01 and K-02 whole, on the mend and burnt; a Flint (fighter), a Lantern (carrier), and the
 * ground vehicles of ./groundwar.ts. Before the Fall the wing's sixteen stand nose out, their wings folded, four to a
 * hangar. Sculpted with the rig, side on from a little above. DOM-free and deterministic.
 */
import { PixelBuffer } from '../buffer';
import {
  AMBER,
  FLASH,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  LAMP,
  ORANGE,
  OUTLINE,
  RUST,
  SCREEN,
  TRANSPARENT,
  type Ramp,
} from '../palette';
import { stencil, stencilWidth, tn } from '../ember/marks';
import { PLATE } from '../ember/side';
import { I3, cross, makeCam, norm, renderPrims, rotX, rotY, rotZ, type Cam, type Prim, type V3 } from '../rig'; // prettier-ignore
import { hash } from '../tiles';
import { hangarUnit, type HangarUnit } from './groundwar';

export type KindlingState = 'whole' | 'repair' | 'burnt';
/** How high over the floor a Kindling stands in her cradle, so that hands can work under her. */
export const CRADLE = 54;
/** A picture and the point of it that stands on the floor or the rack. */
export interface Craft {
  buf: PixelBuffer;
  ax: number;
  ay: number;
}

const parts = new Map<string, number>();
const part = (name: string): number => {
  if (!parts.has(name)) parts.set(name, 8800 + parts.size);
  return parts.get(name)!;
};
const box = (c: V3, s: V3, ramp: Ramp, name: string, x: Partial<Prim> = {}): Prim => ({
  shape: 'box',
  c,
  size: s,
  rot: I3,
  ramp,
  part: part(name),
  round: 0.5,
  ...x,
});
const ell = (c: V3, s: V3, ramp: Ramp, name: string, x: Partial<Prim> = {}): Prim => ({
  ...box(c, s, ramp, name, x),
  shape: 'ell',
});
/** A round length lying along x: radius, half length. */
const tube = (c: V3, r: number, h: number, ramp: Ramp, name: string, x: Partial<Prim> = {}): Prim => ({ ...box(c, [r, h, 0], ramp, name, x), shape: 'cap', rot: [[0, 0, 1], [0, 1, 0], [1, 0, 0]] }); // prettier-ignore

function view(yaw: number, pitch: number): Cam {
  const right: V3 = [Math.cos(yaw), -Math.sin(yaw), 0];
  const dir: V3 = [
    -Math.sin(yaw) * Math.cos(pitch),
    -Math.cos(yaw) * Math.cos(pitch),
    -Math.sin(pitch),
  ];
  return makeCam(right, norm(cross(dir, right)));
}
const SIDE = view(0.34, 0.2);
/** Nose out, a little to one side. */
const NOSE = view(1.36, 0.16);

/** Crop to what is drawn; the foot is its lowest row, the middle its anchor. */
function fitted(b: PixelBuffer): Craft {
  let [x0, y0, x1, y1] = [b.w, b.h, 0, 0];
  for (let y = 0; y < b.h; y++)
    for (let x = 0; x < b.w; x++)
      if (b.get(x, y) !== TRANSPARENT)
        [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)]; // prettier-ignore
  const buf = new PixelBuffer(Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  buf.blit(b, -x0, -y0);
  return { buf, ax: buf.w >> 1, ay: buf.h };
}

/**
 * A Kindling as she stands in a hangar: the ship of ember/kindling.ts at five times the size, with what is only seen from so
 * near. `folded` puts her wings up.
 */
function kindling(folded: boolean, bare: boolean): Prim[] {
  const G = PLATE;
  const skin = bare ? HULL : G;
  const out: Prim[] = [
    box([-1, 0, 0], [12, 6.4, 4], G, 'body', { round: 1.6, rim: true }),
    box([4, 0, 2.2], [6, 6.7, 1.7], skin, 'belt', { round: 0.4, rim: true }),
    box([-9, 0, -1.6], [4.2, 6.8, 2], G, 'aftbelt', { round: 0.4, rim: true }),
    box([14, 0, -0.6], [5.4, 5.2, 3.1], G, 'nose', { round: 2, rot: rotY(0.28), rim: true }),
    box([17.4, 0, -1.4], [2.6, 3.4, 2], G, 'beak', { round: 1, rot: rotY(0.28), rim: true }),
    box([9.6, 0, 0.2], [0.8, 6.8, 4.2], ORANGE, 'band', { round: 0.4, lo: 2, hi: 3 }),
    box([6.4, 0, 4.8], [4.4, 3.9, 1.6], G, 'bridge', { round: 0.6, rim: true }),
    box([10.3, 0, 5], [0.8, 3.5, 0.55], SCREEN, 'glass', { glow: bare ? 0 : 2, round: 0 }),
    box([4.6, 0, 6.8], [1.8, 2.2, 0.7], G, 'mast', { round: 0.3 }),
    box([-4.4, 0, 4.7], [7.4, 2.4, 1.1], G, 'spine', { round: 0.6, rim: true }),
    box([-10, 0, 8.6], [4.2, 0.7, 4.6], G, 'fin', { round: 0.3, rot: rotY(-0.42), rim: true }),
    ell([11.6, 0, -4.2], [2.2, 2.2, 1.5], GUN, 'turret'),
    tube([16.6, 0.9, -4.7], 0.5, 3.6, GUN, 'gun1'),
    tube([16.6, -0.9, -4.7], 0.5, 3.6, GUN, 'gun2'),
  ];
  for (const s of [1, -1]) {
    const n = s > 0 ? 'R' : 'L';
    out.push(
      tube([-14, 3.6 * s, 0], 2.7, 2.6, GUN, `eng${n}`),
      tube([-16.6, 3.6 * s, 0], 3, 0.5, G, `hoop${n}`),
      ell([-17.9, 3.6 * s, 0], [0.6, 1.9, 1.9], HULL, `cold${n}`, { glow: 1 }),
    );
    if (folded)
      out.push(
        box([-3, 7.6 * s, 4.2], [6, 0.8, 6], G, `wing${n}`, { round: 0.3, rot: rotX(-0.16 * s), rim: true }), // prettier-ignore
        box([-3, 7.4 * s, 9.6], [6.1, 0.9, 0.6], ORANGE, `edge${n}`, { round: 0.2, rot: rotX(-0.16 * s), lo: 2, hi: 3 }), // prettier-ignore
      );
    else
      out.push(
        box([-3, 10.6 * s, -1.2], [6.2, 5.6, 0.9], bare && s < 0 ? HULL : G, `wing${n}`, { round: 0.3, rot: rotZ(0.35 * s), rim: true }), // prettier-ignore
        box([-6, 15.6 * s, -2.8], [3.4, 0.7, 2.2], G, `tip${n}`, { round: 0.3 }),
      );
  }
  // her crew decks: a row of ports each side
  for (let x = -12; x <= 3; x += 2.4)
    for (const s of [1, -1])
      if (hash(x + 20, s + 1, 5) > 0.25)
        out.push(box([x, 6.7 * s, 0.6], [0.4, 0.3, 0.35], LAMP, `port${x}`, { glow: bare ? 0 : 1, round: 0 })); // prettier-ignore
  return out;
}

/** White figures on a dark plate, `k` px to a dot. */
function number(b: PixelBuffer, n: number, x: number, y: number, k: number, faded = false): void {
  const s = String(n).padStart(2, '0');
  const w = stencilWidth(s, k);
  b.rect(x - k, y - k, w + k * 2, 7 * k, tn(PLATE, 1));
  stencil(b, s, x, y, tn(IVORY, faded ? 2 : 5), k);
}

/** Lighter by one, so that a craft stands off the hangar's dark wall. */
const LIFT = new Map(PLATE.map((c, i) => [c, PLATE[Math.min(PLATE.length - 1, i + 1)] as number]));
const lifted = (b: PixelBuffer): PixelBuffer => {
  b.px.forEach((c, i) => {
    const l = LIFT.get(c);
    if (l !== undefined && c !== PLATE[0]) b.px[i] = l;
  });
  return b;
};

/** The joints and odd panels of a big hull, laid over its flat plates. */
function panels(b: PixelBuffer, pw: number, ph: number, seed: number): void {
  const was = b.px.slice();
  for (let y = 0; y < b.h; y++) {
    const r = Math.floor(y / ph);
    for (let x = 0; x < b.w; x++) {
      const t = PLATE.indexOf(was[y * b.w + x] as number);
      if (t < 2) continue;
      const u = x + Math.floor(hash(r, seed, 21) * pw);
      const q = Math.floor(u / pw);
      const h = hash(q, r, seed + 40);
      const edge = (y % ph === 0 && h > 0.3) || (u % pw === 0 && h > 0.45);
      const lit = u % pw === 1 && h > 0.45;
      const dark = h < 0.22;
      if (edge || dark || lit) b.set(x, y, tn(PLATE, t + (edge || dark ? -1 : 1)));
    }
  }
}

/** Plates taken off: the frames and stringers under them, a new sheet in primer beside the hole. */
function opened(b: PixelBuffer, x0: number, y0: number, w: number, h: number): void {
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) {
      const t = PLATE.indexOf(b.get(x, y));
      if (t < 1) continue;
      const edge = x === x0 || y === y0;
      const c = x >= x0 + w - (w >> 2) ? tn(RUST, y % 9 === 0 ? 1 : 3) : edge ? OUTLINE : (x - x0) % 9 < 2 ? tn(HULL, 5) : (y - y0) % 8 < 1 ? tn(HULL, 4) : tn(HULL, 0); // prettier-ignore
      b.set(x, y, c);
    }
}
/** A work stand from the floor up: two uprights, braces, a plank with a rail to a level, a lamp on its mast. */
function stand(
  b: PixelBuffer,
  x: number,
  top: number,
  floor: number,
  w: number,
  lift: number,
): void {
  for (const q of [x, x + w - 4]) {
    b.rect(q, top, 4, floor - top, OUTLINE);
    b.rect(q + 1, top, 2, floor - top, tn(HULL, 5));
  }
  for (let y = floor - lift; y > top + 6; y -= lift) {
    for (let i = 4; i < w - 4; i++) {
      const at = y + Math.round(((lift - 6) * (i - 4)) / (w - 8)) + 4;
      if (at < floor) b.set(x + i, at, tn(HULL, 4));
    }
    b.rect(x - 3, y, w + 6, 5, OUTLINE);
    b.rect(x - 2, y + 1, w + 4, 2, tn(HAZARD, 2));
    b.rect(x - 2, y + 3, w + 4, 1, tn(HAZARD, 0));
  }
  b.rect(x, top, w, 2, tn(HAZARD, 1));
  const l = x + (w >> 1) - 4;
  b.rect(l + 3, top - 5, 2, 5, OUTLINE);
  b.rect(l, top - 10, 8, 6, OUTLINE);
  b.rect(l + 1, top - 9, 6, 4, tn(AMBER, 3));
  b.rect(l + 2, top - 8, 3, 2, tn(LAMP, 5));
}
/** A torch at work. */
function torch(b: PixelBuffer, x: number, y: number): void {
  for (const [dx, dy] of [[-3, -1], [3, -2], [-2, 3], [4, 4], [1, 6], [-5, 5]] as const) b.set(x + dx, y + dy, tn(AMBER, 3)); // prettier-ignore
  b.rect(x - 1, y - 2, 3, 5, tn(FLASH, 3));
  b.rect(x - 2, y - 1, 5, 3, tn(FLASH, 3));
  b.set(x, y, tn(IVORY, 5));
}
/** The same craft laid up: `up` px more over it for the stand's lamp. */
function laidUp(c: Craft, up: number, work: (b: PixelBuffer, floor: number) => void): Craft {
  const buf = new PixelBuffer(c.buf.w, c.buf.h + up);
  buf.blit(c.buf, 0, up);
  work(buf, c.ay + up);
  return { buf, ax: c.ax, ay: c.ay + up };
}

const cache = new Map<string, Craft>();
const once = (key: string, f: () => Craft): Craft => {
  const had = cache.get(key) ?? f();
  cache.set(key, had);
  return had;
};

/** K-01 or K-02 standing in her cradle, nose to the right: whole, opened up for the refit, or as the fight left her. */
export function parkedKindling(n: number, state: KindlingState): Craft {
  return once(`k.${n}.${state}`, () => {
    const [w, h] = [340, 190];
    const b = renderPrims(kindling(false, state !== 'whole'), {
      w,
      h,
      ox: 170,
      oy: 108,
      scale: 6.4,
      cam: SIDE,
      steps: 260,
    });
    if (state !== 'burnt') lifted(b);
    panels(b, 20, 11, n);
    number(b, n, 184, 98, 4, state === 'burnt');
    // plate joints, a hatch, the rows of bolts a crew walks past
    const on = (x: number, y: number, c: number): void => {
      if (PLATE.includes(b.get(x, y))) b.set(x, y, c);
    };
    for (const [x, y0, y1] of [
      [112, 90, 134],
      [150, 92, 136],
      [214, 94, 138],
      [262, 98, 130],
    ] as const)
      // prettier-ignore
      for (let y = y0; y < y1; y++) on(x + ((y - y0) >> 4), y, tn(PLATE, 1));
    for (let x = 96; x < 250; x += 8) on(x, 121, tn(PLATE, 1));
    if (state === 'repair') {
      // ribs where the plate is off, new primer, a chalked stripe
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const t = HULL.indexOf(b.get(x, y));
          if (t > 0) b.set(x, y, tn(HULL, x % 11 < 3 ? 5 : y % 13 < 2 ? 4 : Math.max(0, t - 2)));
        }
      for (let y = 100; y < 122; y++) for (let x = 118; x < 148; x++) on(x, y, tn(RUST, y < 103 ? 4 : 3)); // prettier-ignore
      for (let i = 0; i < 12; i++) on(228 + i * 2, 118 - (i >> 1), tn(HAZARD, 2));
      opened(b, 84, 62, 62, 34);
      opened(b, 226, 96, 40, 26);
      // the stands reach down past her cradle to the floor
      const c = fitted(b);
      const buf = new PixelBuffer(c.buf.w, c.buf.h + CRADLE);
      buf.blit(c.buf, 0, 0);
      stand(buf, 78, 44, buf.h, 30, 38);
      stand(buf, 228, 72, buf.h, 24, 38);
      torch(buf, 106, 62);
      return { ...c, buf };
    }
    if (state === 'burnt') {
      const holes = [[128, 104, 20], [226, 108, 15], [168, 78, 11], [92, 116, 13]] as const; // prettier-ignore
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const c = b.get(x, y);
          if (c === TRANSPARENT) continue;
          let d = 9;
          for (const [cx, cy, r] of holes)
            d = Math.min(d, (Math.hypot(x - cx, (y - cy) * 1.2) + 5 * hash(x >> 2, y >> 2, n)) / r);
          const t = PLATE.indexOf(c);
          if (d < 1) b.set(x, y, x % 9 < 2 ? tn(HULL, 4) : y % 11 < 2 ? tn(HULL, 3) : tn(HULL, 0));
          else if (d < 1.12) b.set(x, y, tn(PLATE, x + y > 210 ? 4 : 0));
          else if (t > 0)
            b.set(x, y, tn(PLATE, Math.max(0, t - (d < 2 || hash(x >> 3, y >> 2, 4) < 0.35 ? 2 : 1)))); // prettier-ignore
          else if (ORANGE.includes(c)) b.set(x, y, tn(RUST, 2));
          // the fin is gone
          if (y < 62 + 9 * hash(x >> 2, n, 3) && x < 130) b.set(x, y, TRANSPARENT);
        }
    }
    return fitted(b);
  });
}

/** One of the sixteen as they stood in their racks before the Fall: nose out, wings folded. */
export function rackedKindling(n: number): Craft {
  return once(`r.${n}`, () => {
    const b = lifted(
      renderPrims(kindling(true, false), { w: 180, h: 160, ox: 90, oy: 96, scale: 6.4, cam: NOSE, steps: 260 }), // prettier-ignore
    );
    panels(b, 17, 10, 3);
    number(b, n, 90 - 8, 93, 2);
    return fitted(b);
  });
}

/** A Flint: two seats, one engine, a gun under each wing root. Built aboard, so no two panels match. */
export function parkedFlint(i = 0, repair = false): Craft {
  if (repair)
    return once(`flint.${i % 2}.repair`, () =>
      laidUp(parkedFlint(i), 8, (b, floor) => {
        opened(b, 34, floor - 36, 26, 16);
        stand(b, 78, floor - 44, floor, 20, 20);
        torch(b, 62, floor - 26);
      }),
    );
  return once(`flint.${i % 2}`, () => {
    const G = PLATE;
    const b = renderPrims(
      [
        box([0, 0, 0], [9, 2.4, 2.1], G, 's.body', { round: 1.4, rim: true }),
        box([11, 0, -0.4], [4.4, 1.7, 1.4], G, 's.nose', { round: 1.2, rot: rotY(0.12), rim: true }), // prettier-ignore
        box([-2, 0, 1.2], [6, 3.2, 0.9], i % 2 ? RUST : G, 's.back', { round: 0.4, rim: true }),
        ell([5.6, 0, 2.2], [3.6, 1.5, 1.6], SCREEN, 's.glass', { glow: 2 }),
        ell([1.6, 0, 2.6], [2.4, 1.4, 1.5], SCREEN, 's.glass2', { glow: 1 }),
        tube([-9.4, 0, 0.2], 2.1, 2, GUN, 's.eng'),
        tube([-11.6, 0, 0.2], 2.4, 0.4, G, 's.hoop'),
        ...[1, -1].flatMap((s) => [
          box([-3, 5.6 * s, -0.4], [3.6, 4, 0.5], s > 0 ? ORANGE : G, `s.wing${s}`, { round: 0.2, rot: rotZ(0.4 * s), lo: 2, hi: 4 }), // prettier-ignore
          box([-8.4, 2.4 * s, 3.4], [2, 0.4, 2.2], G, `s.fin${s}`, { round: 0.2, rot: rotY(-0.4), rim: true }), // prettier-ignore
          tube([5, 2.8 * s, -1.5], 0.45, 3.6, GUN, `s.gun${s}`),
        ]),
        // its legs
        box([8, 0, -3.4], [0.4, 0.4, 1.8], HULL, 's.leg'),
        box([-5, 2, -3.4], [0.5, 0.4, 1.8], HULL, 's.legR'),
        box([-5, -2, -3.4], [0.5, 0.4, 1.8], HULL, 's.legL'),
      ],
      { w: 150, h: 80, ox: 74, oy: 44, scale: 4.3, cam: SIDE, steps: 240 },
    );
    return fitted(lifted(b));
  });
}

/** A Lantern: an unarmed lifter, a lit hold between two pairs of engines, its ramp to the rear. */
export function parkedLantern(repair = false): Craft {
  if (repair)
    return once('lantern.repair', () =>
      laidUp(parkedLantern(), 4, (b, floor) => {
        opened(b, 66, floor - 78, 52, 30);
        opened(b, 160, floor - 62, 34, 26);
        stand(b, 118, floor - 90, floor, 26, 28);
        torch(b, 110, floor - 56);
      }),
    );
  return once('lantern', () => {
    const G = PLATE;
    const b = renderPrims(
      [
        box([-2, 0, 0], [15, 5, 4.4], G, 'l.body', { round: 1.4, rim: true }),
        box([-2, 5.1, 0.4], [9.5, 0.3, 2.6], LAMP, 'l.hold', { glow: 1, round: 0 }),
        ...[-9, -4.4, 0.2, 4.8].map((x, i) =>
          box([x, 5.5, 0.4], [0.5, 0.3, 2.9], G, `l.rib${i}`, { round: 0 }),
        ),
        box([15.4, 0, -0.6], [4, 4.4, 3.4], G, 'l.nose', { round: 1.8, rot: rotY(0.25), rim: true }), // prettier-ignore
        box([14.8, 0, 2.6], [2.8, 3.8, 1], SCREEN, 'l.glass', { glow: 2, round: 0.4 }),
        box([10.4, 0, 0], [0.8, 5.3, 4.6], ORANGE, 'l.band', { round: 0.3, lo: 2, hi: 3 }),
        box([-15.5, 0, 5], [3.6, 0.6, 3.6], G, 'l.fin', { round: 0.3, rot: rotY(-0.4), rim: true }),
        box([-18.6, 0, -2.6], [3.2, 4, 0.5], G, 'l.ramp', { round: 0.2, rot: rotY(-0.5) }),
        ...[1, -1].flatMap((s) =>
          [-11, 8].flatMap((x) => [
            box([x, 7 * s, 3.2], [2.2, 2.4, 0.7], G, `l.arm${x}${s}`, { round: 0.2 }),
            box([x, 9.6 * s, 2.6], [3.8, 2, 2.4], GUN, `l.pod${x}${s}`, { round: 1.2, rim: true }),
            box([x, 9.6 * s, 0], [2.6, 1.4, 0.5], HULL, `l.jet${x}${s}`, { round: 0.2 }),
          ]),
        ),
        ...[-12, 9].map((x) => box([x, 3, -5.6], [1, 0.8, 1.8], HULL, `l.leg${x}`)),
      ],
      { w: 260, h: 120, ox: 128, oy: 64, scale: 5.1, cam: SIDE, steps: 240 },
    );
    panels(lifted(b), 19, 9, 8);
    return fitted(b);
  });
}

/** A ground vehicle or drone, on its own point; in repair on its stand's near side, a panel off and a torch at it. */
export function parkedUnit(u: HangarUnit, repair = false): Craft {
  if (repair)
    return once(`u.${u}.repair`, () =>
      laidUp(parkedUnit(u), 4, (b, floor) => {
        stand(b, 4, floor - 40, floor, 18, 18);
        // what has come off it, on the deck
        b.rect(61, floor - 5, 16, 5, OUTLINE);
        b.rect(62, floor - 4, 14, 2, tn(RUST, 3));
        torch(b, 28, floor - 12);
      }),
    );
  return once(`u.${u}`, () => {
    const buf = hangarUnit(u);
    return { buf, ax: buf.w >> 1, ay: buf.h - 1 };
  });
}
