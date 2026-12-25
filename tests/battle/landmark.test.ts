import { describe, expect, it, vi } from 'vitest';

// The scene classes under test draw with Phaser; what they decide is what matters here.
vi.mock('phaser', () => ({
  default: {
    GameObjects: { Container: class {} },
    Math: {
      Clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)),
      Vector2: class {},
    },
    TintModes: {},
    BlendModes: {},
  },
}));

import { EventPlayer } from '../../src/game/battle/EventPlayer';
import { IsoRenderer } from '../../src/game/battle/IsoRenderer';
import { Minimap } from '../../src/game/battle/Minimap';
import {
  LandmarkIntro,
  compass,
  edgeMarker,
  ploughBearing,
  type IntroHost,
} from '../../src/game/battle/landmark';
import { FirstSighting, openingFrame } from '../../src/game/battle/openingFrame';
import { STRIP_HIDE_SHARE, clearShift, coveredShare } from '../../src/game/battle/stripCover';
import {
  applyAction,
  createBattle,
  getShootTargets,
  getVisibleEnemies,
  getVisibleTiles,
  knownLandmarks,
} from '../../src/shared/battle';
import type { BattleState, Pos } from '../../src/shared/battle';
import { nextPloughAction } from '../campaign/ploughBot';
import { act, unit } from './helpers';

/** The machine far up a long field: core (e1) at y 2, its legs round it, one soldier out of its sight and it of theirs. */
const field = (soldier: Pos = { x: 5, y: 13 }, legs?: Pos[]): BattleState => {
  const enemies = [
    { defId: 'plough_core', pos: { x: 5, y: 2 } },
    ...(
      legs ?? [
        { x: 4, y: 2 },
        { x: 6, y: 2 },
        { x: 5, y: 1 },
      ]
    ).map((pos) => ({ defId: 'plough_leg', pos })),
  ];
  const state = createBattle({
    seed: 1,
    map: {
      id: 'test',
      nameKey: 'map.m1_skirmish.name',
      width: 24,
      height: 24,
      rows: Array.from({ length: 24 }, () => '.'.repeat(24)),
      soldierSpawns: [soldier],
      pods: enemies.map((e, i) => ({ id: `p${i + 1}`, units: [e] })),
    },
    squad: [{ id: 's1', callsign: 'S1', classId: 'heavy' }],
  });
  for (const pod of state.pods) Object.assign(pod, { active: true, revealed: true });
  return state;
};

