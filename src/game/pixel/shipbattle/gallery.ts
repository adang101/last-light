/**
 * K3 gallery, everything moving: pixel-lab.html?only=shipbattle
 *   [&sec=enemies|rooms|deaths|hull|fx|screens|wing|jump|slip|worlds|cards|crew|work|icons|deck]
 *   [&reduced=1]        the still frames
 *   [&t=1200]           stand at that time (for contact sheets)
 * The labels are for us, not for players. Development only.
 */
import { FRIGATE } from '../ship/frigate';
import { hangarDeckSheet } from './deckSheet';
import type { PixelBuffer } from '../buffer';
import { toCanvas } from '../canvas';
import { BATTLE_ICONS } from '../icons/battleIcons';
import { BREECH_WINDOW, chargeCoils } from '../ember/dawnbreaker';
import { wholeEmber } from '../ember/whole';
import { colonistFrame, colonistLook, outfitFor } from '../ship/colonist';
import {
  CARRY,
  CREW_MOTIONS,
  CREW_MOTION_NAMES,
  MOTION_H,
  MOTION_W,
  carriedFrame,
  crewFrame,
  motionFrame,
  SECOND_WORK,
  secondWork,
} from '../ship/crewMotions';
import {
  CARD_IDS,
  DRIVE_R,
  DEATH_FRAMES,
  DEATH_MS,
  DEATH_PAD,
  ENEMY_ART_IDS,
  FX,
  FX_NAMES,
  JUMP_MS,
  KINDLING,
  WING_NUMBER_AT,
  LAUNCH_MS,
  launchDelay,
  LIP,
  PLUME,
  MARK_PAD,
  RIFT,
  ROOM_LOOKS,
  SCREEN_BREAK,
  SPOOL,
  SCREEN_BREAK_MS,
  SCREEN_IDLE,
  SCREEN_IDLE_MS,
  SCREEN_KINDS,
  TRUSS,
  WING,
  emberBattleLayout,
  enemyDesign,
  fxAt,
  jumpAt,
  partFrame,
  shipbattleArt,
  shipbattleKeys as K,
  slipLamps,
  wingPlace,
  type EnemyArtId,
  type RoomLook,
  type WingPhase,
} from './index';

type G = CanvasRenderingContext2D;
const made = new Map<string, HTMLCanvasElement>();
function pic(key: string, make?: () => PixelBuffer): HTMLCanvasElement {
  let c = made.get(key);
  if (!c) {
    const b = make ? make() : shipbattleArt(key);
    if (!b) throw new Error(`no art for ${key}`);
    c = toCanvas(b, 1);
    made.set(key, c);
  }
  return c;
}
const at = (g: G, key: string, x: number, y: number, flip = false): void => {
  const c = pic(key);
  if (!flip) return void g.drawImage(c, Math.round(x), Math.round(y));
  g.save();
  g.translate(Math.round(x) + c.width, Math.round(y));
  g.scale(-1, 1);
  g.drawImage(c, 0, 0);
  g.restore();
};
interface EnemyState {
  stage: number;
  looks: readonly RoomLook[];
  target?: number;
  fires?: readonly number[];
}
function enemy(
  g: G,
  id: EnemyArtId,
  x: number,
  y: number,
  ms: number,
  s: EnemyState,
  still: boolean,
): void {
  const d = enemyDesign(id);
  const b = still ? { dx: 0, dy: 0 } : d.idle(ms);
  const X = x + b.dx;
  const Y = y + b.dy;
  const parts = (behind: boolean): void => {
    for (const p of d.parts)
      if (p.behind === behind)
        at(g, K.part(id, p.name, partFrame(p, ms, still), s.stage), X + p.x, Y + p.y);
  };
  parts(true);
  at(g, K.hull(id, s.stage), X, Y);
  d.rooms.forEach((r, i) =>
    at(g, K.room(id, i, s.looks[i] ?? 'whole'), X + r.x - LIP, Y + r.y - LIP),
  );
  parts(false);
  for (const i of s.fires ?? [])
    at(
      g,
      K.fire(id, i, still ? 1 : Math.floor(ms / 120) % 4),
      X + d.rooms[i]!.x - MARK_PAD,
      Y + d.rooms[i]!.y - MARK_PAD,
    );
  if (s.target !== undefined) {
    const r = d.rooms[s.target]!;
    at(
      g,
      K.target(id, s.target, still ? 0 : Math.floor(ms / 320) % 2),
      X + r.x - MARK_PAD,
      Y + r.y - MARK_PAD,
    );
  }
}

