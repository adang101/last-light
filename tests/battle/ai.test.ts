import { describe, expect, it } from 'vitest';
import { act, eventsOfType, rowsWith, scenario, unit } from './helpers';
import { createBattle, DEFAULT_SQUAD } from '../../src/shared/battle';
import { decideEnemy } from '../../src/shared/battle/ai';
import { M1_SKIRMISH_SMALL as M1_SKIRMISH } from '../../src/data';
import type { MapDef } from '../../src/shared/battle';

describe('enemy AI', () => {
  it('focus-fires the wounded, exposed soldier', () => {
    const s = scenario({
      soldiers: [
        { classId: 'rifleman', pos: { x: 3, y: 5 } },
        { classId: 'rifleman', pos: { x: 3, y: 7 } },
      ],
      enemies: [{ defId: 'warden', pos: { x: 8, y: 6 } }],
    });
    unit(s, 's2').hp = 2;
    const d = decideEnemy(s, unit(s, 'e1'));
    expect(d).toEqual({ kind: 'shoot', targetId: 's2' });
  });

  it('is deterministic: same state, same decision', () => {
    const s = createBattle({ seed: 9, map: M1_SKIRMISH, squad: DEFAULT_SQUAD });
    s.pods.forEach((p) => (p.active = true));
    const e = s.units.find((u) => u.team === 'enemy')!;
    expect(decideEnemy(s, e)).toEqual(decideEnemy(structuredClone(s), e));
  });
});

describe('reinforcement drops', () => {
  const map: MapDef = {
    id: 'test',
    nameKey: 'map.m1_skirmish.name',
    width: 10,
    height: 10,
    rows: rowsWith({}),
    soldierSpawns: [{ x: 5, y: 9 }],
    pods: [{ id: 'p1', units: [{ defId: 'warden', pos: { x: 5, y: 0 } }] }],
    reinforcements: {
      firstTurn: 2,
      every: 2,
      maxWaves: 2,
      defId: 'mote',
      count: 3,
      spawns: [
        { x: 1, y: 0 },
        { x: 2, y: 0 },
        { x: 3, y: 0 },
      ],
    },
  };

  it('drops an awake wave of Motes in the environment phase of the scheduled turns only', () => {
    let s = createBattle({ seed: 1, map, squad: [DEFAULT_SQUAD[0]!] });
    const motes = () => s.units.filter((u) => u.defId === 'mote');
    const endTurn = () => {
      const r = act(s, { type: 'endTurn' });
      s = r.state;
      return r.events;
    };
    s.units[0]!.hp = 99;
    s.units[0]!.maxHp = 99;
    endTurn(); // turn 1 ends: nothing yet
    expect(motes()).toHaveLength(0);
    const ev = endTurn(); // turn 2 ends: wave 1
    expect(motes()).toHaveLength(3);
    expect(motes().every((m) => m.status === 'active')).toBe(true);
    const activated = eventsOfType(ev, 'pod_activated').find((e) => e.podId === 'reinforce_1');
    expect(activated?.unitIds).toHaveLength(3);
    expect(s.pods.find((p) => p.id === 'reinforce_1')?.active).toBe(true);
    endTurn(); // turn 3: no wave
    expect(motes().length).toBeLessThanOrEqual(3);
    endTurn(); // turn 4 ends: wave 2
    endTurn();
    endTurn(); // turn 6 would be wave 3: capped
    expect(s.reinforce?.waves).toBe(2);
    expect(new Set(s.units.map((u) => u.id)).size).toBe(s.units.length);
  });

  it('is absent (and invisible to saves) on maps that do not define it', () => {
    const s = createBattle({ seed: 1, map: M1_SKIRMISH });
    expect('reinforce' in s).toBe(false);
  });
});
