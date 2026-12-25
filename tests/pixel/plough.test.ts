import { describe, expect, it } from 'vitest';
import {
  PIXEL_UNITS,
  POSE_MS,
  bakeFrame,
  pixelKindOfUnit,
  withPixelVariants,
} from '../../src/game/pixel/atlas';
import { actTwoSections, facingOf, machine } from '../../src/game/pixel/actTwoSections';
import { HIP_REACH, ploughFacing } from '../../src/game/pixel/plough';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { EMBER, PALETTE } from '../../src/game/pixel/palette';
import {
  coreExposed,
  hullHides,
  mortarMark,
  ploughLinks,
  strideOf,
  PLOUGH_IDLE_PACE,
  PLOUGH_PACE,
} from '../../src/game/battle/ploughRig';
import { selectPose, type PoseInput } from '../../src/game/battle/pixelPose';
import { unitPixelKind } from '../../src/game/battle/battleFxModel';
import type { BattleEvent, BattleState } from '../../src/shared/battle';
import { scenario, unit } from '../battle/helpers';

/** The core (e1) and its legs (e2, e3, e4), as tests/campaign/plough.test.ts stands them. */
const plough = (soldiers: { x: number; y: number }[]) =>
  scenario({
    seed: 1,
    soldiers: soldiers.map((pos) => ({ classId: 'heavy' as const, pos })),
    enemies: [
      { defId: 'plough_core', pos: { x: 5, y: 2 } },
      { defId: 'plough_leg', pos: { x: 4, y: 2 } },
      { defId: 'plough_leg', pos: { x: 6, y: 2 } },
      { defId: 'plough_leg', pos: { x: 5, y: 1 } },
    ],
  });
const kill = (s: BattleState, ...ids: string[]): BattleState => {
  const out = structuredClone(s);
  for (const id of ids) Object.assign(unit(out, id), { status: 'dead', hp: 0 });
  return out;
};

describe('the Plough’s art', () => {
  it('has a look for each state, all loaded with the machine', () => {
    const leg = { defId: 'plough_leg', team: 'enemy' as const, maxHp: 12 };
    expect(pixelKindOfUnit({ ...leg, hp: 7 })).toBe('plough_leg');
    expect(pixelKindOfUnit({ ...leg, hp: 6 })).toBe('plough_leg_damaged');
    const s = plough([{ x: 5, y: 7 }]);
    const look = (st: BattleState) => unitPixelKind(unit(st, 'e1'), coreExposed(st));
    expect(look(s)).toBe('plough_core');
    expect(look(kill(s, 'e2'))).toBe('plough_core');
    expect(look(kill(s, 'e2', 'e3'))).toBe('plough_core_open');
    expect(withPixelVariants(['plough_core', 'plough_leg'])).toEqual(
      expect.arrayContaining(['plough_core_open', 'plough_leg_damaged']),
    );
  });

  it('towers over a soldier and carries its hull above his head', () => {
    for (let f = 0; f < 8; f++) {
      const him = bakeFrame('rifleman', 'idle', f, 0).bounds()!;
      const soldier = him.y1 - him.y0 + 1;
      const { anchor } = PIXEL_UNITS.plough_core;
      const core = bakeFrame('plough_core', 'idle', f, 0);
      expect(anchor.y - core.bounds()!.y0).toBeGreaterThan(soldier * 2);
      // from the ground to a soldier's shoulders only the share, narrower than the soldier (24 px)
      let widest = 0;
      for (let y = anchor.y - 38; y < anchor.y - 12; y++) {
        let n = 0;
        for (let x = 0; x < core.w; x++) if (core.get(x, y)) n++;
        widest = Math.max(widest, n);
      }
      expect(widest).toBeLessThan(24);
    }
  }, 60_000);

  it('turns every leg to its core, so the thigh meets the hull a tile away', () => {
    expect(facingOf(ploughFacing({ x: -1, y: -1 }, { x: 0, y: 0 }))).toBe(0);
    expect(facingOf(ploughFacing({ x: 1, y: 1 }, { x: 0, y: 0 }))).toBe(4);
    expect(HIP_REACH).toBeLessThan(45);
    // the leg's picture reaches toward the core at hull height
    const b = bakeFrame('plough_leg', 'idle', facingOf({ x: 1, y: -1 }), 0); // straight right on screen
    const { anchor } = PIXEL_UNITS.plough_leg;
    let far = 0;
    for (let y = anchor.y - 100; y < anchor.y - 74; y++)
      for (let x = 0; x < b.w; x++) if (b.get(x, y)) far = Math.max(far, x - anchor.x);
    expect(far).toBeGreaterThanOrEqual(30);
  });

  it('burns where it is hurt, and leaves a low wreck', () => {
    const hot = (k: 'plough_leg' | 'plough_leg_damaged' | 'plough_core' | 'plough_core_open') =>
      [...bakeFrame(k, 'idle', 0, 0).px].filter((c) => c === EMBER[2]).length;
    expect(hot('plough_leg')).toBe(0);
    expect(hot('plough_leg_damaged')).toBeGreaterThan(10);
    expect(hot('plough_core')).toBe(0);
    expect(hot('plough_core_open')).toBeGreaterThan(60);
    for (const [k, h] of [
      ['plough_leg', 50],
      ['plough_core', 90],
    ] as const) {
      const w = bakeFrame(k, 'downed', 0, 0);
      expect(PIXEL_UNITS[k].anchor.y - w.bounds()!.y0).toBeLessThan(h);
    }
  });

  it('paints the lab, every picture its own', () => {
    const items = actTwoSections('plough').flatMap((s) => s.items);
    expect(items.length).toBeGreaterThan(18);
    for (const i of items) expect(i.buf.px.every((c) => c < PALETTE.length)).toBe(true);
    expect(new Set(items.map((i) => pixelHash(i.buf))).size).toBe(items.length);
    expect(pixelHash(machine({ legs: [[1, 0]] }))).toBe(pixelHash(machine({ legs: [[1, 0]] })));
  }, 60_000);
});

