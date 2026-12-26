/**
 * K3 gallery, everything moving: pixel-lab.html?only=shipbattle
 *   [&sec=battle|enemies|rooms|deaths|hull|fx|screens|wing|jump|slip|worlds|cards|crew|work|icons|deck]
 *   [&reduced=1]        the still frames
 *   [&t=1200]           stand at that time (for contact sheets)
 *   [&mock=desktop|phone|phone1][&enemy=aegis_vigil]   one battle as a screen could lay it out
 * The labels are for us, not for players. Development only.
 */
import { hangarDeckSheet } from './deckSheet';
import type { PixelBuffer } from '../buffer';
import { PixelBuffer as Buffer } from '../buffer';
import { toCanvas } from '../canvas';
import { BATTLE_ICONS } from '../icons/battleIcons';
import { emptyCell, liftShaft, slab } from '../ship/cells';
import { colonistFrame, colonistLook, outfitFor } from '../ship/colonist';
import {
  CARRY,
  CREW_MOTIONS,
  CREW_MOTION_NAMES,
  FOAM_AT,
  MOTION_H,
  MOTION_W,
  carriedFrame,
  crewFrame,
  foam,
  motionFrame,
  SECOND_WORK,
  secondWork,
} from '../ship/crewMotions';
import { composedRoom } from '../ship/lab';
import {
  CARD_IDS,
  DAWN_CHARGE,
  DEATH_FRAMES,
  DEATH_MS,
  DEATH_PAD,
  ENEMY_ART_IDS,
  FALL_MS,
  FX,
  FX_NAMES,
  JUMP_MS,
  KINDLING,
  LAUNCH_GAP_MS,
  LAUNCH_MS,
  LIP,
  MARK_PAD,
  RIFT,
  ROOM_LOOKS,
  SCREEN_BREAK,
  SCREEN_BREAK_MS,
  SCREEN_IDLE,
  SCREEN_IDLE_MS,
  SCREEN_KINDS,
  TRUSS,
  WING,
  emberBattleLayout,
  flakHeight,
  enemyDesign,
  enemyScreen,
  fxAt,
  jumpAt,
  partFrame,
  shipbattleArt,
  shipbattleKeys as K,
  slipLamps,
  wingPlace,
  type EnemyArtId,
  type FxName,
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
/** An effect with its anchor at (x, y). */
function fx(g: G, name: FxName, f: number | null, x: number, y: number, flip = false): void {
  if (f === null) return;
  const d = FX[name];
  at(g, K.fx(name, f), x - (flip ? d.w - 1 - d.ax : d.ax), y - d.ay, flip);
}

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

const GRID = { cells: 4, layers: 2 } as const;
/** Her place on a picture, given where her rooms' corner goes. */
const roomsAt = (x: number, y: number): { x: number; y: number } => {
  const { inner } = emberBattleLayout(GRID);
  return { x: x - inner.x, y: y - inner.y };
};
/** The Ember's own cutaway as the ship lab composes it, so the hull is seen round real rooms. */
const inside = (): PixelBuffer => {
  const b = new Buffer(816, 360);
  const room = (t: string, l: number, c: number, n: number): void =>
    b.blit(
      composedRoom(t as Parameters<typeof composedRoom>[0], 1, n),
      112 + c * 176,
      l * 180 - 12,
    );
  b.blit(liftShaft(), 0, 0);
  b.blit(liftShaft(), 0, 180);
  room('command_bunker', 0, 0, 3);
  b.blit(emptyCell(), 112 + 3 * 176, 0);
  room('quarters', 1, 0, 2);
  room('reactor', 1, 2, 1);
  room('hydroponics', 1, 3, 1);
  for (let l = 0; l < 2; l++)
    for (let c = 0; c < 4; c++) b.blit(slab(), 112 + c * 176, 136 + l * 180);
  return b;
};
const CREW = [
  { id: 'c1', o: 'officer', x: 250, l: 0, m: 'radio' },
  { id: 'c2', o: 'officer', x: 420, l: 0, m: 'chart' },
  { id: 'c9', o: 'casual', x: 170, l: 1, m: 'run' },
  { id: 'c4', o: 'hardhat', x: 520, l: 1, m: 'douse' },
  { id: 'c6', o: 'overalls', x: 700, l: 1, m: 'patch' },
] as const;
function crewPic(id: string, outfit: string, m: (typeof CREW)[number]['m'], f: number): string {
  const key = `g.crew.${id}.${m}.${f}`;
  pic(key, () => crewFrame(colonistLook(id, outfit as Parameters<typeof colonistLook>[1]), m, f));
  return key;
}
function ember(
  g: G,
  x: number,
  y: number,
  ms: number,
  still: boolean,
  o: { stage?: number; charge?: number; spool?: number; hurt?: boolean } = {},
): void {
  const L = emberBattleLayout(GRID);
  pic('g.inside', inside);
  at(g, 'g.inside', x + L.inner.x, y + L.inner.y);
  at(g, K.ember(GRID, o.stage ?? 1), x, y);
  at(
    g,
    K.charge(o.charge ?? 0, still ? 0 : Math.floor(ms / 110) % 2),
    x + L.dawnbreaker.x - DAWN_CHARGE.w + 4,
    y + L.dawnbreaker.y - 20,
  );
  for (const b of L.bells) {
    const n: FxName = o.spool ? (`spool.${o.spool}` as FxName) : 'plume';
    fx(g, n, fxAt(n, ms, still), x + b.x, y + b.y);
  }
  if (o.hurt) {
    // fire and vacuum behind the crew, who must never be lost in them
    const cell = { x: x + L.inner.x + 112, y: y + L.inner.y + 168 };
    fx(g, 'room.fire.2', fxAt('room.fire.2', ms, still), cell.x + 352, cell.y);
    fx(g, 'room.breach', fxAt('room.breach', ms, still), cell.x + 528, cell.y);
  }
  for (const c of CREW) {
    const run = c.m === 'run' && !still ? Math.floor(ms / 12) % 260 : 0;
    const X = x + L.inner.x + c.x + run - 40;
    const Y = y + L.inner.y + c.l * 180 + 136 - 8 - MOTION_H + 2;
    at(g, crewPic(c.id, c.o, c.m, motionFrame(c.m, ms, still)), X, Y);
    if (c.m === 'douse') {
      const f = still ? 1 : Math.floor(ms / 80) % 4;
      pic(`g.foam.${f}`, () => foam(f));
      at(g, `g.foam.${f}`, X + FOAM_AT.x, Y + FOAM_AT.y - 24);
    }
  }
}

/** Where things go in one battle, in art px. */
interface Field {
  w: number;
  h: number;
  ember: { x: number; y: number };
  enemy: { x: number; y: number };
  wing: { cx: number; cy: number; rx: number; ry: number };
}
/** A battle that never ends: every shot, layer, hit and boat on its own loop. */
function battle(g: G, id: EnemyArtId, F: Field, ms: number, still: boolean): void {
  const L = emberBattleLayout(GRID);
  const D = enemyDesign(id);
  const pale = id === 'pale_cutter';
  const E = F.ember;
  const X = F.enemy;
  stars(g, F.w, F.h, still ? 0 : ms);
  // the Dawnbreaker, when the enemy's core is in front of it: charged by 5 s, fired at 6
  const core = D.rooms[2]!;
  const beamY = E.y + L.dawnbreaker.y;
  const aimed = Math.abs(X.y + core.y + core.h / 2 - beamY) < 12;
  const td = ms % 9000;
  const fired = aimed && td >= 6000;
  ember(g, E.x, E.y, ms, still, {
    stage: 1,
    charge: fired ? 0 : Math.min(4, Math.floor(td / 1200)),
    hurt: true,
  });
  const cell = { x: E.x + L.inner.x + 112, y: E.y + L.inner.y };
  enemy(
    g,
    id,
    X.x,
    X.y,
    ms,
    { stage: 1, looks: ['whole', 'damaged', 'whole', 'whole', 'wrecked'], target: 1, fires: [3] },
    still,
  );
  const flakH = flakHeight(GRID);
  const idle = still ? 0 : Math.floor(ms / SCREEN_IDLE_MS) % SCREEN_IDLE;
  for (let i = 0; i < 2; i++)
    at(
      g,
      K.screen('flak', flakH, (idle + i) % SCREEN_IDLE, i),
      E.x + L.inner.x + L.inner.w + 110 + i * 16,
      E.y + L.centre.y - (flakH >> 1),
    );
  at(g, K.screen(enemyScreen(id), D.h, idle, 0), X.x - 48, X.y, true);
  // shots: they leave a muzzle and land on a room
  const room = (i: number): { x: number; y: number } => ({
    x: X.x + D.rooms[i]!.x + D.rooms[i]!.w / 2,
    y: X.y + D.rooms[i]!.y + D.rooms[i]!.h / 2,
  });
  const lerp = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    k: number,
  ): { x: number; y: number } => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  const out = (
    n: FxName,
    from: { x: number; y: number },
    to: { x: number; y: number },
    period: number,
    off: number,
    hit: FxName,
    flip = false,
    muzzle?: FxName,
  ): void => {
    const t = (still ? period * 0.3 : ms + off) % period;
    const fly = period * 0.55;
    if (t < fly) {
      const p = lerp(from, to, t / fly);
      const f =
        n === 'pale.fly' || n === 'spine.fly'
          ? Math.min(3, Math.floor((t / fly) * 4))
          : fxAt(n, t, still);
      if (muzzle) fx(g, muzzle, fxAt(muzzle, t, still), from.x, from.y, flip);
      fx(g, n, f, p.x, p.y, flip);
    } else fx(g, hit, fxAt(hit, t - fly, still), to.x, to.y, flip);
  };
  const gun = (i: number): { x: number; y: number } => ({
    x: E.x + L.guns[i]!.x,
    y: E.y + L.guns[i]!.y,
  });
  out('shell.fly', gun(0), room(1), 1500, 0, 'hit.shell', false, 'shell.flash');
  out('shell.fly', gun(1), room(1), 1500, 500, 'hit.shell', false, 'shell.flash');
  out(
    'missile.fly',
    { x: E.x + L.missiles.x, y: E.y + L.missiles.y },
    room(3),
    3000,
    900,
    'hit.shell',
  );
  const muz = D.muzzles.guns?.[0] ?? { x: 0, y: D.h / 2 };
  const from = { x: X.x + muz.x, y: X.y + muz.y };
  out(
    pale ? 'pale.fly' : 'bolt.fly',
    from,
    { x: cell.x + 440, y: cell.y + 60 },
    1900,
    300,
    pale ? 'hit.cold' : 'hit.light',
    true,
  );
  out(
    pale ? 'spine.fly' : 'dart.fly',
    from,
    { x: cell.x + 200, y: cell.y + 260 },
    2700,
    1400,
    pale ? 'hit.cold' : 'hit.light',
    true,
  );
  if (id === 'aegis_vigil' && aimed) {
    // its lance: the warning lies on the room for 2.4 s, then the light
    const tl = (ms + 6500) % 9000;
    const m = D.muzzles.guns?.[0] ?? { x: 0, y: 0 };
    const x1 = X.x + m.x;
    const y1 = X.y + m.y;
    const n: FxName | null = tl < 2400 ? 'lance.aim' : tl < 2800 ? 'lance.beam' : null;
    if (n) {
      const f = fxAt(n, tl < 2400 ? tl : tl - 2400, still) ?? 0;
      for (let x = cell.x + 640; x < x1; x += FX[n].w)
        at(g, K.fx(n, f), Math.min(x, x1 - FX[n].w), y1 - FX[n].ay);
      if (tl < 2400) fx(g, 'lance.charge', fxAt('lance.charge', tl, still), x1, y1, true);
      else fx(g, 'hit.light', fxAt('hit.light', tl - 2400, still), cell.x + 640, y1);
    }
  }
  if (fired) {
    const x0 = E.x + L.dawnbreaker.x;
    const x1 = X.x + core.x + core.w / 2;
    const t = td - 6000;
    const f = fxAt('dawn.beam', t, still);
    const name: FxName = f === null ? 'dawn.after' : 'dawn.beam';
    const tile = f ?? fxAt('dawn.after', t - FX['dawn.beam'].frames * FX['dawn.beam'].ms, still);
    if (tile !== null)
      for (let x = x0; x < x1; x += FX[name].w)
        at(g, K.fx(name, tile), Math.min(x, x1 - FX[name].w), beamY - FX[name].ay);
    fx(g, 'dawn.muzzle', fxAt('dawn.muzzle', t, still), x0, beamY);
    fx(g, 'dawn.hit', fxAt('dawn.hit', t - 100, still), x1, beamY);
  }
  const field = {
    doors: L.doors.map((d) => ({ x: d.x + E.x, y: d.y + E.y })),
    ...F.wing,
    enemy: room(2),
  };
  for (let i = 0; i < WING; i++) {
    const lost = i === 4;
    const p = wingPlace(
      i,
      lost ? 'fall' : 'screen',
      lost ? ms % (FALL_MS + 900) : ms,
      field,
      0,
      still,
    );
    if (p.shown)
      at(g, K.kindling(i, p.pose, lost ? 1 : p.facing), p.x - KINDLING.ax, p.y - KINDLING.ay);
  }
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
  battle: () =>
    ENEMY_ART_IDS.map((id) => ({
      name: `a whole battle: ${id}`,
      w: SIDE.w,
      h: SIDE.h,
      draw: (g, ms, still) =>
        battle(
          g,
          id,
          {
            ...SIDE,
            enemy: {
              x: SIDE.w - enemyDesign(id).w - 8,
              y:
                SIDE.ember.y +
                emberBattleLayout(GRID).dawnbreaker.y -
                enemyDesign(id).rooms[2]!.y -
                (enemyDesign(id).rooms[2]!.h >> 1),
            },
          },
          ms,
          still,
        ),
    })),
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
  hull: () => {
    const L = emberBattleLayout(GRID);
    return [0, 3].map((stage) => ({
      name: `the Ember, half built, hull ${stage}`,
      w: L.w,
      h: L.h,
      draw: (g, ms, still) =>
        ember(g, 0, 0, ms, still, { stage, charge: Math.floor(ms / 700) % 5 }),
    }));
  },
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
    ...Array.from({ length: WING }, (_, i) =>
      strip(
        `K-${i + 1}`,
        (f) => K.kindling(i, f ? 'level1' : 'level0', 1),
        58,
        30,
        (ms, still) => (still ? 0 : Math.floor(ms / 120) % 2),
      ),
    ),
    ...(['launch', 'screen', 'attack', 'break', 'fall', 'home'] as WingPhase[]).map((phase) => ({
      name: `the wing: ${phase}`,
      w: 700,
      h: 300,
      draw: (g: G, ms: number, still: boolean) => {
        const f = {
          doors: Array.from({ length: 8 }, (_, d) => ({ x: 20 + d * 34, y: 40 })),
          cx: 440,
          cy: 190,
          rx: 150,
          ry: 70,
          enemy: { x: 640, y: 80 },
        };
        const t = ms % (LAUNCH_MS + WING * LAUNCH_GAP_MS + 600);
        for (let i = 0; i < WING; i++) {
          const p = wingPlace(i, phase, t, f, 0, still);
          if (p.shown)
            at(
              g,
              K.kindling(i, p.pose, phase === 'fall' ? 1 : p.facing),
              p.x - KINDLING.ax,
              p.y - KINDLING.ay,
            );
        }
      },
    })),
  ],
  jump: () => {
    const L = emberBattleLayout(GRID);
    return [
      {
        name: 'the jump',
        w: L.w + 120,
        h: L.h + 20,
        draw: (g, ms, still) => {
          const j = jumpAt(ms % (JUMP_MS + 900), still);
          stars(g, L.w + 120, L.h + 20, 0);
          if (j.ship) ember(g, 10 + j.dx, 10, ms, still, { spool: j.spool });
          if (j.rift !== null)
            at(g, K.jump(j.rift), L.w + 60 - RIFT.ax, L.dawnbreaker.y + 10 - RIFT.ay);
          if (j.white) {
            g.fillStyle = '#f5f1e6';
            g.fillRect(0, 0, L.w + 120, L.h + 20);
          }
        },
      },
    ];
  },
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
const SIDE: Field = {
  w: 2200,
  h: 900,
  ember: { x: 0, y: 20 },
  enemy: { x: 1716, y: 130 },
  wing: { cx: 1600, cy: 780, rx: 150, ry: 70 },
};