describe('the Plough as a known landmark', () => {
  it('has its core known while unseen, and nothing else about it', () => {
    const s = field();
    expect(getVisibleEnemies(s)).toEqual([]);
    expect(knownLandmarks(s)).toEqual([
      { unitId: 'e1', defId: 'plough_core', pos: { x: 5, y: 2 } },
    ]);
    expect(getShootTargets(s, 's1')).toEqual([]);
    expect(applyAction(s, { type: 'shoot', unitId: 's1', targetId: 'e2' }).ok).toBe(false);
    unit(s, 'e1').status = 'dead';
    expect(knownLandmarks(s)).toEqual([]);
  });

  it('is played by a bot that knows no more than the player: unseen legs change nothing', () => {
    const a = field();
    const b = field(undefined, [
      { x: 20, y: 2 },
      { x: 21, y: 2 },
      { x: 20, y: 1 },
    ]);
    const move = nextPloughAction(a);
    expect(move).toMatchObject({ type: 'move' });
    expect(nextPloughAction(b)).toEqual(move);
  });

  it('is named with its bearing', () => {
    expect(ploughBearing(field())).toMatchObject({
      dist: 11,
      dir: 'n',
      down: 0,
      need: 2,
      shielded: true,
    });
    expect(compass({ x: 0, y: 0 }, { x: 5, y: 0 })).toBe('e');
    expect(compass({ x: 0, y: 5 }, { x: 5, y: 0 })).toBe('ne');
    expect(compass({ x: 5, y: 0 }, { x: 0, y: 5 })).toBe('sw');
  });

  it('stands on the board as a shape while out of sight', () => {
    const s = field();
    const sprites = new Map(
      s.units.map((u) => [
        u.id,
        {
          visible: true,
          silhouette: false,
          setVisible(v: boolean) {
            this.visible = v;
          },
          setSilhouette(v: boolean) {
            this.silhouette = v;
          },
          syncFrom() {},
          setAlpha() {},
          setCloaked() {},
        },
      ]),
    );
    const board = { sprites, addMissingSprites() {}, placeAll() {} };
    IsoRenderer.prototype.syncUnits.call(board as never, s, getVisibleTiles(s));
    expect(sprites.get('e1')).toMatchObject({ visible: true, silhouette: true });
    for (const leg of ['e2', 'e3', 'e4']) expect(sprites.get(leg)?.visible).toBe(false);
    const near = field({ x: 5, y: 8 });
    IsoRenderer.prototype.syncUnits.call(board as never, near, getVisibleTiles(near));
    expect(sprites.get('e1')).toMatchObject({ visible: true, silhouette: false });
  });

  it('is always marked on the minimap', () => {
    const circles: [number, number][] = [];
    const chain: unknown = new Proxy(
      {},
      {
        get: (_t, key) =>
          key === 'strokeCircle'
            ? (x: number, y: number) => (circles.push([x, y]), chain)
            : () => chain,
      },
    );
    const scene = { add: { graphics: () => chain, text: () => chain, zone: () => chain } };
    const map = new Minimap(scene as never, { onJump: () => {} });
    map.layout(0, 0, 96);
    const s = field();
    map.update(
      s,
      0,
      Array.from({ length: 4 }, () => ({ x: 0, y: 0 })),
      getVisibleTiles(s),
      null,
    );
    expect(circles.length).toBeGreaterThan(0);
  });

  it('has a marker on the screen edge only while it is out of view', () => {
    const area = { x: 0, y: 56, w: 390, h: 400 };
    expect(edgeMarker(area, { x: 100, y: 100 }, 30)).toBeNull();
    const up = edgeMarker(area, { x: 195, y: -900 }, 30)!;
    expect(up).toMatchObject({ x: 195, y: 86 });
    expect(up.angle).toBeCloseTo(-Math.PI / 2);
    const corner = [{ x: 0, y: 56, w: 170, h: 210 }];
    const past = edgeMarker(area, { x: -900, y: -700 }, 30, corner)!;
    expect(past.x > 170 || past.y > 266).toBe(true);
  });

  const host = (reduceMotion: boolean) => {
    const views: Pos[] = [];
    let after: (() => void) | null = null;
    let stopped = 0;
    const h: IntroHost = {
      home: { x: 0, y: 100 },
      target: { x: 0, y: 0 },
      reduceMotion,
      panTo: (p) => views.push(p),
      animate: (_ms, step, done) => {
        step(0.5);
        step(1);
        done();
        return () => stopped++;
      },
      wait: (_ms, done) => {
        after = done;
        return () => stopped++;
      },
    };
    return { h, views, run: () => after?.(), stopped: () => stopped };
  };

  it('is shown at the opening: over to it and back', () => {
    const t = host(false);
    const intro = new LandmarkIntro(t.h);
    intro.start();
    expect(t.views).toEqual([
      { x: 0, y: 50 },
      { x: 0, y: 0 },
    ]);
    t.run();
    expect(t.views.at(-1)).toEqual({ x: 0, y: 100 });
    expect(intro.running).toBe(false);
  });

  it('cuts under reduced motion, and a tap ends it on the squad', () => {
    const t = host(true);
    const intro = new LandmarkIntro(t.h);
    intro.start();
    expect(t.views).toEqual([{ x: 0, y: 0 }]);
    expect(intro.skip()).toBe(true);
    expect(t.views.at(-1)).toEqual({ x: 0, y: 100 });
    expect(t.stopped()).toBe(1);
    expect(intro.skip()).toBe(false);
  });

  it('is framed once, at the first real sighting, keeping the zoom the player chose', () => {
    const asked: (readonly number[])[] = [];
    const build = (levels: readonly number[]) => (asked.push(levels), null);
    const sighting = new FirstSighting();
    sighting.take(false, build);
    expect(asked).toEqual([]);
    sighting.choose(3);
    sighting.take(true, build);
    sighting.take(true, build);
    expect(asked).toEqual([[3]]);
  });

  it('never turns the board to frame it', () => {
    // a pair that fits turned a quarter, but not as the player holds it
    const dims = { w: 56, h: 56 };
    const area = { x: 0, y: 56, w: 390, h: 720 };
    const squad = { gx: 30.5, gy: 30.5, half: 24, up: 90, down: 16 };
    const boss = { gx: 48.5, gy: 12.5, half: 66, up: 182, down: 16 };
    const at = (rot: 0 | 1) => openingFrame([squad, boss], area, [], dims, (l) => l / 2, rot);
    expect(at(1)).not.toBeNull();
    expect(at(0)).toBeNull();
  });
});

