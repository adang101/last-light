/** Soldiers on the roster are not crew: the ship's jobs, builders and send-down lists skip them (M3c review). */
import { describe, expect, it } from 'vitest';
import { isCrew } from '../../src/shared/colony';
import { pickBuilder } from '../../src/game/colony/buildPlan';
import { rosterRows } from '../../src/game/colony/assignPlan';
import { sendCandidates } from '../../src/game/eden/settlementPanel';
import { TIPS } from '../../src/game/colony/tips';
import { baseWithSquad } from '../missions/helpers';

describe('isCrew', () => {
  it('is aboard and not on the soldier roster', () => {
    const { s, ids } = baseWithSquad(1, 0, ['rifleman']);
    const soldier = s.colonists.find((c) => c.id === ids[0])!;
    const civilian = s.colonists.find((c) => !c.soldier && c.settlementId === null)!;
    expect(isCrew(s, soldier)).toBe(false);
    expect(isCrew(s, civilian)).toBe(true);
    soldier.soldier!.active = false; // stood down: back on the crew
    expect(isCrew(s, soldier)).toBe(true);
  });

  it('keeps soldiers out of the builder pick, the roster idle flag and the send-down list', () => {
    const { s, ids } = baseWithSquad(1, 0, ['rifleman']);
    expect(pickBuilder(s)).not.toBe(ids[0]);
    expect(sendCandidates(s).some((e) => e.id === ids[0])).toBe(false);
    expect(rosterRows(s, 'name' as never).find((r) => r.colonistId === ids[0])?.idle).toBe(false);
  });

  it('with only soldiers idle, the idle-hands tip stays quiet', () => {
    const { s } = baseWithSquad(1, 0, ['rifleman']);
    const idle = TIPS.find((t) => t.id === 'idle')!;
    const ctx = { busy: false, elapsedMs: 5000, hasSelected: true, builtSomething: false };
    for (const c of s.colonists) if (!c.soldier) c.roomId = s.rooms[0]!.id;
    expect(idle.when(s, ctx)).toBe(false);
  });
});
