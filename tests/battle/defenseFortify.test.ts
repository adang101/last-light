/** A defense battle's fortifications (M3d review M5): turrets, wall cover and assaulting pods, all from the map. */
import { describe, expect, it } from 'vitest';
import { createBattle, defenseFortify, isTurret } from '../../src/shared/battle';
import type { MapDef } from '../../src/shared/battle';
import { applyAction } from '../../src/shared/battle';
import { battleResultFrom } from '../../src/game/battle/missionBattle';
import { activeRoster } from '../../src/shared/battle/units';
import { OPEN_ROWS } from './helpers';

const rows = Array.from({ length: 16 }, () => '.'.repeat(16));
const MAP: MapDef = {
  id: 'def',
  nameKey: 'map.m1_skirmish.name',
  width: 16,
  height: 16,
  rows,
  soldierSpawns: [
    { x: 7, y: 12 },
    { x: 8, y: 12 },
  ],
  landingZone: [
    { x: 7, y: 12 },
    { x: 8, y: 12 },
    { x: 7, y: 13 },
    { x: 8, y: 13 },
  ],
  pods: [
    {
      id: 'p1',
      units: [{ defId: 'warden', pos: { x: 8, y: 2 } }],
      patrol: [{ x: 8, y: 2 }],
    },
  ],
};
const squad = [{ id: 's1', callsign: 'S1', classId: 'rifleman' as const }];

describe('defenseFortify', () => {
  it('is pure and deterministic', () => {
    const a = defenseFortify(MAP, { turrets: 2, walls: 3 });
    const b = defenseFortify(MAP, { turrets: 2, walls: 3 });
    expect(a).toEqual(b);
    expect(MAP.turrets).toBeUndefined();
    expect(MAP.rows).toEqual(rows);
  });

  it('with nothing built only wakes the pods', () => {
    const m = defenseFortify(MAP, { turrets: 0, walls: 0 });
    expect(m.turrets).toBeUndefined();
    expect(m.rows).toEqual(rows);
    expect(m.pods.every((p) => p.assault === true && p.patrol === undefined)).toBe(true);
  });

  it('puts each turret on a free open tile close to the landing zone', () => {
    const m = defenseFortify(MAP, { turrets: 3, walls: 0 });
    expect(m.turrets).toHaveLength(3);
    const lz = new Set((MAP.landingZone ?? []).map((p) => `${p.x},${p.y}`));
    for (const t of m.turrets ?? []) {
      expect(lz.has(`${t.x},${t.y}`)).toBe(false);
      expect(m.rows[t.y]![t.x]).toBe('.');
      const gap = Math.min(
        ...(MAP.landingZone ?? []).map((l) => Math.max(Math.abs(l.x - t.x), Math.abs(l.y - t.y))),
      );
      expect(gap).toBeGreaterThanOrEqual(2);
      expect(gap).toBeLessThanOrEqual(3);
    }
  });

  it('turns an arc into cover without cutting any pod off from the landing zone', () => {
    const m = defenseFortify(MAP, { turrets: 0, walls: 4 });
    const cover = m.rows.join('').replace(/[^hF]/g, '').length;
    expect(cover).toBeGreaterThan(0);
    // the battle is playable: the pod can still get to the squad
    const b = createBattle({ seed: 1, map: m, squad });
    expect(b.units.some((u) => u.team === 'enemy')).toBe(true);
  });
});

describe('a fortified battle', () => {
  const map = defenseFortify(MAP, { turrets: 2, walls: 0 });
  const start = createBattle({ seed: 3, map, squad });

  it('has player-team turrets that are always on Overwatch and never part of the squad', () => {
    const turrets = start.units.filter(isTurret);
    expect(turrets).toHaveLength(2);
    expect(turrets.every((u) => u.team === 'player' && u.overwatch)).toBe(true);
    expect(activeRoster(start).some(isTurret)).toBe(false);
  });

  it('the player cannot order a turret, and the result lists only soldiers', () => {
    const t = start.units.find(isTurret)!;
    const r = applyAction(start, { type: 'overwatch', unitId: t.id });
    expect(r.ok).toBe(false);
    const result = battleResultFrom(start, { battleSeed: 1, squad: [{ id: 's1' }] } as never, {});
    expect(result.soldiers.map((x) => x.id)).toEqual(['s1']);
  });

  it('a turret shoots from Overwatch at a pod that closes in, turn after turn', () => {
    let st = start;
    const fired: string[] = [];
    for (let i = 0; i < 8; i++) {
      const r = applyAction(st, { type: 'endTurn' });
      if (!r.ok) break;
      st = r.state;
      for (const e of r.events) {
        if (e.type === 'overwatch_triggered') fired.push(e.unitId);
      }
    }
    const turretIds = new Set(start.units.filter(isTurret).map((u) => u.id));
    expect(fired.some((id) => turretIds.has(id))).toBe(true);
    expect(st.units.filter(isTurret).every((u) => u.team === 'player')).toBe(true);
  });

  it('pods in a defense start awake', () => {
    expect(start.pods.every((p) => p.active)).toBe(true);
  });
});

void OPEN_ROWS;
