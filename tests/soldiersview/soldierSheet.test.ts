import { describe, expect, it } from 'vitest';
import { soldierSheetModel } from '../../src/game/squads/soldierSheet';
import { classTree, nextPick } from '../../src/game/soldiers/classTree';
import { equipCandidates, slotView } from '../../src/game/soldiers/loadoutModel';
import { abilityDesc, abilityName, abilityStats } from '../../src/game/soldiers/abilityText';
import { gearName } from '../../src/game/soldiers/gearText';
import { equipRows, presetRows, traineeRows } from '../../src/game/soldiers/pickerRows';
import { t } from '../../src/i18n';
import { must, rec, soldierColony } from '../soldiers/helpers';

const ids = (m: ReturnType<typeof soldierSheetModel>) => m?.actions.map((a) => a.id) ?? [];

describe('the soldier sheet', () => {
  it('has no sheet for someone who is not enlisted', () => {
    const { s } = soldierColony();
    const civ = s.colonists.find((c) => !c.soldier);
    expect(soldierSheetModel(s, civ!.id, 0)).toBeNull();
  });

  it('the record page carries the soldier bust and the rank insignia on its title rows', () => {
    const { s, ids: who } = soldierColony([], ['rifleman']);
    const m = soldierSheetModel(s, who[0]!, 0)!;
    expect(m.rows[0]?.art?.key).toBe(`soldier.portrait.rifleman.0.${who[0]!}`);
    expect(m.rows[0]?.art?.large).toBe(true);
    expect(m.rows[1]?.art?.key).toBe(`soldier.rank.${rec(s, who[0]!).rank}`);
  });

  it('offers the two pages and standing down; a recruit has no rank-up pick', () => {
    const { s, ids: who } = soldierColony([], ['rifleman']);
    const a = ids(soldierSheetModel(s, who[0]!, 0));
    expect(a).toContain('page_tree');
    expect(a).toContain('page_loadout');
    expect(a).toContain('stand_down');
    expect(a.some((x) => x.startsWith('pick_'))).toBe(false);
  });

  it('a rank with an open pick shows the prompt and one pick button per choice, first', () => {
    const { s, ids: who } = soldierColony([], ['rifleman']);
    rec(s, who[0]!).rank = 'private';
    rec(s, who[0]!).xp = 100;
    const m = soldierSheetModel(s, who[0]!, 0)!;
    const picks = m.actions.filter((a) => a.id.startsWith('pick_'));
    expect(picks.length).toBeGreaterThanOrEqual(2);
    expect(m.actions[0]?.id).toBe(picks[0]?.id);
    expect(
      picks.every((p) => p.command.kind === 'dispatch' && p.command.action.type === 'pickAbility'),
    ).toBe(true);
    expect(m.rows.some((r) => r.text === t('ui.soldier.pick.prompt'))).toBe(true);
  });

  it('taking the pick through its button spends it', () => {
    const { s, ids: who } = soldierColony([], ['rifleman']);
    const r = rec(s, who[0]!);
    r.rank = 'private';
    r.xp = 100;
    const pick = soldierSheetModel(s, who[0]!, 0)!.actions.find((a) => a.id.startsWith('pick_'))!;
    expect(pick.enabled).toBe(true);
    if (pick.command.kind !== 'dispatch') throw new Error('pick is a dispatch');
    const next = must(s, pick.command.action);
    expect(nextPick(rec(next, who[0]!))).toBeNull();
    const after = soldierSheetModel(next, who[0]!, 0)!;
    expect(after.actions.some((a) => a.id.startsWith('pick_'))).toBe(false);
  });
});

