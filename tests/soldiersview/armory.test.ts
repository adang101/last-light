import { describe, expect, it } from 'vitest';
import {
  CRAFT_KINDS,
  bridgeUpgrade,
  cancelActions,
  craftCatalog,
  hullAction,
  hullRows,
  jobsOf,
  queueRows,
  soldierRoomSheet,
  stockLines,
  stockRows,
} from '../../src/game/soldiers/armoryModel';
import { armoryRows, craftRows, craftTabs } from '../../src/game/soldiers/pickerRows';
import { soldierNews, preferSoldier } from '../../src/game/soldiers/soldierNews';
import { squadsHeader, slotsLine, presetLabel } from '../../src/game/soldiers/squadsModel';
import { rosterModel } from '../../src/game/squads/rosterModel';
import { rowText } from '../../src/game/squads/rosterText';
import type { SoldierRow } from '../../src/game/squads/rosterModel';
import { eventText } from '../../src/game/colony/colonyText';
import { t } from '../../src/i18n';
import type { SheetCommand } from '../../src/game/eden/sheetModel';
import type { ColonyAction, ColonyEvent } from '../../src/shared/colony';
import { must, rec, soldierColony } from '../soldiers/helpers';

const dispatchOf = (a: { command: SheetCommand }): ColonyAction => {
  if (a.command.kind !== 'dispatch') throw new Error('not a dispatch');
  return a.command.action;
};

const room = (s: ReturnType<typeof soldierColony>['s'], type: string) =>
  s.rooms.find((r) => r.type === type)!;

describe('the crafting catalog', () => {
  it('the Fabricator lists six kinds and the Foundry armor', () => {
    expect(CRAFT_KINDS.fabricator).toEqual([
      'weapon',
      'gadget',
      'utility',
      'attachment',
      'support',
      'craft', // K8: Flints and Lanterns
    ]);
    expect(CRAFT_KINDS.foundry).toEqual(['armor']);
    expect(craftTabs('foundry')).toEqual(['armor']);
  });

  it('prices every entry and refuses what the rules refuse', () => {
    const { s } = soldierColony([['fabricator', 1]]);
    for (const c of craftCatalog(s, 'fabricator', 'weapon')) {
      expect(c.cost).toContain('Alloys');
      expect(c.art).toBe(`soldier.gear.${c.item}.${c.mark}`);
    }
    // a mark that needs research is refused while the others are not
    const marks = craftCatalog(s, 'fabricator', 'weapon').map((c) => c.refusal);
    expect(marks.some((r) => r === null)).toBe(true);
    expect(marks.some((r) => r !== null)).toBe(true);
  });

  it('without the room every craft is refused', () => {
    const { s } = soldierColony([]);
    expect(craftCatalog(s, 'fabricator', 'attachment').every((c) => c.refusal !== null)).toBe(true);
  });

  it('a craft row queues the job, and the queue shows it with a cancel button', () => {
    const { s } = soldierColony([['fabricator', 1]]);
    const rows = craftRows(s, 'fabricator', 'attachment');
    const row = rows.find((r) => r.action)!;
    expect(row.keepOpen).toBe(true);
    const next = must(s, row.action!);
    expect(jobsOf(next, 'fabricator').length).toBe(1);
    expect(queueRows(next, 'fabricator').some((r) => r.art)).toBe(true);
    // the first job runs; a second waits and can be cancelled for a refund
    const second = must(next, row.action!);
    const cancels = cancelActions(second, 'fabricator', 0);
    expect(cancels.length).toBe(1);
    expect(cancels[0]?.command).toMatchObject({
      kind: 'dispatch',
      action: { type: 'cancelCraft' },
    });
    const done = must(second, dispatchOf(cancels[0]!));
    expect(jobsOf(done, 'fabricator').length).toBe(1);
    expect(done.resources.alloys).toBeGreaterThan(second.resources.alloys);
  });

  it('a refused row shows its reason and does nothing', () => {
    const { s } = soldierColony([]);
    const row = craftRows(s, 'fabricator', 'attachment')[0]!;
    expect(row.action).toBeUndefined();
    expect(row.note).toBeTruthy();
    expect(row.dim).toBe(true);
  });
});

describe('the armory stock', () => {
  it('lists what is held by kind, with art', () => {
    const { s } = soldierColony([['armory', 1]]);
    expect(stockLines(s)).toEqual([]);
    expect(stockRows(s).some((r) => r.kind === 'dim')).toBe(true);
    s.military.armory['medkit@1'] = 3;
    s.military.armory['cr7@2'] = 1;
    const lines = stockLines(s);
    expect(lines.map((l) => l.item)).toEqual(['cr7', 'medkit']);
    expect(stockRows(s).filter((r) => r.art).length).toBe(2);
    expect(armoryRows(s).map((r) => r.tag)).toEqual(['x1', 'x3']);
  });
});

