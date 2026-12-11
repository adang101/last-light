import { describe, expect, it } from 'vitest';
import { act, eventsOfType, rowsWith, scenario, unit } from './helpers';
import {
  applyAction,
  canPerform,
  findPath,
  getReachableTiles,
  getVisibleEnemies,
  getVisibleTiles,
  hasLineOfSight,
} from '../../src/shared/battle';

const at = <T extends { x: number; y: number }>(tiles: T[], x: number, y: number): T | undefined =>
  tiles.find((t) => t.x === x && t.y === y);

describe('movement', () => {
  const s = scenario({
    soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 5 } }],
    enemies: [{ defId: 'mote', pos: { x: 0, y: 0 }, active: false }],
  });
  // Same board, but the enemy is already awake so walking toward it is not cut short by a reveal.
  const s0 = scenario({
    soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 5 } }],
    enemies: [{ defId: 'mote', pos: { x: 0, y: 0 } }],
  });

  it('mobility 5 per move; diagonals cost 1.5; dash doubles the range', () => {
    const one = getReachableTiles(s, 's1', 1);
    expect(at(one, 5, 0)).toMatchObject({ cost: 5, apCost: 1 });
    expect(at(one, 8, 8)).toMatchObject({ cost: 4.5, apCost: 1 });
    expect(at(one, 9, 9)).toBeUndefined(); // 6 tiles
    const dash = getReachableTiles(s, 's1', 2);
    expect(at(dash, 9, 9)).toMatchObject({ cost: 6, apCost: 2 });
    expect(at(dash, 0, 5)).toMatchObject({ cost: 5, apCost: 1 });
    expect(at(dash, 5, 5)).toBeUndefined(); // own tile excluded
  });

  it('class and armor change mobility: heavy 4, medic 6', () => {
    const t = scenario({
      soldiers: [
        { classId: 'heavy', pos: { x: 5, y: 5 } },
        { classId: 'medic', pos: { x: 1, y: 9 } },
      ],
      enemies: [{ defId: 'mote', pos: { x: 0, y: 0 }, active: false }],
    });
    expect(unit(t, 's1').mobility).toBe(4);
    expect(unit(t, 's2').mobility).toBe(6);
    expect(at(getReachableTiles(t, 's1', 1), 5, 1)).toBeDefined();
    expect(at(getReachableTiles(t, 's1', 1), 5, 0)).toBeUndefined();
  });

  it('cover objects and units block movement', () => {
    const t = scenario({
      rows: rowsWith({ '5,4': 'F', '6,5': 'h', '4,5': 'D' }),
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 5 } }],
      enemies: [{ defId: 'mote', pos: { x: 5, y: 6 }, active: false }],
    });
    const tiles = getReachableTiles(t, 's1', 2);
    expect(at(tiles, 5, 4)).toBeUndefined();
    expect(at(tiles, 6, 5)).toBeUndefined();
    expect(at(tiles, 4, 5)).toBeUndefined();
    expect(at(tiles, 5, 6)).toBeUndefined(); // enemy
    expect(findPath(t, 's1', { x: 5, y: 4 }, 2)).toBeNull();
  });

  it('a full wall cannot be crossed; the unit goes around if it can', () => {
    const wall = scenario({
      rows: rowsWith(Object.fromEntries(Array.from({ length: 10 }, (_, x) => [`${x},3`, 'F']))),
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 5 } }],
      enemies: [{ defId: 'mote', pos: { x: 0, y: 0 }, active: false }],
    });
    expect(at(getReachableTiles(wall, 's1', 2), 5, 2)).toBeUndefined();
    const gap = scenario({
      rows: rowsWith(
        Object.fromEntries(Array.from({ length: 9 }, (_, x) => [`${x},3`, 'F'])), // gap at x=9
      ),
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 5 } }],
      enemies: [{ defId: 'mote', pos: { x: 0, y: 0 }, active: false }],
    });
    const path = findPath(gap, 's1', { x: 9, y: 2 }, 2)!;
    expect(path.at(-1)).toEqual({ x: 9, y: 2 });
    expect(path.some((p) => p.x === 9 && p.y === 3)).toBe(true);
  });

  it('no cutting corners diagonally past cover', () => {
    const t = scenario({
      rows: rowsWith({ '5,4': 'F', '4,5': 'F' }),
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 5 } }],
      enemies: [{ defId: 'mote', pos: { x: 0, y: 0 }, active: false }],
    });
    const tile = at(getReachableTiles(t, 's1', 2), 4, 4)!;
    expect(tile.cost).toBeGreaterThan(1.5);
  });

  it('move costs 1 AP, dash 2; actions are validated, not thrown', () => {
    const r = act(s0, { type: 'move', unitId: 's1', to: { x: 5, y: 2 } });
    expect(unit(r.state, 's1').pos).toEqual({ x: 5, y: 2 });
    expect(unit(r.state, 's1').ap).toBe(1);
    expect(eventsOfType(r.events, 'moved')[0]).toMatchObject({ from: { x: 5, y: 5 }, dash: false });
    // The input state is never mutated.
    expect(unit(s0, 's1').pos).toEqual({ x: 5, y: 5 });
    // A dash-only tile is rejected as a move.
    const bad = applyAction(s0, { type: 'move', unitId: 's1', to: { x: 9, y: 9 } });
    expect(bad.ok).toBe(false);
    expect(bad.error?.key).toBe('battle.error.unreachable');
    expect(bad.state).toBe(s0);
    const d = act(s, { type: 'dash', unitId: 's1', to: { x: 9, y: 9 } });
    expect(unit(d.state, 's1').ap).toBe(0);
    expect(canPerform(d.state, { type: 'move', unitId: 's1', to: { x: 9, y: 8 } })).toMatchObject({
      ok: false,
      error: { key: 'battle.error.no_ap' },
    });
  });
});