const HER = emberBattleLayout();
/** All of her in one picture, with her drives burning or winding up, and the Dawnbreaker charged so far. */
function ember(
  g: G,
  x: number,
  y: number,
  ms: number,
  still: boolean,
  o: { half: boolean; charge?: number; spool?: number },
): void {
  const f = (frames: number, every: number): number =>
    still ? 0 : Math.floor(ms / every) % frames;
  for (const b of HER.bells) {
    const d = o.spool ? SPOOL : PLUME;
    const c = pic(o.spool ? K.ember.spool(o.spool, f(SPOOL.frames, 60)) : K.ember.plume(f(PLUME.frames, PLUME.ms))); // prettier-ignore
    const k = b.r / DRIVE_R;
    g.drawImage(c, x + b.x - d.ax * k, y + b.y - d.ay * k, d.w * k, d.h * k);
  }
  const key = `g.ember.${o.half}`;
  pic(key, () => wholeEmber(o.half));
  at(g, key, x, y);
  const charge = o.charge ?? 0;
  if (!charge) return;
  const coils = chargeCoils(o.half ? 'new' : 0);
  const [X, Y] = [x + HER.inner.x, y + HER.inner.y];
  at(g, K.ember.breech(charge < 0.5 ? 1 : charge < 1 ? 2 : 3, f(2, 180)), X + BREECH_WINDOW.x, Y + BREECH_WINDOW.y); // prettier-ignore
  coils
    .slice(0, Math.ceil(coils.length * charge))
    .forEach((c, i) => at(g, K.ember.coil((f(2, 180) + i) % 2), X + c.x - 13, Y + c.y - 26));
  if (charge > 0.85) at(g, K.ember.mouth(charge < 1 ? 1 : 2, f(2, 180)), x + HER.dawnbreaker.x - 24, y + HER.dawnbreaker.y - 120); // prettier-ignore
}

function stars(g: G, w: number, h: number, ms: number): void {
  g.fillStyle = '#080b16';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < (w * h) / 3600; i++) {
    const s = Math.imul(i + 11, 2654435761) >>> 0;
    const far = i % 3;
    const x = ((((s % w) - Math.floor(ms / (90 + far * 80))) % w) + w) % w;
    g.fillStyle = far === 0 ? '#8893b8' : '#3a4468';
    g.fillRect(x, (s >>> 12) % h, 1, 1);
  }
}

// --- the page ----------------------------------------------------------------------------------------------------------------
interface Mover {
  w: number;
  h: number;
  k?: number;
  name: string;
  draw: (g: G, ms: number, still: boolean) => void;
}
const strip = (
  name: string,
  key: (f: number) => string,
  w: number,
  h: number,
  frame: (ms: number, still: boolean) => number,
  k = 1,
): Mover => ({
  name,
  w,
  h,
  k,
  draw: (g, ms, still) => at(g, key(frame(ms, still)), 0, 0),
});

