import { describe, expect, it } from 'vitest';
import { strikeLines } from '../../src/game/aegis/strikeText';
import { placeLabel } from '../../src/game/squads/squadText';
import { t } from '../../src/i18n';
import { defenseOdds } from '../../src/shared/aegis';
import { garrisoned, must, strike } from './helpers';

const MS = 60_000;

describe('the strike banner', () => {
  it('says where the strike lands and when, with the odds and the garrison against the force', () => {
    const { s, hex } = garrisoned();
    const a = strike(s, hex, { landAt: s.minute + 23 });
    const [line] = strikeLines(s, s.minute * MS);
    expect(line!.attackId).toBe(a.id);
    expect(line!.text).toContain(placeLabel(s, hex));
    expect(line!.text).toContain('23 min');
    const odds = defenseOdds(s, a)!;
    expect(line!.detail).toContain(`${odds.chance}%`);
    expect(line!.detail).toContain(String(odds.force));
    expect(line!.actions.map((x) => x.id)).toEqual(['defend', 'auto', 'leave']);
  });

  it('counts down on the server clock only', () => {
    const { s, hex } = garrisoned();
    strike(s, hex, { landAt: s.minute + 120 });
    const at = (ms: number) => strikeLines(s, ms)[0]!.text;
    expect(at(s.minute * MS)).toContain('2 h');
    expect(at((s.minute + 100) * MS)).toContain('20 min');
  });

  it('refuses Defend, with the rules reason, until soldiers are stationed', () => {
    const { s, ids, base, hex } = garrisoned();
    strike(s, hex);
    const bare = strikeLines(s, 0)[0]!.actions.find((x) => x.id === 'defend')!;
    expect(bare.enabled).toBe(false);
    expect(bare.reasonKey).toBe('colony.error.aegis_no_garrison');
    expect(t(bare.reasonKey!)).not.toBe(bare.reasonKey);
    const posted = must(s, { type: 'station', settlementId: base, soldierIds: [ids[0]!] });
    const ready = strikeLines(posted, 0)[0]!.actions.find((x) => x.id === 'defend')!;
    expect(ready.enabled).toBe(true);
  });

  it('shows Defending once chosen, and a landed force waits for the fight', () => {
    const { s, hex } = garrisoned();
    const a = strike(s, hex, { choice: 'defend' });
    const warn = strikeLines(s, 0)[0]!;
    expect(warn.detail).toContain(t('ui.strike.defending'));
    expect(warn.actions[0]!.labelKey).toBe('ui.strike.action.defending');
    a.status = 'awaiting_battle';
    a.contactAt = s.minute;
    const landed = strikeLines(s, s.minute * MS)[0]!;
    expect(landed.actions.map((x) => x.id)).toEqual(['fight', 'show']);
    expect(landed.tap).toBe('fight');
    a.status = 'in_battle';
    a.openedAt = s.minute;
    const open = strikeLines(s, s.minute * MS)[0]!;
    expect(open.actions[0]!.labelKey).toBe('ui.strike.action.continue');
  });

  it('dims Fight while a finished battle waits to be filed', () => {
    const { s, hex } = garrisoned();
    strike(s, hex, { status: 'awaiting_battle', contactAt: s.minute });
    const line = strikeLines(s, s.minute * MS, true)[0]!;
    expect(line.actions[0]!.enabled).toBe(false);
    expect(line.actions[0]!.reasonKey).toBe('ui.squads.reason.result_pending');
    expect(line.tap).toBeNull();
  });

  it('gives no line for a strike that waits for the player, and stacks the soonest first', () => {
    const { s, hex } = garrisoned();
    strike(s, hex, { status: 'waiting', hex: null });
    expect(strikeLines(s, 0)).toEqual([]);
    const late = strike(s, hex, { landAt: s.minute + 90 });
    const soon = strike(s, hex, { landAt: s.minute + 10 });
    expect(strikeLines(s, 0).map((l) => l.attackId)).toEqual([soon.id, late.id]);
  });
});