describe('a mortar from out of sight', () => {
  const play = async (soldier: Pos) => {
    const before = field(soldier);
    const res = act(before, { type: 'endTurn' });
    const trace = vi.fn();
    const lines: string[] = [];
    const sprite = (id: string) => ({
      unitId: id,
      defId: unit(before, id).defId,
      silhouette: false,
      visible: true,
      gx: 0,
      gy: 0,
      x: 0,
      y: 0,
      gz: 0,
      shield: 0,
      hp: 1,
      maxShield: 0,
      status: 'active',
      setVisible() {},
      setSilhouette() {},
      faceToward() {},
      redraw() {},
      playHit() {},
      setStatuses() {},
      setLook() {},
    });
    const sprites = new Map(before.units.map((u) => [u.id, sprite(u.id)]));
    const nothing = () => Promise.resolve();
    const renderer = {
      sprites,
      trace,
      wholeBoard: true,
      toWorld: () => ({ x: 0, y: 0 }),
      isInView: () => true,
      floatText: nothing,
      burst: nothing,
      flash: nothing,
      tracer: nothing,
      placeAll() {},
    };
    const player = new EventPlayer({} as never, renderer as never, {
      speed: () => 'skip',
      reduceMotion: () => true,
      log: (l) => lines.push(l),
      banner: () => {},
      alive: () => true,
    });
    await player.play(before, res.state, res.events);
    return { trace, lines };
  };

  it('is traced back to the machine, and said in words', async () => {
    const out = await play({ x: 5, y: 13 }); // within the mortar's 11, beyond the squad's sight
    expect(out.trace).toHaveBeenCalledTimes(1);
    expect(out.lines.join(' ')).toContain('Mortar fire from the Plough, 11 tiles north');
    const near = await play({ x: 5, y: 8 });
    expect(near.trace).not.toHaveBeenCalled();
  });
});

describe('health strips under the controls', () => {
  const strip = { l: 100, r: 140, t: 100, b: 108 };
  it('hide only when mostly covered', () => {
    expect(coveredShare(strip, [{ x: 0, y: 0, w: 110, h: 300 }])).toBeCloseTo(0.25);
    expect(coveredShare(strip, [{ x: 0, y: 0, w: 110, h: 300 }])).toBeLessThan(STRIP_HIDE_SHARE);
    expect(coveredShare(strip, [{ x: 0, y: 0, w: 140, h: 300 }])).toBe(1);
  });

  it("move the selected soldier's strip clear of the control", () => {
    const rects = [{ x: 0, y: 56, w: 170, h: 210 }];
    const area = { x: 0, y: 56, w: 390, h: 400 };
    const by = clearShift(strip, rects, area);
    const moved = { l: strip.l + by.x, r: strip.r + by.x, t: strip.t + by.y, b: strip.b + by.y };
    expect(coveredShare(moved, rects)).toBe(0);
    expect(moved.l).toBeGreaterThanOrEqual(area.x);
    expect(clearShift(moved, rects, area)).toEqual({ x: 0, y: 0 });
  });
});

describe("the board's strips", () => {
  const sprite = (id: string, x: number) => {
    const got = { shift: null as null | { x: number; y: number }, covered: null as null | boolean };
    return {
      got,
      s: {
        unitId: id,
        visible: true,
        silhouette: false,
        status: 'active',
        depth: 0,
        overlayRect: () => ({ l: x, r: x + 40, t: 100, b: 108 }),
        setOverlayLayout() {},
        setOverlayShift: (dx: number, dy: number) => (got.shift = { x: dx, y: dy }),
        setOverlayCovered: (v: boolean) => (got.covered = v),
      },
    };
  };
  it("always shows the selected soldier's, moved clear of the controls", () => {
    const chosen = sprite('a', 20);
    const other = sprite('b', 140); // a quarter under the control
    const board = {
      sprites: new Map([
        ['a', chosen.s],
        ['b', other.s],
      ]),
      emphasis: new Set(['a']),
      scale: 1,
      world: { x: 0, y: 0 },
      area: { x: 0, y: 0, w: 390, h: 500 },
      covered: [{ x: 0, y: 0, w: 150, h: 200 }],
      toScreenBox: (IsoRenderer.prototype as unknown as { toScreenBox: unknown }).toScreenBox,
      underControls: (IsoRenderer.prototype as unknown as { underControls?: unknown })
        .underControls,
    };
    (IsoRenderer.prototype as unknown as { declutter(): void }).declutter.call(board);
    expect(chosen.got.covered).toBe(false);
    expect(chosen.got.shift).not.toEqual({ x: 0, y: 0 });
    expect(other.got.covered).toBe(false);
  });
});