const SECTIONS: Record<string, () => Mover[]> = {
  enemies: () =>
    ENEMY_ART_IDS.flatMap((id) =>
      [0, 1, 2, 3].map((stage) => ({
        name: `${id} hull ${stage}`,
        w: enemyDesign(id).w,
        h: enemyDesign(id).h + 12,
        draw: (g: G, ms: number, still: boolean) =>
          enemy(
            g,
            id,
            0,
            6,
            ms,
            {
              stage,
              looks: ENEMY_LOOKS[stage]!,
              target: stage === 1 ? 2 : undefined,
              fires: stage === 2 ? [0, 3] : [],
            },
            still,
          ),
      })),
    ),
  rooms: () =>
    ENEMY_ART_IDS.flatMap((id) =>
      enemyDesign(id).rooms.flatMap((r, i) => [
        ...ROOM_LOOKS.map((l) => ({
          name: `${r.kind} ${l}`,
          w: r.w + LIP * 2,
          h: r.h + LIP * 2,
          draw: (g: G) => at(g, K.room(id, i, l), 0, 0),
        })),
        {
          name: `${r.kind} target+fire`,
          w: r.w + MARK_PAD * 2,
          h: r.h + MARK_PAD * 2,
          draw: (g: G, ms: number, still: boolean) => {
            at(g, K.room(id, i, 'damaged'), MARK_PAD - LIP, MARK_PAD - LIP);
            at(g, K.fire(id, i, still ? 1 : Math.floor(ms / 120) % 4), 0, 0);
            at(g, K.target(id, i, still ? 0 : Math.floor(ms / 320) % 2), 0, 0);
          },
        },
      ]),
    ),
  deaths: () =>
    ENEMY_ART_IDS.map((id) => ({
      name: `${id} death, ${DEATH_FRAMES} frames at ${DEATH_MS} ms (reduced: frame 3 stands)`,
      w: enemyDesign(id).w + DEATH_PAD * 2,
      h: enemyDesign(id).h + DEATH_PAD * 2,
      draw: (g, ms, still) =>
        at(
          g,
          K.death(id, still ? 3 : Math.min(DEATH_FRAMES - 1, Math.floor((ms % 2400) / DEATH_MS))),
          0,
          0,
        ),
    })),
  hull: () =>
    [true, false].map((half) => ({
      name: half ? 'the Ember before the Fall' : 'the Ember as the arrival found her',
      w: HER.w,
      h: HER.h,
      draw: (g, ms, still) =>
        ember(g, 0, 0, ms, still, { half, charge: (Math.floor(ms / 700) % 11) / 10 }),
    })),
  fx: () =>
    FX_NAMES.map((n) => {
      const d = FX[n];
      const len = d.frames * d.ms + (d.cycles ? 0 : 500);
      const tiles = 'tile' in d && d.tile ? 5 : 1;
      return {
        name: `${n} ${d.w}x${d.h} ${d.frames}f ${d.ms}ms`,
        w: d.w * tiles,
        h: d.h,
        draw: (g, ms, still) => {
          const f = still ? d.still : fxAt(n, d.cycles ? ms : ms % len);
          for (let i = 0; i < tiles; i++) if (f !== null) at(g, K.fx(n, f), i * d.w, 0);
        },
      };
    }),
  screens: () =>
    SCREEN_KINDS.map((kind) => {
      const idle = SCREEN_IDLE * SCREEN_IDLE_MS * 2;
      return {
        name: `${kind}: idle, then a layer breaks`,
        w: 72 + 32,
        h: 300,
        draw: (g, ms, still) => {
          const t = ms % (idle + SCREEN_BREAK * SCREEN_BREAK_MS + 500);
          const hold = still ? 0 : Math.floor(ms / SCREEN_IDLE_MS) % SCREEN_IDLE;
          at(g, K.screen(kind, 300, hold, 0), 0, 0);
          at(g, K.screen(kind, 300, (hold + 1) % SCREEN_IDLE, 1), 16, 0);
          const f =
            still || t < idle ? hold : SCREEN_IDLE + Math.floor((t - idle) / SCREEN_BREAK_MS);
          if (f < SCREEN_IDLE + SCREEN_BREAK) at(g, K.screen(kind, 300, f, 2), 32, 0);
        },
      };
    }),
  wing: () => [
    strip(
      'a Kindling under way',
      (f) => K.kindling(f ? 'fly1' : 'fly0'),
      KINDLING.w,
      KINDLING.h,
      (ms, still) => (still ? 0 : Math.floor(ms / 120) % 2),
    ),
    strip(
      'and falling',
      (f) => K.kindling(f ? 'fall1' : 'fall0'),
      KINDLING.w,
      KINDLING.h,
      (ms, still) => (still ? 0 : Math.floor(ms / 110) % 2),
    ),
    ...(['launch', 'screen', 'attack', 'break', 'fall', 'home'] as WingPhase[]).map((phase) => ({
      name: `the wing: ${phase}`,
      w: 1100,
      h: 500,
      draw: (g: G, ms: number, still: boolean) => {
        const k = 0.25;
        const f = {
          berths: Array.from({ length: WING }, (_, d) => ({
            x: 420 + ((d >> 2) % 2) * 180,
            y: 420,
            low: d >= WING / 2,
          })),
          n: WING,
          long: FRIGATE.long * k,
          high: FRIGATE.high * k,
          x0: 20,
          x1: 1080,
          y0: 20,
          y1: 360,
          left: 0,
          right: 1100,
          foot: 470,
        };
        const t = ms % (launchDelay(WING - 1) + LAUNCH_MS + 600);
        for (let i = 0; i < WING; i++) {
          const p = wingPlace(i, phase, t, f, 0, still);
          if (!p.shown) continue;
          g.save();
          g.translate(p.x, p.y);
          g.scale(k, k);
          at(g, K.kindling(p.pose), -KINDLING.ax, -KINDLING.ay);
          at(g, K.kindlingNo(i), WING_NUMBER_AT.x - KINDLING.ax, WING_NUMBER_AT.y - KINDLING.ay);
          g.restore();
        }
      },
    })),
  ],
  jump: () => [
    {
      name: 'the jump',
      w: HER.w + 120,
      h: HER.h + 20,
      draw: (g, ms, still) => {
        const j = jumpAt(ms % (JUMP_MS + 900), still);
        stars(g, HER.w + 120, HER.h + 20, 0);
        if (j.ship) ember(g, 10 + j.dx, 10, ms, still, { half: true, spool: j.spool });
        if (j.rift !== null)
          at(g, K.jump(j.rift), HER.w + 60 - RIFT.ax, HER.dawnbreaker.y + 10 - RIFT.ay);
        if (j.white) {
          g.fillStyle = '#f5f1e6';
          g.fillRect(0, 0, HER.w + 120, HER.h + 20);
        }
      },
    },
  ],
  slip: () => [
    {
      name: 'the slip at Steadfast: the lamps go out from the far end, the clamps let go, one jams',
      w: 1240,
      h: 640,
      draw: (g, ms, still) => slip(g, ms % 9000, still),
    },
  ],
  worlds: () => [
    ...[0, 1, 2, 3, 4].map((s) => ({
      name: `steadfast ${s}`,
      w: 720,
      h: 405,
      k: 1,
      draw: (g: G) => at(g, K.steadfast(s, Math.max(0, 14 - s * 3), s * 2), 0, 0),
    })),
    ...[0, 1, 2].map((s) => ({
      name: `eden ${s}`,
      w: 720,
      h: 405,
      k: 1,
      draw: (g: G) => at(g, K.eden(s, s === 2 ? 31 : 0), 0, 0),
    })),
  ],
  cards: () =>
    CARD_IDS.map((id) => ({ name: id, w: 320, h: 180, draw: (g: G) => at(g, K.card(id), 0, 0) })),
  crew: () => [
    ...CREW_MOTION_NAMES.map((m, i): Mover => {
      const look = colonistLook(`c${i + 1}`, outfitFor(ROOM_IDS[i % ROOM_IDS.length], i % 7 === 6));
      const len = CREW_MOTIONS[m].frames * CREW_MOTIONS[m].ms + (CREW_MOTIONS[m].cycles ? 0 : 500);
      return strip(
        `${m} ${CREW_MOTIONS[m].frames}f ${CREW_MOTIONS[m].ms}ms`,
        (f) => own(`g.m.${m}.${f}`, () => crewFrame(look, m, f)),
        MOTION_W,
        MOTION_H,
        (ms, still) => motionFrame(m, len ? ms % len : 0, still),
        2,
      );
    }),
    strip(
      'carry',
      (f) =>
        own(`g.carry.${f}`, () =>
          carriedFrame(colonistLook('c2', 'hardhat'), colonistLook('c5', 'casual'), f),
        ),
      MOTION_W,
      MOTION_H,
      (ms, still) => (still ? 0 : Math.floor(ms / CARRY.ms) % CARRY.frames),
      2,
    ),
  ],
  work: () =>
    ROOM_IDS.map((r, i): Mover => {
      const look = colonistLook(`w${i}`, outfitFor(r, false));
      const m = secondWork(r);
      return {
        name: `${r}: ${m}`,
        w: 140,
        h: 92,
        draw: (g, ms, still) => {
          const w = still ? 0 : Math.floor(ms / 260) % 2;
          at(
            g,
            own(`g.w1.${r}.${w}`, () => colonistFrame(look, 'work', w)),
            6,
            14,
          );
          const f = motionFrame(m, ms, still);
          at(
            g,
            own(`g.w2.${r}.${f}`, () => crewFrame(look, m, f)),
            58,
            0,
          );
        },
      };
    }),
  icons: () =>
    BATTLE_ICONS.flatMap((id) =>
      ([24, 16] as const).map((s) => ({
        name: `${id} ${s}`,
        w: s,
        h: s,
        k: 2,
        draw: (g: G) => at(g, K.icon(id, s), 0, 0),
      })),
    ),
  deck: () => {
    return ([0, 1, 2, 3] as const).map((r): Mover => {
      const b = hangarDeckSheet(r);
      return {
        name: `the hangar deck, turned ${r}`,
        w: b.w,
        h: b.h,
        draw: (g) =>
          at(
            g,
            own(`g.deck.${r}`, () => b),
            0,
            0,
          ),
      };
    });
  },
};
const ROOM_IDS = Object.keys(SECOND_WORK);
const own = (key: string, make: () => PixelBuffer): string => (pic(key, make), key);
const ENEMY_LOOKS: readonly (readonly RoomLook[])[] = [
  ['whole', 'whole', 'whole', 'whole', 'whole'],
  ['whole', 'damaged', 'whole', 'whole', 'whole'],
  ['damaged', 'wrecked', 'whole', 'damaged', 'whole'],
  ['wrecked', 'wrecked', 'damaged', 'wrecked', 'wrecked'],
];
function slip(g: G, ms: number, still: boolean): void {
  const dark = Math.min(4, Math.floor(ms / 1800));
  g.drawImage(pic(K.steadfast(dark, 14 - dark * 3, dark * 2)), 0, 40, 620, 320, 0, 0, 1240, 640);
  at(g, K.tower(ms < 3000), 1080, 60);
  for (let i = 0; i < 7; i++) {
    at(g, K.truss, i * TRUSS.w + 4, 0);
    TRUSS.lamps.forEach((x, j) =>
      at(
        g,
        K.lamp(slipLamps(13 - (i * 2 + j), 14, ms - 2000, still)),
        i * TRUSS.w + 4 + x - 36,
        38,
      ),
    );
  }
  for (let i = 0; i < 8; i++) {
    const own = ms - 4300 - i * 180;
    const look = i === 5 ? (ms > 6300 ? 4 : ms > 4600 ? 3 : 0) : own < 0 ? 0 : own < 200 ? 1 : 2;
    at(g, K.clamp(look, i + 1), 160 + i * 100, 72);
  }
  const f = still ? 0 : Math.floor(ms / 90) % 6;
  at(g, K.yard(ms > 6300 ? 5 : f % 4), 700, 440);
  at(
    g,
    K.tug(still ? 2 : Math.floor(ms / 90) % 3, 1),
    Math.min(20, -160 + Math.floor(ms / 20)),
    500,
  );
}

