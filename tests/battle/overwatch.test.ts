import { describe, expect, it } from 'vitest';
import { act, eventsOfType, rowsWith, scenario, unit } from './helpers';

describe('overwatch', () => {
  it('fires at an enemy that moves into view, once', () => {
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 9 } }],
      enemies: [{ defId: 'mote', pos: { x: 5, y: 0 } }], // awake pod, 9 tiles away
    });
    const ow = act(s, { type: 'overwatch', unitId: 's1' });
    expect(unit(ow.state, 's1').overwatch).toBe(true);
    expect(unit(ow.state, 's1').ap).toBe(0);
    const r = act(ow.state, { type: 'endTurn' });
    const trig = eventsOfType(r.events, 'overwatch_triggered');
    expect(trig).toEqual([{ type: 'overwatch_triggered', unitId: 's1', targetId: 'e1' }]);
    const shots = eventsOfType(r.events, 'shot').filter((e) => e.overwatch);
    expect(shots).toHaveLength(1);
    expect(shots[0]).toMatchObject({ attackerId: 's1', targetId: 'e1' });
    // The trigger comes after the mote has stepped into view, and the shot follows it directly.
    const types = r.events.map((e) => e.type);
    expect(types.indexOf('moved')).toBeLessThan(types.indexOf('overwatch_triggered'));
    expect(types.indexOf('overwatch_triggered') + 1).toBe(types.indexOf('shot'));
    expect(unit(r.state, 's1').ammo).toBeLessThan(4); // spent a round (plus any return fire logic)
  });

  it('does not fire when the enemy stays out of view, or without ammo', () => {
    const far = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 0, y: 9 } }],
      enemies: [{ defId: 'warden', pos: { x: 9, y: 0 }, active: false }],
    });
    const w = act(act(far, { type: 'overwatch', unitId: 's1' }).state, { type: 'endTurn' });
    expect(eventsOfType(w.events, 'overwatch_triggered')).toHaveLength(0);

    const dry = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 9 } }],
      enemies: [{ defId: 'mote', pos: { x: 5, y: 0 } }],
    });
    unit(dry, 's1').ammo = 0;
    const rejected = act(dry, { type: 'hunker', unitId: 's1' });
    expect(
      eventsOfType(act(rejected.state, { type: 'endTurn' }).events, 'overwatch_triggered'),
    ).toHaveLength(0);
  });

  it('is blocked by line of sight', () => {
    const s = scenario({
      rows: rowsWith(
        Object.fromEntries(
          Array.from({ length: 20 }, (_, i) => [`${i % 10},${i < 10 ? 6 : 7}`, 'F']),
        ),
      ),
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 9 } }],
      enemies: [{ defId: 'mote', pos: { x: 5, y: 0 } }],
    });
    const r = act(act(s, { type: 'overwatch', unitId: 's1' }).state, { type: 'endTurn' });
    expect(eventsOfType(r.events, 'overwatch_triggered')).toHaveLength(0);
  });

  it('a kill on overwatch stops the enemy mid-move', () => {
    for (let seed = 1; seed < 80; seed++) {
      const s = scenario({
        soldiers: [{ classId: 'marksman', pos: { x: 5, y: 9 } }],
        enemies: [{ defId: 'mote', pos: { x: 5, y: 0 } }],
        seed,
      });
      const mote = unit(s, 'e1');
      mote.hp = 1;
      mote.defense = -100;
      const r = act(act(s, { type: 'overwatch', unitId: 's1' }).state, { type: 'endTurn' });
      if (unit(r.state, 'e1').status !== 'dead') continue;
      expect(eventsOfType(r.events, 'unit_died')[0]).toMatchObject({
        unitId: 'e1',
        cause: 'damage',
      });
      expect(unit(r.state, 'e1').pos.y).toBeGreaterThanOrEqual(1);
      expect(r.state.outcome).toBe('victory');
      return;
    }
    throw new Error('never killed');
  });
});

describe('pods', () => {
  it('stay asleep until a soldier sees them', () => {
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 9 } }],
      enemies: [{ defId: 'warden', pos: { x: 5, y: 0 }, active: false }],
    });
    // Asleep pods do nothing during the enemy phase.
    const idle = act(s, { type: 'endTurn' });
    expect(unit(idle.state, 'e1').pos).toEqual({ x: 5, y: 0 });
    expect(eventsOfType(idle.events, 'moved')).toHaveLength(0);
    // 9 tiles away: unseen. 8 tiles: seen.
    expect(s.pods[0]!.active).toBe(false);
    const r = act(s, { type: 'move', unitId: 's1', to: { x: 5, y: 8 } });
    expect(eventsOfType(r.events, 'pod_activated')).toEqual([
      { type: 'pod_activated', podId: 'p1', unitIds: ['e1'], cause: 'sight' },
    ]);
    expect(r.state.pods[0]!.active).toBe(true);
    // Awake: it now acts in the enemy phase.
    const e = act(r.state, { type: 'endTurn' });
    expect(eventsOfType(e.events, 'moved').some((m) => m.unitId === 'e1')).toBe(true);
  });

  it('are not woken through a wall', () => {
    const s = scenario({
      rows: rowsWith(
        Object.fromEntries(
          Array.from({ length: 20 }, (_, i) => [`${i % 10},${i < 10 ? 4 : 3}`, 'F']),
        ),
      ),
      soldiers: [{ classId: 'rifleman', pos: { x: 5, y: 9 } }],
      enemies: [{ defId: 'warden', pos: { x: 5, y: 1 }, active: false }],
    });
    const r = act(s, { type: 'move', unitId: 's1', to: { x: 5, y: 8 } });
    expect(eventsOfType(r.events, 'pod_activated')).toHaveLength(0);
  });
});