describe('line of sight and vision', () => {
  it('full cover in the open blocks the line; half cover does not', () => {
    const full = scenario({
      rows: rowsWith({ '5,5': 'F' }),
      soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
      enemies: [{ defId: 'skitter', pos: { x: 8, y: 5 } }],
    });
    expect(hasLineOfSight(full.grid, { x: 2, y: 5 }, { x: 8, y: 5 })).toBe(false);
    expect(canPerform(full, { type: 'shoot', unitId: 's1', targetId: 'e1' })).toMatchObject({
      ok: false,
      error: { key: 'battle.error.no_los' },
    });
    expect(getVisibleEnemies(full)).toHaveLength(0);
    expect(getVisibleTiles(full)[5]![8]).toBe(false);
    const half = scenario({
      rows: rowsWith({ '5,5': 'h' }),
      soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
      enemies: [{ defId: 'skitter', pos: { x: 8, y: 5 } }],
    });
    expect(canPerform(half, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(true);
    expect(getVisibleEnemies(half)).toHaveLength(1);
  });

  it('cover hugged by the target is shot over (that is what makes it cover)', () => {
    const t = scenario({
      rows: rowsWith({ '7,5': 'F' }),
      soldiers: [{ classId: 'rifleman', pos: { x: 2, y: 5 } }],
      enemies: [{ defId: 'skitter', pos: { x: 8, y: 5 } }],
    });
    // Wall at (7,5) is adjacent to the skitter on the shooter's side: cover, not a blocker... but the
    // skitter is right behind it, so the shot is possible with -40.
    expect(canPerform(t, { type: 'shoot', unitId: 's1', targetId: 'e1' }).ok).toBe(true);
  });

  it('vision is 8 tiles', () => {
    const t = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 0, y: 5 } }],
      enemies: [
        { defId: 'skitter', pos: { x: 8, y: 5 } },
        { defId: 'skitter', pos: { x: 9, y: 5 } },
      ],
    });
    expect(getVisibleEnemies(t).map((u) => u.id)).toEqual(['e1']);
    expect(canPerform(t, { type: 'shoot', unitId: 's1', targetId: 'e2' })).toMatchObject({
      ok: false,
      error: { key: 'battle.error.no_los' },
    });
  });
});