const el = (tag: string, css: string, text = ''): HTMLElement => {
  const e = document.createElement(tag);
  e.style.cssText = css;
  e.textContent = text;
  return e;
};

export function runBattleGallery(out: HTMLElement, q: URLSearchParams): void {
  const still = q.get('reduced') === '1';
  const stand = q.has('t') ? Number(q.get('t')) : null;
  const movers: { m: Mover; g: G }[] = [];
  const only = q.get('sec');
  for (const [sec, items] of Object.entries(SECTIONS)) {
    if (only && only !== sec) continue;
    const row = el(
      'div',
      'display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;padding:0 14px 18px',
    );
    out.append(el('h3', 'margin:10px 14px 8px;font-size:13px;color:#e6ebf5', sec), row);
    for (const m of items()) {
      const k = (m.k ?? 1) * Number(q.get('s') ?? 1);
      const cv = document.createElement('canvas');
      cv.width = m.w;
      cv.height = m.h;
      cv.style.cssText = `background:#1d212c;width:${m.w * k}px;height:${m.h * k}px`;
      const box = el('div', '');
      box.append(cv, el('div', 'color:#8a93a6', m.name));
      row.append(box);
      movers.push({ m, g: cv.getContext('2d') as G });
    }
  }
  const t0 = performance.now();
  const frame = (): void => {
    const ms = stand ?? performance.now() - t0;
    for (const { m, g } of movers) {
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, m.w, m.h);
      m.draw(g, ms, still);
    }
    (window as unknown as Record<string, unknown>).labDone = true;
    if (stand === null) requestAnimationFrame(frame);
  };
  frame();
}
