import { FRIGATE } from '../../src/game/pixel/ship/frigate';
import { TALL_HANGAR } from '../../src/game/pixel/ship/tallHangar';
import { describe, expect, it } from 'vitest';
import { ROOMS, takesCrew } from '../../src/data/colony/rooms';
import { HANGAR_DECK } from '../../src/data/maps';
import { HANGAR_SITES } from '../../src/data/maps/hangar_deck';
import { propPiece } from '../../src/game/pixel/boardProps';
import { PixelBoard } from '../../src/game/pixel/board';
import { hangarTheme } from '../../src/game/pixel/boardThemes';
import { PixelBuffer } from '../../src/game/pixel/buffer';
import { BATTLE_ICONS, battleIcon } from '../../src/game/pixel/icons/battleIcons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { paintJob, type HullPart, type SheetId } from '../../src/game/pixel/ember/everyday';
import { wholeEmber } from '../../src/game/pixel/ember/whole';
import {
  BATTLE_WOUNDS,
  BLOCK,
  CITADEL,
  WING_HANGARS,
  colX,
  deckTop,
  WOUNDS,
  blockRect,
} from '../../src/game/pixel/ember/shipPlan';
import { chargeCoils } from '../../src/game/pixel/ember/dawnbreaker';
import {
  AFT_COLUMNS,
  FORWARD_SECTIONS,
  SHIP_COLUMNS,
  SHIP_DECKS,
  isShipCell,
} from '../../src/data/colony/shipGrid';
import { nearPart } from '../../src/game/colony/shipHull';
import { PALETTE, ROCK, TRANSPARENT } from '../../src/game/pixel/palette';
import {
  COLONIST_H,
  COLONIST_W,
  OUTFITS,
  colonistLook,
  colonistSheet,
} from '../../src/game/pixel/ship/colonist';
import {
  CARRY,
  CREW_MOTIONS,
  CREW_MOTION_NAMES,
  DANGLE_GRIP,
  MOTION_FOOT,
  MOTION_H,
  MOTION_W,
  SECOND_WORK,
  carriedFrame,
  crewFrame,
  motionFrame,
} from '../../src/game/pixel/ship/crewMotions';
import {
  CARD_IDS,
  ENEMY_ART_IDS,
  FALL_MS,
  FX,
  FX_NAMES,
  HULL_STAGES,
  JUMP_MS,
  JUMP_STILL_MS,
  LAMP_STEP_MS,
  LAUNCH_MS,
  ROOM_LOOKS,
  SCREEN_IDLE,
  SHOT_ART,
  WING,
  battleKeys,
  emberBattleLayout,
  enemyDeathKeys,
  enemyDesign,
  fxAt,
  iconKeys,
  jumpAt,
  jumpKeys,
  KINDLING,
  KINDLING_POSES,
  WING_NUMBER_AT,
  type WingField,
  launchDelay,
  shipbattleArt,
  shipbattleKeys as K,
  slipKeys,
  slipLamps,
  wingPlace,
  type WingPhase,
} from '../../src/game/pixel/shipbattle';
import { bakeTileSet, setsForTheme } from '../../src/game/pixel/tileAtlas';
import { parseMap, validateMap, type TileType } from '../../src/shared/battle';

const inPalette = (b: PixelBuffer): boolean => b.px.every((c) => c < PALETTE.length);
/** The pictures that may be empty: a fire's thin frame, the ends of things that go out. */
const drawn = (key: string): PixelBuffer => {
  const b = shipbattleArt(key);
  if (!b) throw new Error(`no art for ${key}`);
  return b;
};
const NEED = { flak: 3, screen: 2, layerHeight: 300 } as const;

