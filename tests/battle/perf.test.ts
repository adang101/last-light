import { describe, expect, it } from 'vitest';
import { M1_SKIRMISH } from '../../src/data';
import {
  applyAction,
  createBattle,
  getVisibleTiles,
  getReachableTiles,
  refreshExplored,
} from '../../src/shared/battle';
import type { BattleState } from '../../src/shared/battle';
import { synthMap } from './synth';

/** Wake every pod, make the squad tough, and time whole enemy phases. */
function enemyPhaseMsPerEnemy(state: BattleState, turns: number): number {
  const s = structuredClone(state);
  for (const p of s.pods) {
    p.active = true;
    p.revealed = true;
  }
  for (const u of s.units) if (u.team === 'player') u.hp = u.maxHp = 9999;
  let cur = s;
  let ms = 0;
  let acted = 0;
  for (let i = 0; i < turns; i++) {
    const alive = cur.units.filter((u) => u.team === 'enemy' && u.status !== 'dead').length;
    const t0 = performance.now();
    const r = applyAction(cur, { type: 'endTurn' });
    ms += performance.now() - t0;
    acted += alive;
    expect(r.ok).toBe(true);
    cur = r.state;
  }
  return ms / acted;
}

describe('performance on big maps', () => {
  it.each([
    ['56x56 skirmish', () => createBattle({ seed: 1, map: M1_SKIRMISH })],
    ['40x40 synthetic', () => createBattle({ seed: 1, map: synthMap(40, 12) })],
  ] as const)('%s: an enemy turn resolves in well under 50 ms', (_name, make) => {
    const state = make();
    enemyPhaseMsPerEnemy(state, 1); // warm up the JIT
    const perEnemy = enemyPhaseMsPerEnemy(state, 8);
    expect(perEnemy).toBeLessThan(50);
  });

  it('40x40: visibility, exploration and reachability are cheap', () => {
    const state = createBattle({ seed: 1, map: synthMap(40, 12) });
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) {
      getVisibleTiles(state);
      refreshExplored(state);
      getReachableTiles(state, 's1', 2);
    }
    expect((performance.now() - t0) / 10).toBeLessThan(25);
  });

  it('far-away enemies still close in (cheap approach) when no soldier is within the search radius', () => {
    const state = createBattle({ seed: 1, map: synthMap(40, 1) });
    const s = structuredClone(state);
    s.pods[0]!.active = true;
    const e = s.units.find((u) => u.team === 'enemy')!;
    const before = Math.hypot(e.pos.x - 1, e.pos.y - 38);
    let cur = s;
    for (let i = 0; i < 3; i++) cur = applyAction(cur, { type: 'endTurn' }).state;
    const after = cur.units.find((u) => u.id === e.id)!;
    expect(Math.hypot(after.pos.x - 1, after.pos.y - 38)).toBeLessThan(before - 4);
  });
});
