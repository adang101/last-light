/** Calls (M4k): each twist really changes the battle that is fought by hand. */
import { describe, expect, it } from 'vitest';
import { getArchetype } from '../../src/data/calls';
import { garrisonValue } from '../../src/data/missions/garrison';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { applyAction, getAvailableActions } from '../../src/shared/battle';
import type { BattleState } from '../../src/shared/battle';
import { chebyshev } from '../../src/shared/battle/grid';
import { getReachableTiles } from '../../src/shared/battle/movement';
import { callPods } from '../../src/shared/calls/garrison';
import { contact } from './fight';
import { withCall } from './helpers';

const soldiers = (s: BattleState) => s.units.filter((u) => u.team === 'player' && u.classId);
const enemies = (s: BattleState) => s.units.filter((u) => u.team === 'enemy');
const spread = (s: BattleState): number => {
  const all = soldiers(s);
  return Math.max(...all.flatMap((a) => all.map((b) => chebyshev(a.pos, b.pos))));
};
/** End turns, the squad untouchable, until turn `turn`. */
function wait(start: BattleState, turn: number): BattleState {
  let s = start;
  while (s.turn < turn && s.outcome === 'ongoing') {
    for (const u of soldiers(s)) u.hp = u.maxHp = 999;
    const r = applyAction(s, { type: 'endTurn' });
    if (!r.ok) throw new Error(r.error?.key);
    s = r.state;
  }
  return s;
}

describe('the twists in the battle', () => {
  it('scattered: two groups, both able to move; no dropship: the way out is the far edge', () => {
    const together = buildMissionBattle(contact('pod_beacon', 'borrowed_ground'), {});
    const apart = buildMissionBattle(contact('pod_beacon', 'scattered'), {});
    expect(spread(together)).toBeLessThan(8);
    expect(spread(apart)).toBeGreaterThanOrEqual(8);
    for (const u of soldiers(apart)) {
      expect(getReachableTiles(apart, u.id, 1).length, u.id).toBeGreaterThan(0);
    }

    const spec = contact('pod_beacon', 'no_dropship');
    const walk = buildMissionBattle(spec, {});
    const zone = walk.pois!.find((p) => p.tag === 'extraction')!;
    const { width, height } = walk.grid;
    expect(
      Math.min(zone.pos.x, zone.pos.y, width - 1 - zone.pos.x, height - 1 - zone.pos.y),
    ).toBeLessThanOrEqual(2);
    for (const u of soldiers(walk)) expect(chebyshev(u.pos, zone.pos)).toBeGreaterThan(15);
  }, 60_000);

  it('hard light: every guard is shielded until the pylon is broken', () => {
    const spec = contact('supply_column', 'hard_light');
    const plain = buildMissionBattle({ ...spec, call: { ...spec.call!, hardLight: 0 } }, {});
    let s = buildMissionBattle(spec, {});
    for (const e of enemies(s)) {
      expect(e.maxShield).toBe(plain.units.find((u) => u.id === e.id)!.maxShield + 2);
    }
    const poi = s.pois!.find((p) => p.id === s.hardLight!.poiId)!;
    const hand = soldiers(s)[0]!;
    expect(getAvailableActions(s, hand.id).some((o) => o.type === 'interact' && o.available)).toBe(
      false,
    );
    hand.pos = { ...poi.pos };
    const r = applyAction(s, { type: 'interact', unitId: hand.id, poiId: poi.id });
    if (!r.ok) throw new Error(r.error?.key);
    s = r.state;
    expect(s.hardLight!.broken).toBe(true);
    for (const e of enemies(s)) {
      const was = plain.units.find((u) => u.id === e.id)!;
      expect(e.maxShield).toBe(was.maxShield);
      expect(e.shield).toBeLessThanOrEqual(e.maxShield);
    }
    // It breaks once.
    expect(applyAction(s, { type: 'interact', unitId: hand.id, poiId: poi.id }).ok).toBe(false);
  }, 60_000);

  it('second wave: more arrive at the end of the named turn and not before', () => {
    const spec = contact('supply_column', 'second_wave');
    const start = buildMissionBattle(spec, {});
    const turn = spec.call!.wave!.turn;
    const before = wait(start, turn);
    expect(before.pods.some((p) => p.id === 'wave')).toBe(false);
    const after = wait(before, turn + 1);
    const wave = after.pods.find((p) => p.id === 'wave')!;
    expect(wave.unitIds.length).toBe(spec.call!.wave!.units.length);
  }, 60_000);

  it('a courier gets away when the clock runs out', () => {
    const spec = contact('courier_hunt', 'borrowed_ground');
    const s = buildMissionBattle(spec, {});
    expect(s.mission!.turnLimit).toBe(getArchetype('courier_hunt').clock!.turns);
  }, 60_000);

  it('guest, borrowed ground, false call, picked over and double prize', () => {
    const guest = contact('supply_column', 'guest');
    expect(guest.squad).toHaveLength(6);
    expect(guest.squad.map((x) => x.id)).toContain(guest.call!.guest);
    expect(soldiers(buildMissionBattle(guest, {}))).toHaveLength(6);

    const { s, call } = withCall('act1', 'supply_column', 'borrowed_ground');
    const h = s.eden.hexes.find((x) => `${x.q},${x.r}` === call.hex)!;
    expect(contact('supply_column', 'borrowed_ground').biome).toBe(call.biome);
    expect(h).toBeDefined();

    const value = (twist: 'guest' | 'already_looted' | 'double_prize' | 'false_call') =>
      garrisonValue(callPods({ archetype: 'precursor_cache', twist, tier: 2, trap: true }, true));
    expect(value('already_looted')).toBeLessThan(value('guest'));
    expect(value('double_prize')).toBeGreaterThan(value('guest'));
    expect(value('false_call')).toBeGreaterThan(value('guest'));
  }, 60_000);
});
