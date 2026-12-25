/** The M4e code review's findings on the screens' models: who a draft takes, and what the briefing's numbers say. */
import { describe, expect, it } from 'vitest';
import {
  briefingModel,
  defaultDraft,
  dropDraft,
  dropGate,
  hexLaunchGate,
  launchAction,
} from '../../src/game/squads/briefingModel';
import { lootText, spanText } from '../../src/game/squads/squadText';
import { supportChoices } from '../../src/game/ground/groundModel';
import { eventCardRows } from '../../src/game/ground/groundModel';
import { t } from '../../src/i18n';
import { START_REGION } from '../../src/data/eden/regions';
import { applyAction } from '../../src/shared/colony/actions';
import { eventShowAt } from '../../src/shared/ground/midMission';
import { dropReturnAt } from '../../src/shared/missions/travel';
import { autoXp, lootFor } from '../../src/shared/missions/resolve';
import { nextEvent, nextRolls } from '../ground/forcing';
import { crew, makeCinders, put, stepOnline, warColony } from '../ground/helpers';
import { launch, mission, soldier, target } from '../missions/helpers';

/** A war colony whose strongest five could go, with one more soldier so four can always be found. */
function drafted() {
  const w = warColony();
  put(w.s, 'drop_bay', 1);
  return { ...w, hex: target(w.s, 2, 0, 'flats') };
}

describe('drafts take only those who can go', () => {
  it('leaves out a trainee and a tired Cinder, so Send and Drop stay open for the rest', () => {
    const { s, ids, hex } = drafted();
    soldier(s, ids[0]!).cinderUntil = s.minute + 60;
    const d = defaultDraft(s, 'gather', s.minute);
    expect(d.soldierIds).not.toContain(ids[0]);
    expect(hexLaunchGate(s, 'gather', hex, s.minute)).toEqual({ enabled: true });
    expect(applyAction(s, launchAction('gather', hex, d), s.minute).ok).toBe(true);

    delete soldier(s, ids[0]!).cinderUntil;
    makeCinders(s, ids);
    soldier(s, ids[0]!).fatigueUntil = s.minute + 60;
    expect(dropDraft(s, s.minute).soldierIds).not.toContain(ids[0]);
    expect(dropGate(s, 'gather', hex, s.minute)).toEqual({ enabled: true });
  });

  it('says why when too few are ready', () => {
    const { s, ids, hex } = drafted();
    for (const id of ids.slice(0, 2)) soldier(s, id).fatigueUntil = s.minute + 60;
    expect(hexLaunchGate(s, 'gather', hex, s.minute)).toEqual({
      enabled: false,
      reasonKey: 'colony.error.soldier_fatigued',
    });
  });
});

describe("the briefing's numbers", () => {
  const value = (rows: { text: string; value?: string }[], text: string) =>
    rows.find((r) => r.text === text)?.value;

  it("a drop's way back is the walk and the next shuttle", () => {
    const { s, ids, hex } = drafted();
    makeCinders(s, ids);
    const d = dropDraft(s, s.minute);
    const b = briefingModel(s, 'gather', hex, d, s.minute)!;
    const done = s.minute + b.outMinutes + b.workMinutes!;
    expect(b.backMinutes).toBe(dropReturnAt(s, hex, done) - done);
    expect(value(b.sheet.rows, t('ui.squads.brief.back'))).toBe(spanText(b.backMinutes));
  });

  it('loot and XP include the modifiers', () => {
    const { s, hex } = drafted();
    nextRolls(s, 'gather', hex, { only: ['contested'] });
    const d = defaultDraft(s, 'gather', s.minute);
    const rows = briefingModel(s, 'gather', hex, d, s.minute)!.sheet.rows;
    const loot = lootFor('gather', 'success', true, 'standard', undefined, false, {
      loot: 0.75,
      salvage: 0,
      cryo: 0,
    });
    expect(value(rows, t('ui.squads.brief.loot'))).toBe(lootText(loot));
    expect(value(rows, t('ui.squads.brief.xp'))).toBe(
      String(Math.floor(autoXp('gather', 'success') * 1.25)),
    );
  });

  it('the odds rows, officers and all, add up to the total', () => {
    const { s, ids } = drafted();
    const hex = target(s, 2, 0, 'canyon', 'stronghold');
    for (const id of ids) Object.assign(soldier(s, id), { rank: 'corporal', weaponMark: 2 });
    crew(s, put(s, 'weapons_deck', 1));
    s.ground.charge = 2;
    nextRolls(s, 'assault', hex, { only: ['relic'] });
    s.intel[hex] = s.minute; // full intel: the squad's part is shown as a number
    s.campaign.trust.okafor = 90;
    const d = { ...defaultDraft(s, 'assault', s.minute), orbital: true };
    const b = briefingModel(s, 'assault', hex, d, s.minute)!;
    const rows = b.sheet.rows;
    const from = rows.findIndex((r) => r.text === t('ui.squads.brief.chance'));
    const to = rows.findIndex((r, i) => i > from && r.kind === 'head');
    const points = rows
      .slice(from + 1, to)
      .filter((r) => r.kind === 'kv')
      .reduce((n, r) => n + Number(r.value!.replace('%', '')), 0);
    expect(value(rows, t('ui.squads.brief.part_support'))).toBe('+10%');
    expect(value(rows, t('ui.squads.brief.part_mods'))).toBe('-5%');
    expect(b.odds!.chance).toBeLessThan(95);
    expect(b.odds!.chance).toBeGreaterThan(5);
    expect(50 + points).toBe(b.odds!.chance);
  });

  it('a strike is refused under a Vigil on the briefing too', () => {
    const { s, ids, hex } = drafted();
    crew(s, put(s, 'weapons_deck', 1));
    s.ground.charge = 2;
    s.vault.vigils.push({ id: 'vg', region: START_REGION, active: true, nextPass: 9e9 } as never);
    const c = supportChoices(s, { orbital: true, soldierIds: ids }, hex, [], s.minute);
    expect(c.orbital).toEqual({ on: false, reasonKey: 'colony.error.support_vigil' });
  });

  it('the event card says what Take Command does with the support called', () => {
    const { s, ids, hex } = drafted();
    crew(s, put(s, 'weapons_deck', 1));
    s.ground.charge = 2;
    nextEvent(s, 'gather', hex, true);
    const r = applyAction(s, launch('gather', hex, ids, 'auto'), s.minute);
    if (!r.ok) throw new Error(r.error);
    const open = stepOnline(r.state, eventShowAt(r.state, mission(r.state))).state;
    const m = mission(open);
    const card = (support: typeof m.support) =>
      eventCardRows(open, { ...m, ...(support ? { support } : {}) }, open.minute * 60_000).map(
        (row) => row.text,
      );
    expect(card(undefined)).not.toContain(t('ui.ground.event.command_strike'));
    const both = card({ orbital: true, reinforce: ['a', 'b'] });
    expect(both).toContain(t('ui.ground.event.command_strike'));
    expect(both).toContain(t('ui.ground.event.command_cinders', { count: 2 }));
  });
});
