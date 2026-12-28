/**
 * The craft a Hangar can hold (all in repair too, work stands about them) (bible: "Two Kindlings, never sixteen"), each a
 * picture of its own standing on the point at the middle of its foot: K-01 and K-02 (./frigate.ts) whole, on the mend and
 * burnt; a Flint (fighter), a Lantern (carrier), and the ground vehicles of ./groundwar.ts. All side on from a little above, bow
 * to the right, at one scale. DOM-free and deterministic.
 */
import { G, Plater, tone, Z } from '../ember/plater';
import { stencil } from '../ember/marks';
import { PixelBuffer } from '../buffer';
import { AMBER, FLASH, GUN, HAZARD, HULL, IVORY, LAMP, ORANGE, OUTLINE, RUST, SCREEN, TRANSPARENT } from '../palette'; // prettier-ignore
import { FRIGATE, Wright, frigate, opened, rimmed } from './frigate';
import { hangarUnit, type HangarUnit } from './groundwar';

const tn = tone;
export type KindlingState = 'whole' | 'repair' | 'burnt';
/** A picture and the point of it that stands on the floor or the rack. */
export interface Craft {
  buf: PixelBuffer;
  ax: number;
  ay: number;
}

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

/** How high over a Hangar's floor a Kindling's keel lies in her dock, so that hands can work under her. */
export const DOCK = 40;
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
/** The same craft laid up: `up` px more over it for the stand's lamp, `down` under it for the legs. */
function laidUp(
  c: Craft,
  up: number,
  down: number,
  work: (b: PixelBuffer, floor: number) => void,
): Craft {
  const buf = new PixelBuffer(c.buf.w, c.buf.h + up + down);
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

/**
 * K-01 or K-02 lying in her dock: whole, opened up for the refit, or as the fight left her. Her keel is her foot; the work
 * stands about her reach down past it to the floor.
 */
export function parkedKindling(n: number, state: KindlingState): Craft {
  return once(`k.${n}.${state}`, () => {
    const c = { buf: frigate(n, state), ax: FRIGATE.ax, ay: FRIGATE.ay };
    if (state !== 'repair') return c;
    return laidUp(c, 0, DOCK, (b, keel) => {
      stand(b, 206, keel - 122, keel + DOCK, 46, 32);
      stand(b, 398, keel - 108, keel + DOCK, 40, 32);
      torch(b, 258, keel - 66);
      torch(b, 436, keel - 34);
    });
  });
}
/** One of the sixteen as they lay in their racks before the Fall. */
export const rackedKindling = (n: number): Craft => parkedKindling(n, 'whole');

const FLINT = { w: 164, h: 62, x: 8, y: 6 };
/**
 * A Flint, the space fighter: a long needle of a nose, two seats one behind the other, wings swept back, an engine in each of
 * the two booms that carry her fins. Built aboard, so no two have the same odd panel.
 */
export function parkedFlint(i = 0, repair = false): Craft {
  const odd = i % 2;
  if (repair)
    return once(`flint.${odd}.repair`, () =>
      laidUp(parkedFlint(i), 10, 0, (b, floor) => {
        opened(b, 44, floor - 27, 30, 11);
        stand(b, 84, floor - 44, floor, 22, 20);
        torch(b, 78, floor - 22);
      }),
    );
  return once(`flint.${odd}`, () => {
    const p = new Plater(FLINT.w, FLINT.h, FLINT.x, FLINT.y);
    const h = new Wright(p, true, 1, 1);
    // the far boom, its fin and wing
    h.slab([[48, 17], [22, 3], [12, 3], [26, 17]], 2, 1, 0); // prettier-ignore
    h.bell(2, 15, 4, 0, 6);
    h.slab([[8, 11], [58, 11], [66, 15], [58, 20], [8, 20]], 2, 2, 0); // prettier-ignore
    h.slab([[14, 12], [6, 1], [13, 1], [27, 12]], 2, 1, 0); // prettier-ignore
    // her legs
    for (const [x, y] of [
      [30, 34],
      [62, 34],
      [116, 32],
    ] as const) {
      p.rect(x, y, 3, 14, tn(HULL, 4));
      p.rect(x - 4, 46, 11, 3, tn(HULL, 2));
    }
    // the body, drawn out into the nose
    h.slab([[42, 18], [62, 14], [100, 14], [122, 20], [152, 27], [152, 29], [118, 34], [44, 34]], 4, 2, 0); // prettier-ignore
    h.slab([[42, 25], [112, 25], [152, 28], [118, 34], [44, 34]], 3, 1, 0); // prettier-ignore
    p.seam(112, 18, 112, 33);
    p.seam(136, 24, 136, 31);
    p.rect(88, 28, 14, 3, G(1), Z.recess);
    // two seats under glass
    const glass = (x0: number, x1: number, top: number): void => {
      h.slab([[x0, 15], [x0 + 5, top], [x1 - 7, top], [x1, 16]], 2, 1, 0); // prettier-ignore
      p.fill([[x0 + 2, 15], [x0 + 6, top + 1], [x1 - 8, top + 1], [x1 - 2, 15]], (x, y) => p.put(x, y, tn(SCREEN, x + y < x0 + top + 13 ? 3 : 2))); // prettier-ignore
    };
    glass(64, 86, 7);
    glass(84, 110, 9);
    // the near wing, swept, over the boom
    h.bell(-1, 29, 5, 0, 7);
    h.slab([[4, 23], [60, 23], [74, 28], [60, 35], [4, 35]], 3, 2, 2); // prettier-ignore
    h.slab([[4, 23], [60, 23], [70, 26], [4, 27]], odd ? 4 : 5, 1, 0); // prettier-ignore
    p.vent(10, 29, 16, 5);
    h.slab([[10, 24], [0, 5], [9, 5], [27, 24]], 4, 1, 2); // prettier-ignore
    p.fill([[1, 6], [9, 6], [14, 11], [4, 11]], (x, y) => p.on(x, y, tn(ORANGE, y < 8 ? 4 : 3))); // prettier-ignore
    h.slab([[92, 27], [66, 27], [18, 42], [18, 44], [38, 44]], 4, 1, 2); // prettier-ignore
    p.fill([[38, 36], [54, 31], [48, 41], [36, 45], [16, 45], [18, 42]], (x, y) => p.on(x, y, tn(ORANGE, y < 40 ? 4 : 3))); // prettier-ignore
    if (odd) h.slab([[34, 29], [52, 29], [52, 34], [34, 34]], 3, 1, 0); // prettier-ignore
    if (odd) p.fill([[34, 29], [52, 29], [52, 34], [34, 34]], (x, y) => p.on(x, y, tn(RUST, 4))); // prettier-ignore
    // a gun at each wing root
    p.tube(80, 128, 35, 1);
    p.rect(122, 33, 7, 4, G(2));
    p.wear();
    return fitted(rimmed(p.b));
  });
}

/**
 * A Lantern, the lifter: a stout hold with its side open and lit, the ramp let down under a high tail, a cab at the nose and four
 * engines that swivel on their arms, set to lift.
 */
export function parkedLantern(repair = false): Craft {
  if (repair)
    return once('lantern.repair', () =>
      laidUp(parkedLantern(), 6, 0, (b, floor) => {
        opened(b, 172, floor - 74, 34, 22);
        opened(b, 70, floor - 74, 28, 18);
        stand(b, 128, floor - 92, floor, 28, 28);
        torch(b, 168, floor - 58);
      }),
    );
  return once('lantern', () => {
    const p = new Plater(264, 104, 12, 8);
    const h = new Wright(p, true, 1, 1);
    const pod = (x: number, y: number, w: number, t: number, far = false): void => {
      // an engine on end: the intake over it, its nozzle down
      p.rect(x + 5, y + 27, w - 10, 6, G(1));
      p.rect(x + 3, y + 25, w - 6, 3, G(far ? 2 : 4));
      h.box(x, y, x + w, y + 26, t, [7, 7, 4, 4], 2, far ? 0 : 3);
      if (!far) p.vent(x + 7, y + 4, w - 14, 8);
      if (!far) p.rect(x + 4, y + 17, w - 8, 3, tn(ORANGE, 3));
    };
    pod(158, 4, 36, 2, true);
    pod(92, 2, 30, 2, true);
    // the far tail fin
    h.slab([[18, 14], [6, -4], [15, -4], [36, 14]], 2, 1, 0); // prettier-ignore
    // legs
    for (const x of [82, 178, 214]) {
      p.rect(x, 66, 5, 18, tn(HULL, 4));
      p.rect(x - 5, 82, 15, 5, tn(HULL, 2));
    }
    // the ramp, and the light of the hold on it
    h.slab([[64, 62], [72, 66], [24, 87], [12, 87]], 3, 1, 0); // prettier-ignore
    for (let i = 0; i < 5; i++)
      p.line(56 - i * 9, 68 + i * 4, 62 - i * 9, 69 + i * 4, tn(HAZARD, 1));
    p.fill([[58, 46], [78, 32], [84, 68], [66, 66]], (x, y) => p.put(x, y, tn(LAMP, x > 72 ? 1 : 0))); // prettier-ignore
    // the hold
    h.slab([[74, 30], [88, 17], [186, 16], [204, 26], [208, 60], [196, 72], [80, 72]], 3, 3, 0); // prettier-ignore
    h.slab([[74, 30], [88, 17], [186, 16], [204, 26], [204, 30], [74, 32]], 4, 2, 2); // prettier-ignore
    h.seams(82, 32, 200, 70, 3, 30, 13);
    // the high tail over the ramp
    h.slab([[108, 18], [30, 8], [8, 12], [8, 20], [62, 38], [84, 40], [108, 32]], 4, 2, 3); // prettier-ignore
    h.slab([[8, 15], [92, 30], [84, 40], [62, 38], [8, 20]], 3, 1, 0); // prettier-ignore
    h.slab([[10, 13], [-6, -7], [7, -7], [34, 12]], 4, 2, 2); // prettier-ignore
    p.fill(
      [
        [-6, -7],
        [7, -7],
        [14, -2],
        [-2, -2],
      ],
      (x, y) => p.on(x, y, tn(ORANGE, 3)),
    );
    h.slab([[34, 14], [12, 14], [-8, 21], [18, 21]], 5, 1, 2); // prettier-ignore
    // the side door: benches and light within
    p.rect(112, 36, 46, 30, OUTLINE);
    p.rect(114, 38, 42, 26, tn(LAMP, 1));
    p.rect(114, 38, 42, 5, tn(LAMP, 2));
    p.rect(114, 58, 42, 6, tn(HULL, 2));
    for (const x of [122, 134, 146]) p.rect(x, 38, 2, 26, tn(HULL, 3));
    p.rect(114, 53, 42, 2, tn(RUST, 3));
    p.rect(110, 66, 50, 3, tn(HAZARD, 1));
    // the cab
    h.slab([[196, 28], [218, 32], [238, 48], [246, 58], [240, 68], [226, 74], [196, 74]], 4, 3, 2); // prettier-ignore
    h.slab([[196, 56], [245, 58], [240, 68], [226, 74], [196, 74]], 3, 2, 0); // prettier-ignore
    p.fill([[208, 34], [217, 35], [234, 48], [234, 52], [208, 52]], (x, y) => p.put(x, y, tn(SCREEN, x + y < 258 ? 3 : 2))); // prettier-ignore
    p.line(219, 35, 219, 52, G(2), 2);
    p.rect(206, 52, 30, 2, G(2));
    h.band([[199, 24], [205, 24], [205, 76], [199, 76]]); // prettier-ignore
    p.tube(222, 252, 74, 1);
    p.rect(218, 71, 10, 7, tn(GUN, 3));
    // the near engines on their arms
    h.box(88, 22, 122, 30, 2);
    h.box(156, 22, 196, 30, 2);
    pod(84, 16, 30, 4);
    pod(156, 14, 38, 4);
    stencil(p.b, 'L', 172 + p.ox, 45 + p.oy, tn(IVORY, 5), 2);
    p.wear();
    return fitted(rimmed(p.b));
  });
}

/** A ground vehicle or drone, on its own point; in repair on its stand's near side, a panel off and a torch at it. */
export function parkedUnit(u: HangarUnit, repair = false): Craft {
  if (repair)
    return once(`u.${u}.repair`, () =>
      laidUp(parkedUnit(u), 4, 0, (b, floor) => {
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