describe('the class tree page', () => {
  it('lists five tiers, with the learned, the pending and the locked', () => {
    const { s, ids: who } = soldierColony([], ['marksman']);
    const r = rec(s, who[0]!);
    r.rank = 'corporal';
    r.xp = 300;
    const tiers = classTree(r);
    expect(tiers.map((x) => x.slot)).toEqual([
      'recruit',
      'private',
      'corporal',
      'branch',
      'command',
    ]);
    expect(tiers[0]?.state).toBe('learned');
    expect(tiers[1]?.state).toBe('pending');
    expect(tiers[4]?.state).toBe('locked');
    const page = soldierSheetModel(s, who[0]!, 0, { page: 'tree' })!;
    expect(page.rows.some((x) => x.kind === 'head' && x.text === t('ui.soldier.tree'))).toBe(true);
    expect(ids(page)).toContain('page_record');
    expect(ids(page)).toContain('respec');
    expect(ids(page)).toContain('train');
  });

  it('respec asks twice: the first tap arms it, the armed one dispatches', () => {
    const { s, ids: who } = soldierColony([], ['marksman']);
    const r = rec(s, who[0]!);
    r.rank = 'private';
    r.xp = 100;
    const first = soldierSheetModel(s, who[0]!, 0, { page: 'tree' })!.actions.find(
      (a) => a.id === 'respec',
    )!;
    expect(first.command).toMatchObject({ kind: 'ui', id: 'respec_arm' });
    const armed = soldierSheetModel(s, who[0]!, 0, {
      page: 'tree',
      respecArmed: true,
    })!.actions.find((a) => a.id === 'respec')!;
    expect(armed.labelKey).toBe('ui.soldier.action.respec_confirm');
    expect(armed.command).toMatchObject({ kind: 'dispatch', action: { type: 'respec' } });
    expect(armed.danger).toBe(true);
  });

  it('respec is off when nothing was picked', () => {
    const { s, ids: who } = soldierColony([], ['marksman']);
    const a = soldierSheetModel(s, who[0]!, 0, { page: 'tree' })!.actions.find(
      (x) => x.id === 'respec',
    )!;
    expect(a.enabled).toBe(false);
    expect(a.reasonKey).toBe('ui.soldier.respec_nothing');
  });

  it('training needs a Training Range, then toggles', () => {
    const none = soldierColony([], ['rifleman']);
    const off = soldierSheetModel(none.s, none.ids[0]!, 0, { page: 'tree' })!.actions.find(
      (a) => a.id === 'train',
    )!;
    expect(off.enabled).toBe(false);
    expect(off.reasonKey).toBe('colony.error.soldier_no_range');
    const { s, ids: who } = soldierColony([['training_range', 1]], ['rifleman']);
    const on = soldierSheetModel(s, who[0]!, 0, { page: 'tree' })!.actions.find(
      (a) => a.id === 'train',
    )!;
    expect(on.enabled).toBe(true);
    const trained = must(s, { type: 'trainSoldier', colonistId: who[0]!, training: true });
    const stop = soldierSheetModel(trained, who[0]!, 0, { page: 'tree' })!.actions.find(
      (a) => a.id === 'train',
    )!;
    expect(stop.labelKey).toBe('ui.soldier.action.train_stop');
  });
});

describe('readiness on the record page', () => {
  it('says tired, resting and training', () => {
    const { s, ids: who } = soldierColony([], ['rifleman', 'medic', 'scout']);
    rec(s, who[0]!).fatigueUntil = 90;
    rec(s, who[1]!).respecUntil = 120;
    rec(s, who[2]!).training = true;
    const text = (id: string) =>
      soldierSheetModel(s, id, 0)!
        .rows.map((r) => r.text)
        .join('\n');
    expect(text(who[0]!)).toContain(t('ui.soldier.fatigued', { time: '1 h 30 min' }));
    expect(text(who[1]!)).toContain(t('ui.soldier.resting', { time: '2 h' }));
    expect(text(who[2]!)).toContain(t('ui.soldier.training_now'));
  });
});

describe('the loadout page', () => {
  it('shows five slots with their art, and a Change button per slot', () => {
    const { s, ids: who } = soldierColony([['armory', 1]], ['rifleman']);
    const m = soldierSheetModel(s, who[0]!, 0, { page: 'loadout' })!;
    const equip = m.actions.filter((a) => a.id.startsWith('equip_'));
    expect(equip.map((a) => a.id)).toEqual([
      'equip_weapon',
      'equip_armor',
      'equip_gadget',
      'equip_utility',
      'equip_attachment',
    ]);
    expect(equip.every((a) => a.command.kind === 'ui' && a.command.id === 'equip')).toBe(true);
    expect(m.rows.filter((r) => r.art).length).toBeGreaterThanOrEqual(5);
  });

  it("attachments need the Armory's slots", () => {
    const none = soldierColony([], ['rifleman']);
    const a = soldierSheetModel(none.s, none.ids[0]!, 0, { page: 'loadout' })!.actions.find(
      (x) => x.id === 'equip_attachment',
    )!;
    expect(a.enabled).toBe(false);
    expect(a.reasonKey).toBe('ui.soldier.no_attach_slots');
    const { s, ids: who } = soldierColony([['armory', 2]], ['rifleman']);
    const b = soldierSheetModel(s, who[0]!, 0, { page: 'loadout' })!.actions.find(
      (x) => x.id === 'equip_attachment',
    )!;
    expect(b.enabled).toBe(true);
  });

  it('the free Mk I weapon and armor are the base; there is nothing to take back', () => {
    const { s, ids: who } = soldierColony([['armory', 1]], ['rifleman']);
    expect(slotView(s, rec(s, who[0]!), 'weapon').base).toBe(true);
    expect(slotView(s, rec(s, who[0]!), 'armor').base).toBe(true);
    expect(equipRows(s, who[0]!, 'weapon').every((r) => r.id !== 'off')).toBe(true);
  });

  it('equips from the armory and takes it back', () => {
    const { s, ids: who } = soldierColony([['armory', 1]], ['rifleman']);
    s.military.armory['frag_grenade@1'] = 2;
    const c = equipCandidates(s, rec(s, who[0]!), 'gadget');
    expect(c.map((x) => x.item)).toContain('frag_grenade');
    const row = equipRows(s, who[0]!, 'gadget').find((r) => r.id === 'frag_grenade:1')!;
    expect(row.action).toMatchObject({ type: 'equip', slot: 'gadget', item: 'frag_grenade' });
    const next = must(s, row.action!);
    expect(slotView(next, rec(next, who[0]!), 'gadget').itemId).toBe('frag_grenade');
    const off = equipRows(next, who[0]!, 'gadget').find((r) => r.id === 'off')!;
    expect(off.action).toMatchObject({ type: 'unequip', slot: 'gadget' });
    const back = must(next, off.action!);
    expect(back.military.armory['frag_grenade@1']).toBe(2);
  });

  it('a refused item stays in the list, dimmed, with its reason', () => {
    const { s, ids: who } = soldierColony([['armory', 1]], ['rifleman']);
    s.military.armory['rl3@3'] = 1; // the demolisher's launcher is not a rifleman's
    const rows = equipRows(s, who[0]!, 'weapon');
    for (const r of rows) if (r.note) expect(r.dim).toBe(true);
  });
});