describe('K3 the ship battle art', () => {
  it('paints every key of a battle with each enemy, in the palette and the same twice', () => {
    for (const enemy of ENEMY_ART_IDS) {
      const keys = [...battleKeys({ enemy, ...NEED }), ...enemyDeathKeys(enemy)];
      expect(new Set(keys).size).toBe(keys.length);
      for (const [i, key] of keys.entries()) {
        const b = drawn(key);
        expect(inPalette(b), key).toBe(true);
        if (i % 23 === 0) expect(pixelHash(drawn(key)), key).toBe(pixelHash(b));
      }
    }
  }, 60_000);

  it('paints the slip, the jump, the worlds, the cards and the icons', () => {
    const keys = [
      ...slipKeys(),
      ...jumpKeys(),
      ...iconKeys(),
      ...CARD_IDS.map((c) => K.card(c)),
      ...[0, 1, 2, 3, 4].map((s) => K.steadfast(s, 14 - s, s)),
      ...[0, 1, 2].map((s) => K.eden(s, s === 2 ? 31 : 0)),
    ];
    for (const key of keys) {
      const b = drawn(key);
      expect(inPalette(b), key).toBe(true);
      expect(b.bounds(), key).not.toBeNull();
    }
  }, 60_000);

  it('gives every page of the opening a picture of its own', () => {
    expect(CARD_IDS).toContain('outer_four');
    expect(CARD_IDS).toContain('clamp');
    const seen = new Set(CARD_IDS.map((c) => pixelHash(drawn(K.card(c)))));
    expect(seen.size).toBe(CARD_IDS.length);
  }, 60_000);

  it('knows no other keys', () => {
    for (const key of [
      'shipbattle',
      'shipbattle.nothing.1',
      K.hull('pale_cutter', HULL_STAGES),
      K.room('aegis_vigil', 5, 'whole'),
      K.fx('hit.shell', FX['hit.shell'].frames),
      'shipbattle.fx.toString:0',
      K.kindlingNo(WING),
      'shipbattle.kindling.level0',
      'shipbattle.enemy.moon.hull.0',
      'shipbattle.icon.room.core.20',
    ])
      expect(shipbattleArt(key), key).toBeNull();
  });

  it("orders an enemy's rooms as the rules do, apart from each other, each look and stage its own picture", () => {
    for (const id of ENEMY_ART_IDS) {
      const d = enemyDesign(id);
      expect(d.rooms.map((r) => r.kind)).toEqual(['screen', 'guns', 'core', 'drive', 'bays']);
      for (const [i, r] of d.rooms.entries()) {
        expect(
          r.x >= 0 && r.y >= 0 && r.x + r.w <= d.w && r.y + r.h <= d.h,
          `${id} ${r.kind}`,
        ).toBe(true);
        expect(new Set(ROOM_LOOKS.map((l) => pixelHash(drawn(K.room(id, i, l))))).size).toBe(
          ROOM_LOOKS.length,
        );
        for (const o of d.rooms.slice(i + 1))
          expect(
            r.x + r.w <= o.x || o.x + o.w <= r.x || r.y + r.h <= o.y || o.y + o.h <= r.y,
            `${id} ${r.kind} ${o.kind}`,
          ).toBe(true);
      }
      expect(new Set([0, 1, 2, 3].map((s) => pixelHash(drawn(K.hull(id, s))))).size).toBe(
        HULL_STAGES,
      );
    }
  }, 60_000);

  it('tells the rooms apart without colour: no two openings of a ship have the same outline', () => {
    const solid = (b: PixelBuffer): string =>
      Array.from(b.px, (c) => (c === TRANSPARENT ? '.' : '#')).join('') + b.w;
    for (const id of ENEMY_ART_IDS)
      expect(
        new Set(enemyDesign(id).rooms.map((_, i) => solid(drawn(K.room(id, i, 'whole'))))).size,
      ).toBe(5);
    for (const size of [16, 24] as const)
      expect(new Set(BATTLE_ICONS.map((i) => solid(battleIcon(i, size)))).size).toBe(
        BATTLE_ICONS.length,
      );
  });

  it('gives every effect its size, a standing frame for reduced motion, and an end', () => {
    for (const n of FX_NAMES) {
      const d = FX[n];
      expect([drawn(K.fx(n, 0)).w, drawn(K.fx(n, 0)).h], n).toEqual([d.w, d.h]);
      expect(drawn(K.fx(n, d.still)).bounds(), n).not.toBeNull();
      expect(fxAt(n, 0, true)).toBe(d.still);
      if (d.ms > 0) expect(fxAt(n, d.ms * d.frames), n).toBe(d.cycles ? 0 : null);
      if (d.ms > 0 && !d.cycles) expect(fxAt(n, d.ms * d.frames, true), n).toBeNull();
    }
  });

  it("never breaks the Dawnbreaker's beam: light in every column of every frame, up to its joints", () => {
    const d = FX['dawn.beam'];
    for (let f = 0; f < d.frames; f++) {
      const b = new PixelBuffer(d.w, d.h);
      d.paint(b, f);
      for (let x = 0; x < d.w; x++) {
        expect(b.get(x, d.h / 2 - 1), `frame ${f}, column ${x}`).not.toBe(TRANSPARENT);
        expect(b.get(x, d.h / 2), `frame ${f}, column ${x}`).not.toBe(TRANSPARENT);
      }
    }
  });
  it('has a picture for every weapon it names, in flight and landing', () => {
    for (const [w, a] of Object.entries(SHOT_ART)) {
      expect((a.fly !== undefined) !== (a.beam !== undefined), w).toBe(true);
      expect(shipbattleArt(K.fx((a.fly ?? a.beam)!, 0)), w).not.toBeNull();
      expect(shipbattleArt(K.fx(a.hit, 0)), w).not.toBeNull();
    }
  });

  it('paints one frigate for all of the wing, and sixteen numbers that differ', () => {
    const poses = KINDLING_POSES.map((p) => drawn(K.kindling(p)));
    for (const p of poses) expect([p.w, p.h]).toEqual([KINDLING.w, KINDLING.h]);
    expect(new Set(poses.map((p) => pixelHash(p))).size).toBe(KINDLING_POSES.length);
    const numbers = Array.from({ length: WING }, (_, i) => drawn(K.kindlingNo(i)));
    expect(new Set(numbers.map((p) => pixelHash(p))).size).toBe(WING);
    // and each lies on her plate
    const at = WING_NUMBER_AT;
    for (const p of numbers) {
      expect(at.x + p.w).toBeLessThan(KINDLING.w);
      expect(at.y + p.h).toBeLessThan(KINDLING.h);
    }
  });

  /** A screen, and she as large in it as `zoom` says. */
  const field = (w: number, h: number, zoom: number): WingField => ({
    berths: emberBattleLayout().berths.map((p, i) => ({ x: p.x * zoom, y: p.y * zoom, low: i > 7 })), // prettier-ignore
    n: WING,
    long: FRIGATE.long * zoom,
    high: FRIGATE.high * zoom,
    x0: 14,
    x1: w * 0.6,
    y0: 70,
    y1: h * 0.5,
    left: 0,
    right: w,
    foot: h - 40,
  });

  it('flies the wing without a jump between its phases', () => {
    // on a desktop as the rooms are worked, on a large one, and on a phone that shows all of her
    for (const f of [field(1440, 900, 0.46), field(1920, 1080, 0.52), field(390, 325, 0.058)]) {
      const step = 16;
      const launch = LAUNCH_MS + launchDelay(WING - 1);
      for (let i = 0; i < WING; i++) {
        const last = wingPlace(i, 'launch', launch, f);
        expect(last).toEqual(wingPlace(i, 'screen', launch, f));
        expect(wingPlace(i, 'launch', 0, f).shown).toBe(false);
        for (const phase of [
          'launch',
          'screen',
          'attack',
          'break',
          'home',
          'fall',
        ] as WingPhase[]) {
          // prettier-ignore
          let p = wingPlace(i, phase, 0, f);
          for (let ms = step; ms < 7000; ms += step) {
            const q = wingPlace(i, phase, ms, f);
            if (p.shown && q.shown)
              expect(Math.hypot(q.x - p.x, q.y - p.y), `${phase} ${i} ${ms}`).toBeLessThan(30);
            // she comes and goes past the edges of the picture, or by her hangar's door
            const gone = (x: number): boolean => x < f.left - f.long / 2 || x > f.right + f.long / 2; // prettier-ignore
            if (phase === 'attack' && p.shown !== q.shown) expect(gone(p.shown ? p.x : q.x)).toBe(true); // prettier-ignore
            expect(Number.isInteger(q.x) && Number.isInteger(q.y)).toBe(true);
            p = q;
          }
        }
        expect(wingPlace(i, 'fall', FALL_MS, f).shown).toBe(false);
        // reduced motion: they hang still
        expect(wingPlace(i, 'screen', 100, f, 0, true)).toEqual(
          wingPlace(i, 'screen', 3100, f, 0, true),
        );
      }
    }
  });

  it('keeps every ship of the wing apart from the next, and inside the space it is given', () => {
    for (const n of [1, 2, WING])
      for (const f of [field(1440, 900, 0.46), field(390, 325, 0.058)].map((q) => ({ ...q, n }))) {
        const at = Array.from({ length: n }, (_, i) => wingPlace(i, 'screen', 0, f, 0, true));
        for (const p of at) {
          expect(p.x - f.long / 2).toBeGreaterThanOrEqual(f.x0 - 1);
          expect(p.x + f.long / 2).toBeLessThanOrEqual(f.x1 + 1);
          expect(p.y + f.high / 2).toBeLessThanOrEqual(f.y1 + 1);
          expect(p.y - f.high / 2).toBeGreaterThanOrEqual(f.y0 - 1);
        }
        expect(new Set(at.map((p) => `${p.x},${p.y}`)).size).toBe(n);
        // those further off are painted first
        at.slice(4).forEach((p, i) => expect(p.y).toBeGreaterThan(at[i]!.y));
      }
  });

  it('brings the wing up from astern when its hangars lie past the edge of the picture', () => {
    const f = { ...field(1440, 900, 0.46), right: 700 };
    for (let i = 0; i < WING; i++) {
      let seen = 0;
      for (let ms = 0; ms < LAUNCH_MS + launchDelay(WING - 1); ms += 16) {
        const q = wingPlace(i, 'launch', ms, f);
        if (q.shown && q.x > 0) seen += 16;
        // never across the rooms, which lie under her station
        if (q.shown) expect(q.y).toBeLessThanOrEqual(f.y1);
      }
      expect(seen, `craft ${i}`).toBeGreaterThan(700);
    }
  });

  it('jumps once: the ship leaves, never comes back, and no white with reduced motion', () => {
    let gone = false;
    let white = 0;
    for (let ms = 0; ms <= JUMP_MS; ms += 10) {
      const j = jumpAt(ms);
      if (gone) expect(j.ship).toBe(false);
      gone ||= !j.ship;
      if (j.white) white += 10;
      expect(jumpAt(ms, true).white).toBe(false);
      expect(jumpAt(ms, true).dx).toBe(0);
    }
    expect(gone).toBe(true);
    expect(white).toBeLessThanOrEqual(100);
    expect(jumpAt(JUMP_MS).phase).toBe('done');
    expect(jumpAt(JUMP_STILL_MS, true).phase).toBe('done');
  });

  it("puts the slip's lamps out in a row, one after another", () => {
    const n = 14;
    const out = (ms: number): number =>
      Array.from({ length: n }, (_, i) => slipLamps(i, n, ms)).filter((l) => l === 2).length;
    expect(out(-1)).toBe(0);
    let was = 0;
    for (let ms = 0; ms <= n * LAMP_STEP_MS; ms += 10) {
      const now = out(ms);
      expect(now - was).toBeGreaterThanOrEqual(0);
      expect(now - was).toBeLessThanOrEqual(1);
      was = now;
    }
    expect(was).toBe(n);
    expect(slipLamps(13, n, 0, true)).toBe(2);
  });
});

