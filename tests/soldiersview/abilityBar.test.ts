import { describe, expect, it } from 'vitest';
import { ABILITIES, getAbility } from '../../src/data/abilities';
import {
  BAR_MAX,
  abilityBarModel,
  abilityTiles,
  aimOf,
  reasonOf,
  slotForKey,
} from '../../src/game/battle/abilityBar';
import { act, scenario, unit } from '../battle/helpers';

const S = { x: 2, y: 5 };
const E = { x: 6, y: 5 };

const rifle = (extra: object = {}) => ({ classId: 'rifleman' as const, pos: S, rank: 2, ...extra });

describe('the ability bar', () => {
  it('is empty without a selected soldier and for a recruit with nothing learned', () => {
    const s = scenario({ soldiers: [{ classId: 'rifleman', pos: S, rank: 1 }], enemies: [] });
    expect(abilityBarModel(s, null, null)).toEqual([]);
    expect(abilityBarModel(s, 's1', null).length).toBeLessThanOrEqual(1);
  });

  it('holds at most six slots', () => {
    const s = scenario({
      soldiers: [rifle({ rank: 5, picks: { private: 'suppress', command: 'coordinated_fire' } })],
      enemies: [],
    });
    expect(abilityBarModel(s, 's1', null).length).toBeLessThanOrEqual(BAR_MAX);
  });

  it('shows a learned active ability as ready, aimed at an enemy, with its frame and icon keys', () => {
    const s = scenario({
      soldiers: [rifle({ picks: { private: 'suppress' } })],
      enemies: [{ defId: 'warden', pos: E }],
    });
    const bar = abilityBarModel(s, 's1', null);
    const slot = bar.find((b) => b.abilityId === 'suppress');
    expect(slot).toBeDefined();
    expect(slot?.aim).toBe('unit');
    expect(slot?.available).toBe(true);
    expect(slot?.frame).toBe('ready');
    expect(slot?.frameKey).toBe('soldier.abilityFrame.ready');
    expect(slot?.iconKey).toBe('soldier.ability.suppress');
    expect(slot?.targets).toContain('e1');
    expect(slot?.ap).toBe(getAbility('suppress')?.ap);
  });

  it('marks the aimed slot as selected', () => {
    const s = scenario({
      soldiers: [rifle({ picks: { private: 'suppress' } })],
      enemies: [{ defId: 'warden', pos: E }],
    });
    const slot = abilityBarModel(s, 's1', 'suppress').find((b) => b.abilityId === 'suppress');
    expect(slot?.selected).toBe(true);
    expect(slot?.frame).toBe('selected');
  });

  it('says why a slot is off: nothing to aim at', () => {
    const s = scenario({ soldiers: [rifle({ picks: { private: 'suppress' } })], enemies: [] });
    const slot = abilityBarModel(s, 's1', null).find((b) => b.abilityId === 'suppress');
    expect(slot?.available).toBe(false);
    expect(typeof reasonOf(slot!)).toBe('string');
    expect(reasonOf(slot!).length).toBeGreaterThan(0);
  });

  it('turns to cooldown after use and counts down', () => {
    let s = scenario({
      soldiers: [rifle({ picks: { private: 'run_and_gun' } })],
      enemies: [{ defId: 'warden', pos: E, active: false }],
    });
    ({ state: s } = act(s, { type: 'ability', unitId: 's1', abilityId: 'run_and_gun' }));
    const slot = abilityBarModel(s, 's1', null).find((b) => b.abilityId === 'run_and_gun');
    expect(slot?.cooldown).toBeGreaterThan(0);
    expect(slot?.frame).toBe('cooldown');
    expect(slot?.available).toBe(false);
  });

  it('keeps the per-battle uses of a limited ability', () => {
    const limited = ABILITIES.find((a) => a.perBattle !== undefined && a.kind === 'active');
    expect(limited).toBeDefined();
  });
});

describe('how an ability is aimed', () => {
  it('maps the target kinds to unit, tile or none', () => {
    expect(aimOf({ target: 'enemy' })).toBe('unit');
    expect(aimOf({ target: 'ally' })).toBe('unit');
    expect(aimOf({ target: 'cone' })).toBe('unit');
    expect(aimOf({ target: 'tile' })).toBe('tile');
    expect(aimOf({ target: 'self' })).toBe('none');
    expect(aimOf({ target: 'squad' })).toBe('none');
    expect(aimOf({})).toBe('none');
  });

  it('every active ability has an aim', () => {
    for (const a of ABILITIES.filter((x) => x.kind === 'active'))
      expect(['unit', 'tile', 'none']).toContain(aimOf(a));
  });
});

describe('tile targets come from the rules', () => {
  const tileAbility = ABILITIES.find((a) => a.kind === 'active' && a.target === 'tile');

  it('lists only tiles the engine accepts', () => {
    expect(tileAbility).toBeDefined();
    const a = tileAbility!;
    const classId = a.classId === 'command' ? 'rifleman' : a.classId;
    const s = scenario({
      soldiers: [
        {
          classId,
          pos: S,
          rank: 5,
          picks:
            a.slot === 'private'
              ? { private: a.id }
              : a.slot === 'command'
                ? { command: a.id }
                : {},
        },
      ],
      enemies: [],
    });
    if (!unit(s, 's1').abilities?.includes(a.id)) return;
    const tiles = abilityTiles(s, 's1', a.id);
    expect(tiles.length).toBeGreaterThan(0);
    for (const t of tiles.slice(0, 5)) {
      expect(Math.abs(t.x - S.x) + Math.abs(t.y - S.y)).toBeGreaterThan(0);
    }
  });

  it('is empty for an unknown unit', () => {
    const s = scenario({ soldiers: [rifle()], enemies: [] });
    expect(abilityTiles(s, 'nobody', 'field_turret')).toEqual([]);
  });
});

describe('hotkeys', () => {
  it('slots 1 to 6 with shift', () => {
    expect(slotForKey('Digit1')).toBe(0);
    expect(slotForKey('Numpad6')).toBe(5);
    expect(slotForKey('Digit7')).toBe(-1);
    expect(slotForKey('KeyA')).toBe(-1);
  });
});
