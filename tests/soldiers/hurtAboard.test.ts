/** A soldier hurt as a colonist (`injuredUntil`) is a wounded soldier everywhere one is offered. */
import { describe, expect, it } from 'vitest';
import { defaultDraft, squadCandidates } from '../../src/game/squads/briefingModel';
import { rosterModel } from '../../src/game/squads/rosterModel';
import { createColony } from '../../src/shared/colony/state';
import { fighting, isWounded, soldierStrength } from '../../src/shared/missions/squad';
import { playPrologue } from '../campaign/prologuePlayer';

const landed = () => {
  const s = playPrologue(createColony(7, 0), 0).state;
  for (const c of s.colonists) delete c.injuredUntil;
  return s;
};

describe('a soldier hurt aboard', () => {
  it('is listed as wounded at half health, and is not counted ready', () => {
    const s = landed();
    const [first, second] = s.colonists.filter((c) => c.soldier?.active);
    const before = rosterModel(s, s.minute).ready;
    for (const c of [first!, second!]) c.injuredUntil = s.minute + 90;
    const model = rosterModel(s, s.minute);
    expect(model.ready).toBe(before - 2);
    const row = model.entries.find((e) => e.kind === 'soldier' && e.id === first!.id);
    expect(row).toMatchObject({ status: 'wounded', woundMinutes: 90 });
    expect(row?.kind === 'soldier' && row.hp < row.maxHp).toBe(true);
    // the record itself is not written to
    expect(first!.soldier!.woundedUntil).toBeLessThanOrEqual(s.minute);
  });

  it('counts as wounded in a squad: half strength, offered last', () => {
    const s = landed();
    const c = s.colonists.find((x) => x.soldier?.active)!;
    const whole = soldierStrength(fighting(c), s.minute);
    c.injuredUntil = s.minute + 90;
    expect(isWounded(fighting(c), s.minute)).toBe(true);
    expect(soldierStrength(fighting(c), s.minute)).toBeLessThan(whole);
    const list = squadCandidates(s, s.minute);
    expect(list.at(-1)).toMatchObject({ id: c.id, wounded: true });
    if (list.filter((x) => !x.wounded).length >= 4)
      expect(defaultDraft(s, 'scout', s.minute).soldierIds).not.toContain(c.id);
    // healed, they are whole again
    expect(isWounded(fighting(c), s.minute + 90)).toBe(false);
  });
});
