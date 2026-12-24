import { describe, expect, it } from 'vitest';
import { MODIFIERS, MODIFIERS_FOR, getModifier } from '../../src/data/missions/modifiers';
import { applyAction } from '../../src/shared/colony/actions';
import { factorsOf, groundWarOn, rollModifiers } from '../../src/shared/ground/effects';
import { garrisonValue } from '../../src/data/missions/garrison';
import { garrisonOf, oddsFor } from '../../src/shared/missions/plan';
import { lootFor, autoXp } from '../../src/shared/missions/resolve';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { missionColony } from '../kindlings/helpers';
import { launch, mission, stepTo, target } from '../missions/helpers';
import { nextRolls } from './forcing';
import { warColony } from './helpers';

describe('mission modifiers: the roll', () => {
  it('every mission rolls one, and one in three a second, never the same twice', () => {
    let two = 0;
    const N = 900;
    for (let i = 1; i <= N; i++) {
      const mods = rollModifiers(7, `m${i}`, 'assault');
      expect(mods.length).toBeGreaterThanOrEqual(1);
      expect(mods.length).toBeLessThanOrEqual(2);
      expect(new Set(mods).size).toBe(mods.length);
      for (const m of mods) expect(MODIFIERS_FOR.assault).toContain(m);
      if (mods.length === 2) two++;
    }
    expect(two / N).toBeGreaterThan(0.27);
    expect(two / N).toBeLessThan(0.4);
  });

  it('is seeded by the colony and the mission alone, so waiting does not reroll it', () => {
    expect(rollModifiers(3, 'm9', 'gather')).toEqual(rollModifiers(3, 'm9', 'gather'));
    const seen = new Set<string>();
    for (let i = 1; i < 200; i++) rollModifiers(3, `m${i}`, 'gather').forEach((m) => seen.add(m));
    // the whole catalogue turns up
    for (const m of ['night', 'storm', 'elite', 'timed', 'contested', 'ambush_site', 'relic']) {
      expect(seen.has(m)).toBe(true);
    }
    expect(MODIFIERS.map((m) => m.id)).toHaveLength(8);
  });

  it('a mission launched in Act II carries them; in Act I (and on a story mission) it carries none', () => {
    const war = warColony();
    expect(groundWarOn(war.s)).toBe(true);
    const hex = target(war.s, 2, 0, 'flats');
    const a = applyAction(war.s, launch('gather', hex, war.ids), war.s.minute);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(mission(a.state).modifiers?.length).toBeGreaterThanOrEqual(1);
    // the same mission launched a day later (same id) has the same
    const later = structuredClone(war.s);
    later.minute += 600;
    const b = applyAction(later, launch('gather', hex, war.ids), later.minute);
    expect(b.ok && mission(b.state).modifiers).toEqual(mission(a.state).modifiers);

    const one = missionColony();
    expect(groundWarOn(one.s)).toBe(false);
    const c = applyAction(one.s, launch('gather', target(one.s, 2, 0, 'flats'), one.ids), 0);
    expect(c.ok && mission(c.state).modifiers).toBeUndefined();
  });
});