describe('the Ember in a battle', () => {
  const L = emberBattleLayout();
  const near = nearPart(390 / 0.48);
  const parts = (...sheets: SheetId[]): HullPart[] =>
    [...paintJob({ sheets, near, wounds: [] })].filter((p) => p !== null);
  const yard = parts('hull.half', 'scars.half', 'hangars', 'gun.new');
  const after = parts('hull.whole', 'scars.whole', 'wreck.upper_mid', 'wreck.lower_mid', 'gun.0');

  it('is drawn in pieces none too big for a phone, 25 MB of them at most, in every state', () => {
    for (const list of [yard, after]) {
      for (const p of list) expect(Math.max(p.w, p.h)).toBeLessThanOrEqual(640);
      const bytes = list.reduce((n, p) => n + p.px.length, 0);
      // the two small pictures of the whole ship, made of these, take up to 1 MB more (a phone held sideways)
      expect(bytes / 1e6).toBeLessThanOrEqual(24);
    }
  });

  it('has nothing over the cells of her forward half before the Fall but the hangars and the gun', () => {
    const b = wholeEmber(true);
    for (let deck = 0; deck < SHIP_DECKS; deck++)
      for (let x = AFT_COLUMNS; x < SHIP_COLUMNS; x++) {
        if (!isShipCell(deck, x)) continue;
        const [cx, cy] = [colX(x) + 88, deckTop(deck) + 68];
        const inHangar = WING_HANGARS.some(
          (q) => cx > q.x && cx < q.x + TALL_HANGAR.w && cy > q.y && cy < q.y + TALL_HANGAR.h,
        );
        expect(b.get(L.inner.x + cx, L.inner.y + cy) !== 0, `${deck}.${x}`).toBe(inHangar);
      }
  });

  it('leaves the rooms open however hurt, and is one long body that comes down to the gun', () => {
    // as the arrival found her only the wrecked hangars and the gun stand among the cells
    const b = wholeEmber(false);
    expect([b.w, b.h]).toEqual([L.w, L.h]);
    let covered = 0;
    for (let y = 0; y < BLOCK.h; y++)
      for (let x = 0; x < 10 * 176; x++) if (b.get(L.inner.x + x, L.inner.y + y)) covered++;
    expect(covered).toBe(0);
    const span = (x: number): [number, number] => {
      const ys = Array.from({ length: L.h }, (_, y) => y).filter((y) => b.get(L.inner.x + x, y));
      return [ys[0]! - L.inner.y, ys.at(-1)! - L.inner.y];
    };
    // the citadel stands low, over the after half
    const [lo] = span(1100);
    expect(lo).toBeLessThanOrEqual(CITADEL[2]!.y1);
    expect(-lo).toBeLessThan(BLOCK.h * 0.4);
    // body, jaw in steps, gun
    const depths = [3000, 4400, 5000, 5600].map((x) => span(x)[1] - span(x)[0]);
    for (let i = 1; i < depths.length; i++) expect(depths[i]!).toBeLessThan(depths[i - 1]!);
    expect(L.w / L.h).toBeGreaterThan(2.9);
  });

  it('opens where it can be seen: on her plate, off her own old wounds, off what covers the cells', () => {
    for (const sheet of ['scars.half', 'scars.whole'] as const) {
      const list = (sheet === 'scars.half' ? yard : after).filter((p) => p.sheet === sheet);
      expect(list.map((p) => p.i)).toEqual(BATTLE_WOUNDS.map((_, i) => i));
      for (const p of list) expect(p.px.some((v) => v > 0)).toBe(true);
    }
    expect(new Set(BATTLE_WOUNDS.map((w) => w.stage))).toEqual(new Set([1, 2, 3]));
    for (const w of BATTLE_WOUNDS) {
      expect(w.x < 0 || w.x > BLOCK.w || w.y < 0 || w.y > BLOCK.h).toBe(true);
      for (const o of WOUNDS) expect(Math.hypot(w.x - o.x, w.y - o.y)).toBeGreaterThan(w.r + o.r);
    }
  });

  it('has every boat of the wing in one of four hangars, a picture each, and nothing twice in memory', () => {
    const boats = yard.filter((p) => p.kind === 'boat');
    const all = Array.from({ length: WING }, (_, i) => i + 1);
    expect([...new Set(boats.map((p) => p.i))].sort((a, b) => a - b)).toEqual(all);
    // four hangars, eight ships near and eight far, each painted once, in two halves; only the numbers are their own
    expect(yard.filter((p) => p.same !== undefined && p.kind === 'piece')).toHaveLength(6);
    expect(boats.filter((p) => p.same === undefined && p.h > 60)).toHaveLength(4);
    expect(boats.filter((p) => p.same === undefined && p.h <= 60)).toHaveLength(WING);
    for (const p of yard)
      if (p.same !== undefined) {
        const was = yard.find((q) => q.sheet === p.sheet && q.n === p.same)!;
        expect([was.w, was.h, was.step, p.px.length]).toEqual([p.w, p.h, p.step, 0]);
      }
    // the painter's worker hands every buffer over: no two parts may share one
    expect(new Set(yard.map((p) => p.px.buffer)).size).toBe(yard.length);
    expect(L.berths).toHaveLength(WING);
    L.berths.forEach((d, i) => {
      const h = WING_HANGARS[i >> 2]!;
      const [x, y] = [d.x - L.inner.x - h.x, d.y - L.inner.y - h.y];
      expect(x > 0 && x < TALL_HANGAR.w && y > 0 && y < TALL_HANGAR.h, `K-${i + 1}`).toBe(true);
      // and its picture stands where it flies from
      const mine = boats.filter((p) => p.i === i + 1);
      const [bx, by] = [d.x - L.inner.x, d.y - L.inner.y];
      expect(Math.min(...mine.map((p) => p.x)), `K-${i + 1}`).toBeLessThan(bx);
      expect(Math.max(...mine.map((p) => p.x + p.w)), `K-${i + 1}`).toBeGreaterThan(bx);
      expect(Math.min(...mine.map((p) => p.y)), `K-${i + 1}`).toBeLessThan(by);
      expect(Math.max(...mine.map((p) => p.y + p.h)), `K-${i + 1}`).toBeGreaterThan(by);
    });
    // after the Fall only the two that came home, burnt
    expect(new Set(after.flatMap((p) => (p.kind === 'boat' ? [p.i] : [])))).toEqual(
      new Set([1, 2]),
    );
  });

  it('has her muzzles over the rooms and the Dawnbreaker in front of everything', () => {
    for (const p of [...L.guns, L.missiles]) expect(p.y).toBeLessThan(L.inner.y);
    expect(L.dawnbreaker.x).toBeGreaterThan(L.inner.x + L.inner.w);
    expect(L.dawnbreaker.x).toBeLessThanOrEqual(L.bow.x);
    expect(L.bow.x).toBeLessThan(L.w);
    // a torn coil does not light until it is mended
    expect(chargeCoils(0).length).toBeLessThan(chargeCoils(1).length);
    expect(chargeCoils(2)).toEqual(chargeCoils('new'));
    for (const c of chargeCoils('new')) expect(c.x).toBeLessThan(BLOCK.w + 60);
  });

  it('is framed to the rooms she has', () => {
    const few = emberBattleLayout({ cells: 10, layers: 2 });
    expect(few.work).toMatchObject({ x: L.inner.x, y: L.inner.y, w: 1760, h: deckTop(1) + 136 });
    expect(few.inner).toEqual(L.inner);
    expect(L.work).toEqual(L.inner);
    expect(blockRect(FORWARD_SECTIONS[0]!).x).toBe(11 * 176);
    expect(SCREEN_IDLE).toBe(4);
  });
});

