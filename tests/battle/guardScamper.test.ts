import { describe, expect, it } from 'vitest';
import { createBattle } from '../../src/shared/battle';
import type { MapDef, Pos } from '../../src/shared/battle';
import { act, eventsOfType, unit } from './helpers';

const W = 40;
const H = 12;
const TERMINAL: Pos = { x: 30, y: 6 };

/** A guarded terminal with full-cover blocks well outside the guard's leash (radius 2, so 4 tiles). */
function guardMap(guard: boolean): MapDef {
  const rows = Array.from({ length: H }, () => [...'.'.repeat(W)]);
  for (let y = 3; y <= 9; y++) (rows[y] as string[])[26] = 'F';
  return {
    id: 'test_guard_scamper',
    nameKey: 'map.m1_skirmish.name',
    width: W,
    height: H,
    rows: rows.map((r) => r.join('')),
    soldierSpawns: [{ x: 38, y: 6 }],
    pods: [
      {
        id: 'g',
        units: [{ defId: 'skitter', pos: { x: 31, y: 6 }, leader: true }],
        ...(guard ? { guard: { poiId: 'terminal1', radius: 2 } } : {}),
      },
    ],
    pois: [
      {
        id: 'terminal1',
        tag: 'terminal',
        pos: TERMINAL,
        area: [TERMINAL],
        labelKey: 'poi.terminal',
      },
    ],
    mission: {
      type: 'hack_relay',
      objectiveKey: 'mission.hack_relay.objective',
      objective: { kind: 'interact', poiId: 'terminal1', thenExtract: false },
    },
  };
}

function reveal(guard: boolean) {
  const s = createBattle({
    seed: 3,
    map: guardMap(guard),
    squad: [{ id: 's1', callsign: 'S1', classId: 'rifleman' }],
  });
  const r = act(s, { type: 'move', unitId: 's1', to: { x: 36, y: 6 } });
  return r;
}

describe('guard pod reveal scamper', () => {
  it('stays within radius + 2 of the guarded POI while the objective is unfinished', () => {
    const { state, events } = reveal(true);
    expect(eventsOfType(events, 'pod_activated')).toHaveLength(1);
    const u = unit(state, 'e1');
    expect(Math.hypot(u.pos.x - TERMINAL.x, u.pos.y - TERMINAL.y)).toBeLessThanOrEqual(4);
  });

  it('an unguarded pod is free to scamper to far cover (the leash is what holds the guard)', () => {
    const { state } = reveal(false);
    const u = unit(state, 'e1');
    expect(Math.hypot(u.pos.x - TERMINAL.x, u.pos.y - TERMINAL.y)).toBeGreaterThan(4);
  });
});