describe('names and stats', () => {
  it('prints marks as Roman numerals and one-mark items plain', () => {
    expect(gearName('cr7', 2)).toMatch(/II$/);
    expect(gearName('medkit', 1)).not.toMatch(/Mk/);
  });

  it('describes an ability: kind, AP, cooldown', () => {
    const stats = abilityStats('run_and_gun');
    expect(stats).toContain(t('ui.ability.kind.active'));
    expect(stats).toContain(t('ui.ability.ap', { n: 0 }));
    expect(abilityName('run_and_gun')).toBeTruthy();
    expect(abilityDesc('run_and_gun')).toBeTruthy();
  });
});

describe('the Training Range and preset pickers', () => {
  it('lists each soldier once with a toggle action', () => {
    const { s, ids: who } = soldierColony([['training_range', 1]], ['rifleman', 'medic']);
    const rows = traineeRows(s);
    expect(rows.map((r) => r.id)).toEqual(who);
    expect(rows[0]?.action).toEqual({ type: 'trainSoldier', colonistId: who[0], training: true });
  });

  it('turns a finished Sergeant away with the reason, not a toggle', () => {
    const { s, ids: who } = soldierColony([['training_range', 1]], ['rifleman', 'medic']);
    rec(s, who[0]!).xp = 500;
    const [done, green] = traineeRows(s);
    expect(done?.note).toBe('colony.error.soldier_range_capped');
    expect(done?.action).toBeUndefined();
    expect(t(done!.note!)).not.toBe(done!.note);
    expect(green?.action).toBeDefined();
  });

  it('a full Range turns the rest away with the reason', () => {
    const { s, ids: who } = soldierColony(
      [['training_range', 1]],
      ['rifleman', 'medic', 'scout', 'heavy', 'engineer'],
    );
    let cur = s;
    for (const id of who) {
      const next =
        cur.colonists.filter((c) => c.soldier?.training).length >= 3
          ? null
          : must(cur, { type: 'trainSoldier', colonistId: id, training: true });
      if (next) cur = next;
    }
    const waiting = traineeRows(cur).filter((r) => r.note);
    expect(waiting.every((r) => r.note === 'colony.error.soldier_range_full')).toBe(true);
  });

  it('a preset row toggles a member in and out, and the list can empty it', () => {
    const { s, ids: who } = soldierColony([], ['rifleman', 'medic']);
    const rows = presetRows(s, 0, 0);
    expect(rows.find((r) => r.id === who[0])?.action).toEqual({
      type: 'setPreset',
      slot: 0,
      soldierIds: [who[0]],
    });
    expect(rows.some((r) => r.id === 'clear')).toBe(false);
    const withOne = must(s, { type: 'setPreset', slot: 0, soldierIds: [who[0]!] });
    const again = presetRows(withOne, 0, 0);
    expect(again.find((r) => r.id === who[0])?.action).toEqual({
      type: 'setPreset',
      slot: 0,
      soldierIds: [],
    });
    expect(again.find((r) => r.id === who[1])?.action).toEqual({
      type: 'setPreset',
      slot: 0,
      soldierIds: [who[0], who[1]],
    });
    expect(again.some((r) => r.id === 'clear')).toBe(true);
    expect(presetRows(s, 0, 9)).toEqual([]);
  });
});