describe('K3 crew motions', () => {
  it('fit their cell for every outfit, armed or not, and differ frame from frame', () => {
    const looks = OUTFITS.flatMap((o, i) => [
      colonistLook(`k${i}`, o),
      ...(i % 3 === 0 ? [colonistLook(`n${i}`, o, undefined, true)] : []),
    ]);
    for (const [n, look] of looks.entries())
      for (const m of CREW_MOTION_NAMES) {
        const d = CREW_MOTIONS[m];
        // every motion for every look, one frame each; all its frames for a look in turn
        const all = CREW_MOTION_NAMES.indexOf(m) % looks.length === n;
        const frames = all ? Array.from({ length: d.frames }, (_, f) => f) : [d.still];
        const seen = new Set<number>();
        for (const f of frames) {
          const b = crewFrame(look, m, f);
          expect([b.w, b.h]).toEqual([MOTION_W, MOTION_H]);
          expect(inPalette(b)).toBe(true);
          const box = b.bounds()!;
          expect(box.x0 > 0 && box.y0 > 0 && box.x1 < MOTION_W - 1, `${m} ${f}`).toBe(true);
          seen.add(pixelHash(b));
        }
        // a swing may pass through the same place on its way back, never more
        expect(seen.size, m).toBeGreaterThanOrEqual(Math.max(1, frames.length - 1));
      }
  }, 60_000);

  it('stand on MOTION_FOOT', () => {
    const box = crewFrame(colonistLook('f', 'casual'), 'read', 0).bounds()!;
    expect(Math.abs(box.y1 - MOTION_FOOT.y)).toBeLessThanOrEqual(1);
    expect(Math.abs((box.x0 + box.x1) / 2 - MOTION_FOOT.x)).toBeLessThanOrEqual(3);
  });

  it('hold still on one frame with reduced motion, and play once when they should', () => {
    for (const m of CREW_MOTION_NAMES) {
      const d = CREW_MOTIONS[m];
      expect(motionFrame(m, 987, true)).toBe(d.still);
      expect(d.still).toBeLessThan(d.frames);
      if (d.ms > 0) expect(motionFrame(m, d.ms * d.frames)).toBe(d.cycles ? 0 : d.frames - 1);
    }
    expect(motionFrame('carry', CARRY.ms * CARRY.frames)).toBe(0);
  });

  it('is held by the hands: there is a figure at the grip, and nothing above it but fingers', () => {
    for (const o of OUTFITS) {
      const b = crewFrame(colonistLook('g', o), 'dangle', 0);
      const near = (r: number): boolean => {
        for (let y = -r; y <= r; y++)
          for (let x = -r - 3; x <= r + 3; x++)
            if (b.get(DANGLE_GRIP.x + x, DANGLE_GRIP.y + y) !== TRANSPARENT) return true;
        return false;
      };
      expect(near(3), o).toBe(true);
      expect(b.bounds()!.y0, o).toBeGreaterThan(DANGLE_GRIP.y - 8);
    }
  });

  it('has a second work motion for every kind of room with a crew', () => {
    for (const { id: r } of ROOMS.filter(takesCrew))
      expect(CREW_MOTIONS[SECOND_WORK[r]!], r).toBeDefined();
  });

  it('carries whoever is hurt, in their own clothes', () => {
    const a = colonistLook('a', 'hardhat');
    expect(pixelHash(carriedFrame(a, colonistLook('b', 'labcoat'), 0))).not.toBe(
      pixelHash(carriedFrame(a, colonistLook('b', 'casual'), 0)),
    );
  });

  it("leaves the ship's own colonists as they were", () => {
    const sheet = colonistSheet(colonistLook('c1', 'officer'));
    expect([sheet.w % COLONIST_W, sheet.h % COLONIST_H]).toEqual([0, 0]);
    expect(pixelHash(sheet)).toBe(2166217448);
  });
});

