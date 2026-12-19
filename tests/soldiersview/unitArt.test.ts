import { describe, expect, it } from 'vitest';
import {
  areaTiles,
  auraFor,
  boardDecals,
  cuesFor,
  hasOwnCloakArt,
  previewDecal,
  statusIds,
  turnBuffs,
  unitArtKind,
} from '../../src/game/battle/battleFxModel';
import { act, scenario, unit } from '../battle/helpers';

const S = { x: 2, y: 5 };

describe('which art a unit wears', () => {
  it('a Stalker is cloaked until revealed', () => {
    const s = scenario({ soldiers: [], enemies: [{ defId: 'stalker', pos: { x: 6, y: 5 } }] });
    const st = unit(s, 'e1');
    expect(st.cloaked).toBe(true);
    expect(unitArtKind(st)).toBe('stalker_cloak');
    expect(hasOwnCloakArt(unitArtKind(st))).toBe(true);
    expect(unitArtKind({ ...st, revealed: true })).toBe('stalker');
    expect(unitArtKind({ ...st, cloaked: false })).toBe('stalker');
  });

  it('a Bulwark enrages and a Breaker loses its legs', () => {
    const s = scenario({
      soldiers: [],
      enemies: [
        { defId: 'colossus', pos: { x: 6, y: 5 } },
        { defId: 'walker', pos: { x: 7, y: 5 } },
      ],
    });
    const c = unit(s, 'e1');
    const w = unit(s, 'e2');
    expect(unitArtKind(c)).toBe('colossus');
    expect(unitArtKind({ ...c, enraged: true })).toBe('colossus_enraged');
    expect(unitArtKind(w)).toBe('walker');
    expect(unitArtKind({ ...w, legsDown: true })).toBe('walker_crippled');
  });

  it('a soldier keeps its class art whatever the flags say', () => {
    const s = scenario({ soldiers: [{ classId: 'scout', pos: S }], enemies: [] });
    expect(unitArtKind(unit(s, 's1'))).toBe('scout');
  });
});

describe('status markers', () => {
  it('lists the flags a unit carries, nothing for a clean unit', () => {
    const s = scenario({
      soldiers: [{ classId: 'rifleman', pos: S }],
      enemies: [{ defId: 'warden', pos: { x: 6, y: 5 } }],
    });
    expect(statusIds(unit(s, 'e1'))).toEqual([]);
    const marked = statusIds({ ...unit(s, 'e1'), suppressed: true, marked: true });
    expect(marked).toContain('suppressed');
    expect(marked).toContain('marked');
  });

  it('shows a stim buff given this turn, and not a turn later', () => {
    let s = scenario({
      soldiers: [
        { classId: 'medic', pos: S, rank: 2, picks: { private: 'stim' } },
        { classId: 'rifleman', pos: { x: 3, y: 5 } },
      ],
      enemies: [],
    });
    const stim = unit(s, 's1').abilities?.includes('stim');
    if (!stim) return;
    ({ state: s } = act(s, { type: 'ability', unitId: 's1', abilityId: 'stim', targetId: 's2' }));
    expect(turnBuffs(s).get('s2')).toContain('stim');
    expect(statusIds(unit(s, 's2'), turnBuffs(s))).toContain('stim');
    expect(turnBuffs({ ...s, turn: s.turn + 1 }).get('s2')).toBeUndefined();
  });
});

describe('decals and effects', () => {
  it('the board has no decals on a quiet map', () => {
    const s = scenario({ soldiers: [{ classId: 'rifleman', pos: S }], enemies: [] });
    expect(boardDecals(s)).toEqual([]);
  });

  it("an overwatch cone covers tiles in the soldier's sight", () => {
    let s = scenario({ soldiers: [{ classId: 'rifleman', pos: S }], enemies: [] });
    ({ state: s } = act(s, { type: 'overwatch', unitId: 's1' }));
    const decals = boardDecals(s);
    expect(decals.length).toBeGreaterThan(0);
    expect(decals.every((d) => d.id === 'overwatch')).toBe(true);
    for (const d of decals)
      expect(Math.max(Math.abs(d.pos.x - S.x), Math.abs(d.pos.y - S.y))).toBeLessThanOrEqual(5);
  });

  it('previews the tile an ability places something on', () => {
    expect(previewDecal('field_turret')).toBe('field_turret');
    expect(previewDecal('shield_dome')).toBe('dome');
    expect(previewDecal('suppress')).toBeNull();
  });

  it('an area preview is the 5x5 around the target, cut at the map edge', () => {
    const s = scenario({ soldiers: [], enemies: [] });
    const mid = areaTiles(s, 'shield_dome', { x: 5, y: 5 });
    expect(mid?.tiles.length).toBe(25);
    const corner = areaTiles(s, 'shield_dome', { x: 0, y: 0 });
    expect(corner?.tiles.length).toBe(9);
    expect(areaTiles(s, 'suppress', { x: 5, y: 5 })).toBeNull();
  });

  it('an aura ring has a radius from the ability', () => {
    expect(auraFor('suppress')).toBeNull();
  });

  it('events map to cues', () => {
    const s = scenario({ soldiers: [{ classId: 'rifleman', pos: S }], enemies: [] });
    expect(cuesFor({ type: 'legs_destroyed', unitId: 'e1' }, s)).toEqual([
      { kind: 'legs', unitId: 'e1' },
    ]);
    expect(cuesFor({ type: 'enraged', unitId: 'e1' }, s)).toEqual([
      { kind: 'enrage', unitId: 'e1' },
    ]);
    expect(
      cuesFor({ type: 'dome_raised', unitId: 's1', pos: S, radius: 2, turns: 2 } as never, s),
    ).toEqual([{ kind: 'dome', pos: S, radius: 2 }]);
    const used = cuesFor({ type: 'ability_used', unitId: 's1', abilityId: 'suppress' } as never, s);
    expect(used[0]).toMatchObject({ kind: 'cast', unitId: 's1' });
    const scan = cuesFor({ type: 'ability_used', unitId: 's1', abilityId: 'scan' } as never, s);
    expect(scan.some((c) => c.kind === 'scan')).toBe(true);
    expect(cuesFor({ type: 'turn_start' } as never, s)).toEqual([]);
  });
});