describe('room sheets', () => {
  it('each soldier room has its own sheet; other rooms have none', () => {
    const { s } = soldierColony([
      ['fabricator', 1],
      ['foundry', 1],
      ['armory', 1],
      ['training_range', 1],
      ['quarters', 1],
    ]);
    for (const type of ['fabricator', 'foundry', 'armory', 'training_range'] as const)
      expect(soldierRoomSheet(s, room(s, type), 0)).not.toBeNull();
    expect(soldierRoomSheet(s, room(s, 'quarters'), 0)).toBeNull();
    expect(soldierRoomSheet(s, room(s, 'command_bunker'), 0)).not.toBeNull();
  });

  it('the Fabricator offers Craft; the Foundry offers armor and the salvage conversion', () => {
    const { s } = soldierColony([
      ['fabricator', 1],
      ['foundry', 1],
    ]);
    const fab = soldierRoomSheet(s, room(s, 'fabricator'), 0)!;
    expect(fab.actions[0]).toMatchObject({
      id: 'craft',
      command: { kind: 'ui', id: 'craft', arg: 'fabricator' },
    });
    const found = soldierRoomSheet(s, room(s, 'foundry'), 0)!;
    expect(found.actions.find((a) => a.id === 'craft')?.labelKey).toBe(
      'ui.craft.action.craft_armor',
    );
    expect(found.actions.map((a) => a.id)).toContain('convert_5');
    s.resources.alloys = 100;
    const conv = found.actions.find((a) => a.id === 'convert_5')!;
    const before = s.resources.alloys;
    const next = must(s, dispatchOf(conv));
    expect(next.resources.alloys).toBe(before + 25);
  });

  it('the Training Range names its places and opens the trainee list', () => {
    const { s } = soldierColony([['training_range', 1]]);
    const m = soldierRoomSheet(s, room(s, 'training_range'), 0)!;
    expect(m.actions[0]).toMatchObject({ id: 'trainees', command: { kind: 'ui', id: 'trainees' } });
  });

  it('the Armory shows the stock and its attachment slots', () => {
    const { s } = soldierColony([['armory', 2]]);
    s.military.armory['scope@1'] = 1;
    const m = soldierRoomSheet(s, room(s, 'armory'), 0)!;
    expect(m.rows.some((r) => r.kind === 'kv' && r.text === t('ui.armory.attach_slots'))).toBe(
      true,
    );
    expect(m.rows.some((r) => r.art?.key === 'soldier.gear.scope.1')).toBe(true);
  });

  it('a room under construction has none', () => {
    const { s } = soldierColony([['fabricator', 1]]);
    room(s, 'fabricator').construction = { remaining: 10, total: 10, builderId: 'x' } as never;
    expect(soldierRoomSheet(s, room(s, 'fabricator'), 0)).toBeNull();
  });
});

describe('the Bridge and the hull rooms', () => {
  it('the Bridge upgrade costs 500 Alloys to tier 2 and says what is missing', () => {
    const { s } = soldierColony();
    const bridge = room(s, 'command_bunker');
    const a = bridgeUpgrade(s, bridge, 0);
    expect(a.labelKey).toBe('ui.armory.upgrade_bridge');
    expect(a.vars).toMatchObject({ tier: 2, cost: '500 Alloys' });
    s.resources.alloys = 10;
    const poor = bridgeUpgrade(s, bridge, 0);
    expect(poor.enabled).toBe(false);
    expect(poor.reasonKey).toBe('ui.armory.upgrade_short');
  });

  it('squad slots grow with the Bridge tier on the header line', () => {
    const { s } = soldierColony();
    const h1 = squadsHeader(s, 0);
    room(s, 'command_bunker').tier = 2;
    const h2 = squadsHeader(s, 0);
    expect(h2.slots).toBeGreaterThan(h1.slots);
    expect(slotsLine(h2)).toContain(String(h2.slots));
  });

  it('the hull rooms show their tier and an upgrade button, then a progress bar', () => {
    const { s } = soldierColony();
    expect(hullRows(s, 'shuttle_bay').some((r) => r.kind === 'kv')).toBe(true);
    const a = hullAction(s, 'shuttle_bay', 0);
    expect(a.command).toMatchObject({
      kind: 'dispatch',
      action: { type: 'upgradeHull', room: 'shuttle_bay' },
    });
    expect(a.enabled).toBe(true);
    const next = must(s, dispatchOf(a));
    expect(hullRows(next, 'shuttle_bay').some((r) => r.kind === 'bar')).toBe(true);
    expect(hullAction(next, 'shuttle_bay', 0).enabled).toBe(false);
  });
});