describe('the Plough on the board', () => {
  it('walks its parts as one stride', () => {
    const s = plough([{ x: 5, y: 7 }]);
    // a soldier's move is no part of it
    const step = (unitId: string): BattleEvent =>
      ({
        type: 'moved',
        unitId,
        from: { x: 0, y: 0 },
        path: [{ x: 1, y: 0 }],
        dash: false,
      }) as const;
    const events = [step('e1'), step('e2'), step('s1'), step('e3')];
    expect(strideOf(s, events, events[0]!).map((e) => e.unitId)).toEqual(['e1', 'e2']);
  });

  it('knows whom the mortar was laid on', () => {
    const s = plough([
      { x: 5, y: 7 },
      { x: 6, y: 7 },
      { x: 7, y: 7 },
    ]);
    expect(mortarMark(s, ['s1', 's2', 's3'])).toBe('s2');
    expect(mortarMark(s, ['s1', 's2'], [{ x: 4, y: 6 }])).toBe('s1');
    expect(mortarMark(s, [])).toBeNull();
  });

  it('goes see-through only for a soldier behind the hull', () => {
    const core = { x: 0, y: 0 };
    expect(hullHides(core, { x: 0, y: -32 })).toBe(true);
    expect(hullHides(core, { x: 32, y: -48 })).toBe(true);
    expect(hullHides(core, { x: 0, y: 16 })).toBe(false); // in front
    expect(hullHides(core, { x: 96, y: -32 })).toBe(false); // beside
    expect(hullHides(core, { x: 0, y: -160 })).toBe(false); // well behind
  });

  it('links a leg that stands further out, on whole pixels', () => {
    expect(ploughLinks({ x: 0, y: 0 }, { x: 30, y: 9 }, 1)).toEqual([]);
    const l = ploughLinks({ x: 0, y: 0 }, { x: 60, y: 25 }, 2);
    expect(l[0]).toEqual({ x: 0, y: 0 });
    expect(l.at(-1)).toEqual({ x: 60, y: 25 });
    expect(l.every((p) => Number.isInteger(p.x) && Number.isInteger(p.y))).toBe(true);
  });

  it('lays before it fires, strides slowly, and holds still under reduce motion', () => {
    const base: PoseInput = {
      status: 'active',
      aiming: false,
      overwatch: false,
      moving: false,
      shotAgeMs: null,
      hitAgeMs: null,
      timeMs: 0,
      phaseMs: 0,
      animate: true,
      pace: PLOUGH_PACE,
      idlePace: PLOUGH_IDLE_PACE,
    };
    expect(selectPose({ ...base, laying: true })).toEqual({ pose: 'aim', frame: 0 });
    expect(selectPose({ ...base, timeMs: POSE_MS.idle * 2.4 - 1 }).frame).toBe(0);
    expect(selectPose({ ...base, timeMs: POSE_MS.idle * 2.4 + 1 }).frame).toBe(1);
    expect(selectPose({ ...base, moving: true, timeMs: 130 }).frame).toBe(0);
    expect(selectPose({ ...base, moving: true, timeMs: 300 }).frame).toBe(1);
    expect(selectPose({ ...base, moving: true, timeMs: 300, animate: false }).frame).toBe(0);
    expect(selectPose({ ...base, pace: 1, moving: true, timeMs: 100 }).frame).toBe(1);
  });
});