function slip(g: G, ms: number, still: boolean): void {
  const dark = Math.min(4, Math.floor(ms / 1800));
  g.drawImage(pic(K.steadfast(dark, 14 - dark * 3, dark * 2)), 0, 40, 620, 320, 0, 0, 1240, 640);
  at(g, K.tower(ms < 3000), 1080, 60);
  const go = Math.max(0, ms - 6500);
  const her = roomsAt(152, 192);
  ember(g, her.x + (still ? 0 : Math.floor((go * go) / 60000)), her.y, ms, still);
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
  const mock = q.get('mock');
  if (mock) {
    const m = mockup(mock, (q.get('enemy') ?? 'pale_cutter') as EnemyArtId);
    const cv = document.createElement('canvas');
    cv.width = m.w;
    cv.height = m.h;
    cv.style.cssText = `display:block;width:${m.w / m.dpr}px;height:${m.h / m.dpr}px`;
    out.append(cv);
    movers.push({ m, g: cv.getContext('2d') as G });
  } else {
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

// --- mock-ups ----------------------------------------------------------------------------------------------------------------
const WEAPONS = [
  ['deck_guns', 'Deck gun 1', 0.8],
  ['deck_guns', 'Deck gun 2', 0.35],
  ['missiles', 'Missiles  3', 0.6],
  ['dawnbreaker', 'Dawnbreaker', 0.92],
  ['kindlings', 'Kindlings 15', 1],
] as const;
const SYSTEMS = [
  ['flak', 2, 3],
  ['engines', 1, 3],
  ['guns', 3, 4],
  ['repair', 0, 2],
  ['sensors', 1, 2],
] as const;

function mockup(kind: string, id: EnemyArtId): Mover & { dpr: number } {
  const D = enemyDesign(id);
  const text = (g: G, s: string, x: number, y: number, px: number, c = '#d9e0ee'): void => {
    g.font = `600 ${px}px Rajdhani, "DejaVu Sans Condensed", sans-serif`;
    g.fillStyle = c;
    g.fillText(s, x, y);
  };
  const panel = (g: G, x: number, y: number, w: number, h: number): void => {
    g.fillStyle = '#0d1120ee';
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#33405f';
    g.lineWidth = 2;
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  };
  const bar = (g: G, x: number, y: number, w: number, h: number, k: number, c: string): void => {
    g.fillStyle = '#222a40';
    g.fillRect(x, y, w, h);
    g.fillStyle = c;
    g.fillRect(x, y, Math.round(w * k), h);
  };
  const pips = (g: G, x: number, y: number, on: number, of: number, u: number): void => {
    for (let i = 0; i < of; i++) {
      g.fillStyle = i < on ? '#7fd6a4' : '#28324b';
      g.fillRect(x, y - i * u * 3, u * 6, u * 2);
    }
  };
  const icon = (g: G, name: string, x: number, y: number, k: number): void => {
    const c = pic(K.icon(name as Parameters<typeof K.icon>[0], 24));
    g.drawImage(c, x, y, 24 * k, 24 * k);
  };
  if (kind === 'desktop') {
    // at 1x the two ships do not fit side by side in 1440, so the enemy stands high, off the bow
    const F: Field = {
      w: 1440,
      h: 900,
      ember: roomsAt(58, 454),
      enemy: { x: 1440 - D.w - 12, y: 52 },
      wing: { cx: 700, cy: 260, rx: 230, ry: 90 },
    };
    return {
      name: 'desktop',
      dpr: 1,
      w: 1440,
      h: 900,
      draw: (g, ms, still) => {
        battle(g, id, F, ms, still);
        panel(g, 12, 10, 380, 38);
        text(g, 'Ember', 24, 35, 18);
        bar(g, 88, 23, 194, 12, 0.7, '#e9a23b');
        text(g, '21 / 30', 296, 35, 16);
        panel(g, F.w - 392, 10, 380, 38);
        text(g, 'Hull', F.w - 380, 35, 18);
        bar(g, F.w - 330, 23, 200, 12, 0.62, '#aeb6c9');
        text(g, '13 / 21', F.w - 116, 35, 16);
        const px = 1072;
        const top = 372 + 40;
        panel(g, px, top, 356, 300);
        WEAPONS.forEach(([ic, name, k], i) => {
          const y = top + 10 + i * 57;
          g.fillStyle = i === 1 ? '#2a3654' : '#161c30';
          g.fillRect(px + 8, y, 340, 50);
          icon(g, ic, px + 14, y + 1, 2);
          text(g, name, px + 74, y + 21, 17);
          bar(g, px + 74, y + 30, 210, 10, k, k === 1 ? '#7fd6a4' : '#e9a23b');
          text(g, String(i + 1), px + 326, y + 31, 16, '#8a93a6');
        });
        panel(g, px, top + 310, 356, 116);
        SYSTEMS.forEach(([ic, on, of], i) => {
          const x = px + 14 + i * 68;
          pips(g, x + 12, top + 364, on, of, 4);
          icon(g, ic, x, top + 370, 2);
        });
      },
    };
  }
  // a phone, 390 x 844 at 3 device px: the enemy at 2x above, the Ember below (2x and panned, or whole at 1x)
  const big = kind === 'phone';
  const k = big ? 2 : 1;
  return {
    name: 'phone',
    dpr: 3,
    w: 1170,
    h: 2532,
    draw: (g, ms, still) => {
      const F: Field = big
        ? {
            w: 585,
            h: 990,
            ember: roomsAt(-308, 524),
            enemy: { x: 585 - D.w - 14, y: 70 },
            wing: { cx: 270, cy: 420, rx: 200, ry: 50 },
          }
        : {
            w: 1170,
            h: 1980,
            ember: roomsAt(152, 1372),
            enemy: { x: 600, y: 300 },
            wing: { cx: 560, cy: 980, rx: 380, ry: 130 },
          };
      g.save();
      g.scale(k, k);
      battle(g, id, F, ms, still);
      g.restore();
      panel(g, 24, 40, 540, 84);
      text(g, 'Ember', 44, 96, 42);
      bar(g, 194, 68, 350, 28, 0.7, '#e9a23b');
      panel(g, 606, 40, 540, 84);
      text(g, 'Hull', 626, 96, 42);
      bar(g, 730, 68, 396, 28, 0.62, '#aeb6c9');
      panel(g, 0, 1992, 1170, 540);
      WEAPONS.forEach(([ic, , c], i) => {
        const x = 24 + i * 227;
        g.fillStyle = i === 1 ? '#2a3654' : '#161c30';
        g.fillRect(x, 2016, 214, 230);
        icon(g, ic, x + 35, 2026, 6);
        bar(g, x + 16, 2204, 182, 24, c, c === 1 ? '#7fd6a4' : '#e9a23b');
      });
      SYSTEMS.forEach(([ic, on, of], i) => {
        const x = 24 + i * 227;
        icon(g, ic, x + 8, 2300, 5);
        pips(g, x + 142, 2396, on, of, 8);
      });
    },
  };
}