describe('the squads header', () => {
  it('three presets, empty at first', () => {
    const { s } = soldierColony();
    const h = squadsHeader(s, 0);
    expect(h.presets.length).toBe(3);
    expect(h.presets.every((p) => p.empty)).toBe(true);
    expect(presetLabel(h.presets[0]!)).toEqual({ key: 'ui.squads.preset_empty', vars: { n: 1 } });
  });

  it('a saved preset counts who is ready and holds back the tired', () => {
    const { s, ids } = soldierColony([], ['rifleman', 'medic']);
    const set = must(s, { type: 'setPreset', slot: 1, soldierIds: ids });
    rec(set, ids[1]!).fatigueUntil = 500;
    const p = squadsHeader(set, 0).presets[1]!;
    expect(p.members.length).toBe(2);
    expect(p.ready).toBe(1);
    expect(p.held.map((h) => h.id)).toEqual([ids[1]]);
    expect(presetLabel(p).vars).toEqual({ n: 2, ready: 1, total: 2 });
  });

  it('warns when no leader is on the roster once the rule applies', () => {
    const { s } = soldierColony([], ['rifleman']);
    s.campaign.act = 2;
    const h = squadsHeader(s, 0);
    if (h.leaderRule) expect(h.rosterNoLeader).toBe(true);
    for (const c of s.colonists) if (c.soldier) c.soldier.rank = 'corporal';
    expect(squadsHeader(s, 0).rosterNoLeader).toBe(false);
  });
});

describe('roster rows say tired, resting and training', () => {
  const rowOf = (s: ReturnType<typeof soldierColony>['s'], id: string) =>
    rosterModel(s, 0).entries.find((e): e is SoldierRow => e.kind === 'soldier' && e.id === id)!;

  it('prints each state and the pending pick', () => {
    const { s, ids } = soldierColony([], ['rifleman', 'medic', 'scout', 'heavy']);
    rec(s, ids[0]!).fatigueUntil = 90;
    rec(s, ids[1]!).respecUntil = 120;
    rec(s, ids[2]!).training = true;
    rec(s, ids[3]!).rank = 'private';
    rec(s, ids[3]!).xp = 100;
    expect(rowText(rowOf(s, ids[0]!)).status).toContain(
      t('ui.squads.status_tired', { time: '1 h 30 min' }),
    );
    expect(rowText(rowOf(s, ids[1]!)).status).toContain(
      t('ui.squads.status_resting', { time: '2 h' }),
    );
    expect(rowText(rowOf(s, ids[2]!)).status).toBe(t('ui.squads.status_training'));
    expect(rowText(rowOf(s, ids[3]!)).status).toContain(t('ui.squads.status_pick'));
    expect(rowOf(s, ids[3]!).picks).toBeGreaterThan(0);
  });
});

describe('which event the toast says', () => {
  const craft: ColonyEvent = { type: 'craft_done', minute: 1, item: 'cr7', mark: 2 };
  const promo: ColonyEvent = {
    type: 'soldier_promoted',
    minute: 1,
    colonistId: 'c1',
    rank: 'sergeant',
  };
  const noise: ColonyEvent = { type: 'tray_full', minute: 2, roomId: 'r1' };

  it('a soldier event is not shadowed by a later one', () => {
    expect(soldierNews([craft, noise])).toBe(craft);
    expect(soldierNews([noise, promo, noise])).toBe(promo);
    expect(soldierNews([noise])).toBeUndefined();
    expect(soldierNews([])).toBeUndefined();
  });

  it('prefers soldier news, else the ordinary pick', () => {
    expect(preferSoldier([craft, noise], noise)).toBe(craft);
    expect(preferSoldier([noise], noise)).toBe(noise);
    expect(preferSoldier([], undefined)).toBeUndefined();
  });

  it('each of the three has a line of its own', () => {
    const { s } = soldierColony();
    const hull: ColonyEvent = { type: 'hull_upgraded', minute: 1, room: 'shuttle_bay', tier: 2 };
    for (const e of [craft, promo, hull]) expect(eventText(e, s).length).toBeGreaterThan(5);
  });
});