describe('mission modifiers: what they do', () => {
  it('Night and Storm add 10%, Elite 25%, Hostages 15% to the garrison (they add up)', () => {
    expect(factorsOf({ modifiers: ['night'] }).garrison).toBeCloseTo(0.1);
    expect(factorsOf({ modifiers: ['storm'] }).garrison).toBeCloseTo(0.1);
    expect(factorsOf({ modifiers: ['elite'] }).garrison).toBeCloseTo(0.25);
    expect(factorsOf({ modifiers: ['hostages'] }).garrison).toBeCloseTo(0.15);
    expect(factorsOf({ modifiers: ['elite', 'night'] }).garrison).toBeCloseTo(0.35);
    const { s, ids } = warColony();
    const hex = target(s, 2, 0, 'flats', 'ruin');
    const base = garrisonValue(garrisonOf(s, 'assault', hex));
    const m = {
      kind: 'assault',
      hex,
      soldierIds: ids.slice(0, 3),
      supportId: null,
      doctrine: 'standard',
    } as const;
    const plain = oddsFor(s, { ...m }, 'none', s.minute);
    const elite = oddsFor(s, { ...m, modifiers: ['elite'] }, 'none', s.minute);
    expect(plain.garrison).toBe(base);
    expect(elite.garrison).toBeCloseTo(base * 1.25);
    expect(elite.chance).toBeLessThan(plain.chance);
  });

  it('Timed and Relic cost 5 points; Timed pays a quarter more, Contested a quarter less and more XP', () => {
    const { s, ids } = warColony();
    const hex = target(s, 2, 0, 'flats', 'ruin');
    const m = {
      kind: 'assault',
      hex,
      soldierIds: ids.slice(0, 3),
      supportId: null,
      doctrine: 'standard',
    } as const;
    const plain = oddsFor(s, { ...m }, 'none', s.minute).chance;
    expect(oddsFor(s, { ...m, modifiers: ['timed'] }, 'none', s.minute).chance).toBe(plain - 5);
    expect(oddsFor(s, { ...m, modifiers: ['relic'] }, 'none', s.minute).chance).toBe(plain - 5);
    const base = lootFor('gather', 'success', false, 'standard');
    const f = (id: 'timed' | 'contested') => factorsOf({ modifiers: [id] });
    const timed = lootFor('gather', 'success', false, 'standard', undefined, false, f('timed'));
    const contested = lootFor(
      'gather',
      'success',
      false,
      'standard',
      undefined,
      false,
      f('contested'),
    );
    expect(timed.alloys).toBe(Math.floor((base.alloys ?? 0) * 1.25));
    expect(contested.alloys).toBe(Math.floor((base.alloys ?? 0) * 0.75));
    expect(f('contested').xp).toBe(1.25);
    expect(autoXp('gather', 'success')).toBeGreaterThan(0);
  });

  it('Relic adds 10 salvage and Hostages 10 Cryo-stock to a success, and nothing to a failure', () => {
    const relic = factorsOf({ modifiers: ['relic'] });
    const host = factorsOf({ modifiers: ['hostages'] });
    const win = lootFor('gather', 'success', false, 'standard', undefined, false, relic);
    expect(win.salvage).toBe((lootFor('gather', 'success', false, 'standard').salvage ?? 0) + 10);
    expect(lootFor('gather', 'failure', false, 'standard', undefined, false, relic)).toEqual({});
    expect(lootFor('assault', 'success', false, 'standard', undefined, false, host).cryo).toBe(10);
  });

  it('Storm slows the walk by a quarter and grounds the Ember (no orbital strike)', () => {
    expect(getModifier('storm')?.noOrbital).toBe(true);
    expect(factorsOf({ modifiers: ['storm'] }).travel).toBe(1.25);
    const a = warColony();
    const hex = target(a.s, 0, 3, 'flats');
    nextRolls(a.s, 'gather', hex, { only: ['storm'] });
    const storm = applyAction(a.s, launch('gather', hex, a.ids), a.s.minute);
    const b = warColony();
    target(b.s, 0, 3, 'flats');
    nextRolls(b.s, 'gather', hex, { only: ['night'] });
    const calm = applyAction(b.s, launch('gather', hex, b.ids), b.s.minute);
    expect(storm.ok && calm.ok).toBe(true);
    if (!storm.ok || !calm.ok) return;
    const walk = (st: typeof storm.state) => mission(st).arriveAt - mission(st).departAt;
    expect(walk(storm.state)).toBeGreaterThan(walk(calm.state));
  });

  it('Night makes the hand-played map a night map; the spec carries the modifiers', () => {
    const { s, ids } = warColony();
    const hex = target(s, 2, 0, 'flats', 'stronghold');
    nextRolls(s, 'assault', hex, { has: 'night' });
    const sent = applyAction(s, launch('assault', hex, ids, 'manual'), s.minute);
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    const m = mission(sent.state);
    const at = stepTo(sent.state, m.arriveAt).state;
    const spec = missionBattleSpec(at, m.id)!;
    expect(spec.modifiers).toContain('night');
  });

  it('every modifier has its text', () => {
    for (const m of MODIFIERS) {
      expect(m.nameKey).toBe(`modifier.${m.id}.name`);
      expect(m.descKey).toBe(`modifier.${m.id}.desc`);
    }
  });
});