describe('K3 the hangar deck', () => {
  const tiles = parseMap(HANGAR_DECK).tiles;
  const at = (x: number, y: number): TileType | undefined => tiles[y]?.[x];

  it('is a legal map, 32 by 20', () => {
    expect(validateMap(HANGAR_DECK)).toEqual([]);
    expect([HANGAR_DECK.width, HANGAR_DECK.height]).toEqual([32, 20]);
  });

  it('stands its hole, boats and loader on the tiles the rules know', () => {
    const S = HANGAR_SITES;
    for (let x = S.hole.x0; x <= S.hole.x1; x++) expect(at(x, S.hole.y)).not.toBe('full');
    for (const x of [S.hole.x0 - 1, S.hole.x1 + 1]) expect(at(x, S.hole.y)).toBe('full');
    expect(at(S.loader.x, S.loader.y)).toBe('full');
    expect(at(S.loader.x - 1, S.loader.y)).toBe('half');
    for (const b of S.boats)
      for (let i = 0; i < 3; i++)
        expect(at(b.along === 'x' ? b.x + i : b.x, b.along === 'x' ? b.y : b.y + i)).toBe('full');
  });

  it('meets the enemy in the order the script teaches: nobody near the start, one alone first', () => {
    const start = HANGAR_DECK.soldierSpawns;
    const far = (p: { x: number; y: number }): number =>
      Math.min(...start.map((s) => Math.max(Math.abs(s.x - p.x), Math.abs(s.y - p.y))));
    const pods = HANGAR_DECK.pods
      .map((p) => ({ n: p.units.length, d: Math.min(...p.units.map((u) => far(u.pos))) }))
      .sort((a, b) => a.d - b.d);
    expect(pods[0]!.d).toBeGreaterThanOrEqual(10);
    expect(pods.map((p) => p.n)).toEqual([1, 2, 3]);
    expect(new Set(HANGAR_DECK.pods.flatMap((p) => p.units.map((u) => u.defId)))).toEqual(
      new Set(['mote', 'skitter']),
    );
  });

  it('draws every cover tile as something of the hangar, at every turn', () => {
    const theme = hangarTheme();
    const kinds = new Set<string>();
    for (const rot of [0, 1, 2, 3] as const)
      tiles.forEach((row, y) =>
        row.forEach((t, x) => {
          const p = theme.piece?.(t, x, y, rot);
          if (t === 'full' || t === 'half' || t === 'destructible') {
            const m = /^p:(.*):([0-3])$/.exec(p?.frame ?? '');
            expect(m, `${t} at ${x},${y}`).not.toBeNull();
            kinds.add(m![1]!);
          } else expect(p ?? null).toBeNull();
        }),
      );
    for (const k of [
      'boat_tail',
      'boat_mid1',
      'boat_mid2',
      'boat_nose',
      'loader',
      'loader_fork',
      'hangar_cut_l',
      'hangar_cut_r',
      'hangar_gas',
    ])
      expect(kinds.has(k), k).toBe(true);
    for (const k of kinds)
      expect(propPiece(k as Parameters<typeof propPiece>[0], 0).buf.bounds(), k).not.toBeNull();
  });

  it('turns the launch rails with the camera, and finds every piece in the baked sets', () => {
    const atlases = setsForTheme('outskirts', 'hangar').map((t) => bakeTileSet(t));
    const board = new PixelBoard(atlases, tiles, 'outskirts', null, null, hangarTheme());
    const dims = { w: HANGAR_DECK.width, h: HANGAR_DECK.height };
    const rail = { x: HANGAR_SITES.rails[0], y: 10 };
    for (const rot of [0, 1, 2, 3] as const) {
      tiles.forEach((row, y) =>
        row.forEach((t, x) => {
          const p = board.pieceFor(t, x, y, rot);
          if (p) expect(board.has(p.frame), p.frame).toBe(true);
        }),
      );
      // chunk images are in world px, the board's middle at (0, 0)
      const n = dims.w + dims.h;
      const rect = { x: -n * 16, y: -n * 8, w: n * 32, h: n * 16 };
      const c = { cx: 0, cy: 0, x0: rail.x, y0: rail.y, x1: rail.x + 1, y1: rail.y + 3 };
      const { buf } = board.composeChunk(tiles, rot, dims, c, rect);
      // three rail tiles in a line: the bright rail is a two-to-one line down their middle
      const lit: [number, number][] = [];
      for (let y = 0; y < buf.h; y++)
        for (let x = 0; x < buf.w; x++) if (buf.get(x, y) === ROCK[4]) lit.push([x, y]);
      expect(lit.length, `rot ${rot}`).toBeGreaterThan(60);
      // turned the wrong way there would be three short rails side by side
      const off = lit.map(([x, y]) => y - ((rot % 2 ? 1 : -1) * x) / 2);
      expect(Math.max(...off) - Math.min(...off), `rot ${rot}`).toBeLessThan(8);
    }
  }, 60_000);
});
