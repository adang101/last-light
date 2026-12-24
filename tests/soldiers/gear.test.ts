/**
 * M4b gear: crafting queues into the shared armory, marks and what they need, equipping, attachment slots, the Foundry's
 * salvage conversion, and marks feeding the mission formula. Crafting is split invariant.
 */
import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { soldierStrength } from '../../src/shared/missions/squad';
import { armoryCount, attachmentSlots, queuesOf } from '../../src/shared/soldiers';
import { MARK_COST } from '../../src/data/gear/items';
import { rec, soldierColony, must } from './helpers';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';

const fails = (s: ColonyState, a: ColonyAction) => {
  const r = applyAction(s, a, s.minute);
  return r.ok ? null : r.error;
};

describe('crafting', () => {
  it('needs the room, charges the cost, runs 30 minutes for a Mk I and lands in the armory', () => {
    const { s: none } = soldierColony();
    expect(fails(none, { type: 'craft', item: 'br9', mark: 1 })).toBe('colony.error.gear_no_room');
    let { s } = soldierColony([['fabricator', 1]]);
    const alloys = s.resources.alloys;
    s = must(s, { type: 'craft', item: 'br9', mark: 1 });
    expect(s.resources.alloys).toBe(alloys - MARK_COST[1].alloys);
    s = simulate(s, s.minute + 29).state;
    expect(armoryCount(s, 'br9')).toBe(0);
    const done = simulate(s, s.minute + 1);
    expect(armoryCount(done.state, 'br9')).toBe(1);
    expect(done.events.some((e) => e.type === 'craft_done')).toBe(true);
  });

  it('the armor workshop (Foundry) makes armor, the Fabricator does not', () => {
    const { s } = soldierColony([
      ['fabricator', 1],
      ['foundry', 1],
      ['armory', 1],
    ]);
    s.research.done.push('body_armor_i');
    expect(fails(s, { type: 'craft', item: 'heavy', mark: 1 })).toBe('colony.error.gear_unknown');
    const r = must(s, { type: 'craft', item: 'heavy', mark: 2 });
    expect(r.military.queue[0]!.room).toBe('foundry');
    expect(r.military.queue[0]!.item).toBe('heavy');
    expect(queuesOf(s, 'foundry')).toBe(1);
  });

  it('a tier-1 room works one job at a time and holds four more; higher tiers work 2 and 3', () => {
    let { s } = soldierColony([['fabricator', 1]]);
    for (let i = 0; i < 5; i++) s = must(s, { type: 'craft', item: 'scope', mark: 1 });
    expect(fails(s, { type: 'craft', item: 'scope', mark: 1 })).toBe(
      'colony.error.gear_queue_full',
    );
    s = simulate(s, s.minute + 30).state;
    expect(armoryCount(s, 'scope')).toBe(1);
    expect(queuesOf(soldierColony([['fabricator', 3]]).s, 'fabricator')).toBe(3);
    expect(queuesOf(soldierColony([['fabricator', 2]]).s, 'fabricator')).toBe(2);
  });

  it('Mk II needs the Armory at tier 1 and Ballistics I; Mk III the Armory at tier 2 and Ballistics II', () => {
    let { s } = soldierColony([['fabricator', 1]]);
    expect(fails(s, { type: 'craft', item: 'br9', mark: 2 })).toBe('colony.error.gear_no_room');
    ({ s } = soldierColony([
      ['fabricator', 1],
      ['armory', 1],
    ]));
    expect(fails(s, { type: 'craft', item: 'br9', mark: 2 })).toBe('colony.error.gear_locked');
    s.research.done.push('ballistics_i');
    expect(fails(s, { type: 'craft', item: 'br9', mark: 2 })).toBeNull();
    expect(fails(s, { type: 'craft', item: 'br9', mark: 3 })).toBe('colony.error.gear_no_room');
    s.rooms.find((r) => r.type === 'armory')!.tier = 2;
    expect(fails(s, { type: 'craft', item: 'br9', mark: 3 })).toBe('colony.error.gear_locked');
    s.research.done.push('ballistics_ii');
    expect(fails(s, { type: 'craft', item: 'br9', mark: 3 })).toBeNull();
  });

  it('cancel refunds a waiting job and refuses a running one; Moreau at High trust cuts the Alloys by 15%', () => {
    let { s } = soldierColony([['fabricator', 1]]);
    s = must(s, { type: 'craft', item: 'scope', mark: 1 });
    s = must(s, { type: 'craft', item: 'scope', mark: 1 });
    const [running, waiting] = s.military.queue;
    expect(fails(s, { type: 'cancelCraft', jobId: running!.id })).toBe(
      'colony.error.gear_not_waiting',
    );
    const before = s.resources.alloys;
    s = must(s, { type: 'cancelCraft', jobId: waiting!.id });
    expect(s.resources.alloys).toBe(before + 80);
    const { s: t } = soldierColony([['fabricator', 1]]);
    t.campaign.trust.moreau = 95;
    const a = t.resources.alloys;
    const u = must(t, { type: 'craft', item: 'scope', mark: 1 });
    expect(a - u.resources.alloys).toBe(68);
  });

  it('the Foundry turns 1 Salvage into 5 Alloys, and only a Foundry does', () => {
    const { s: none } = soldierColony();
    expect(fails(none, { type: 'convertSalvage', amount: 2 })).toBe('colony.error.gear_no_room');
    let { s } = soldierColony([['foundry', 1]]);
    s.resources.alloys = 100;
    s = must(s, { type: 'convertSalvage', amount: 10 });
    expect(s.resources.alloys).toBe(150);
    expect(s.resources.salvage).toBe(190);
  });

  it('crafting is split invariant: one jump equals any split of the same minutes', () => {
    let { s } = soldierColony([
      ['fabricator', 2],
      ['foundry', 1],
      ['armory', 1],
    ]);
    s.research.done.push('body_armor_i');
    s = must(s, { type: 'craft', item: 'br9', mark: 1 });
    s = must(s, { type: 'craft', item: 'smg12', mark: 1 });
    s = must(s, { type: 'craft', item: 'medium', mark: 2 });
    const jump = simulate(s, s.minute + 300).state;
    let split = s;
    for (const to of [1, 29, 30, 31, 119, 200, 299, 300])
      split = simulate(split, s.minute + to).state;
    expect(split).toEqual(jump);
    expect(armoryCount(jump, 'br9')).toBe(1);
    expect(armoryCount(jump, 'medium', 2)).toBe(1);
  });
});

describe('crafting limits (M4b review)', () => {
  it('free Mk I gear and items with no battle effect yet cannot be crafted', () => {
    const { s } = soldierColony([
      ['fabricator', 1],
      ['foundry', 1],
    ]);
    for (const item of ['medium', 'light', 'heavy', 'cr7', 'frag_grenade', 'comms_unit'])
      expect(fails(s, { type: 'craft', item, mark: 1 }), item).toBe('colony.error.gear_unknown');
    expect(fails(s, { type: 'craft', item: 'br9', mark: 1 })).toBeNull();
    // M4e: the drone and the kit are made (the Hangar holds them), but only where a Hangar stands
    for (const item of ['recon_drone', 'turret_kit', 'mule', 'bulldog'])
      expect(fails(s, { type: 'craft', item, mark: 1 }), item).toBe('colony.error.hangar_none');
  });

  it('cancelling a waiting job refunds exactly what was paid, whatever the price is now', () => {
    let { s } = soldierColony([['fabricator', 1]]);
    s = must(s, { type: 'craft', item: 'scope', mark: 1 });
    s = must(s, { type: 'craft', item: 'scope', mark: 1 });
    const paid = s.military.queue[1]!.paid!;
    expect(paid.alloys).toBe(80);
    s.military.queue[1]!.paid = { alloys: 68, salvage: 0 };
    const before = s.resources.alloys;
    s = must(s, { type: 'cancelCraft', jobId: s.military.queue[1]!.id });
    expect(s.resources.alloys).toBe(before + 68);
    // a job saved without `paid` falls back to today's price
    s = must(s, { type: 'craft', item: 'scope', mark: 1 });
    delete s.military.queue[1]!.paid;
    const b2 = s.resources.alloys;
    s = must(s, { type: 'cancelCraft', jobId: s.military.queue[1]!.id });
    expect(s.resources.alloys).toBe(b2 + 80);
  });
});

describe('equipping from the shared armory', () => {
  it('a Mk II weapon from the armory raises the soldier and the mission formula by 8 per mark; unequip gives it back', () => {
    const sc = soldierColony([['armory', 2]]);
    let s = sc.s;
    const ids = sc.ids;
    const id = ids[0]!;
    s.military.armory['br9@2'] = 1;
    const base = soldierStrength(rec(s, id), s.minute);
    s = must(s, { type: 'equip', colonistId: id, slot: 'weapon', item: 'br9', mark: 2 });
    expect(rec(s, id)).toMatchObject({ weaponId: 'br9', weaponMark: 2 });
    expect(armoryCount(s, 'br9', 2)).toBe(0);
    expect(soldierStrength(rec(s, id), s.minute) - base).toBe(8);
    s = must(s, { type: 'unequip', colonistId: id, slot: 'weapon' });
    expect(armoryCount(s, 'br9', 2)).toBe(1);
    expect(soldierStrength(rec(s, id), s.minute)).toBe(base);
  });

  it('refuses gear the armory lacks, gear of another class and a branch weapon without the branch', () => {
    const { s, ids } = soldierColony([['armory', 1]]);
    expect(
      fails(s, { type: 'equip', colonistId: ids[0]!, slot: 'weapon', item: 'br9', mark: 2 }),
    ).toBe('colony.error.gear_none');
    s.military.armory['dmr11@1'] = 1;
    expect(
      fails(s, { type: 'equip', colonistId: ids[0]!, slot: 'weapon', item: 'smg12', mark: 1 }),
    ).toBe('colony.error.gear_class');
    s.military.armory['sg4@1'] = 1;
    expect(
      fails(s, { type: 'equip', colonistId: ids[0]!, slot: 'weapon', item: 'sg4', mark: 1 }),
    ).toBe('colony.error.gear_class');
    rec(s, ids[0]!).rank = 'sergeant';
    rec(s, ids[0]!).picks = { branch: 'breacher' };
    expect(
      fails(s, { type: 'equip', colonistId: ids[0]!, slot: 'weapon', item: 'sg4', mark: 1 }),
    ).toBeNull();
  });

  it('attachment slots follow the Armory tier (1 / 2 / 3, none without one)', () => {
    const sc = soldierColony([['armory', 1]]);
    let s = sc.s;
    const ids = sc.ids;
    expect(attachmentSlots(s)).toBe(1);
    s.military.armory['scope@1'] = 2;
    s.military.armory['stock@1'] = 1;
    s = must(s, { type: 'equip', colonistId: ids[0]!, slot: 'attachment', item: 'scope' });
    expect(
      fails(s, { type: 'equip', colonistId: ids[0]!, slot: 'attachment', item: 'stock' }),
    ).toBe('colony.error.gear_slots');
    s.rooms.find((r) => r.type === 'armory')!.tier = 2;
    s = must(s, { type: 'equip', colonistId: ids[0]!, slot: 'attachment', item: 'stock' });
    expect(rec(s, ids[0]!).attachments).toEqual(['scope', 'stock']);
    expect(attachmentSlots(soldierColony().s)).toBe(0);
  });

  it('standing a soldier down returns their gear to the armory', () => {
    const sc = soldierColony([['armory', 1]]);
    let s = sc.s;
    const ids = sc.ids;
    s.military.armory['scope@1'] = 1;
    s = must(s, { type: 'equip', colonistId: ids[0]!, slot: 'attachment', item: 'scope' });
    s = must(s, { type: 'standDown', colonistId: ids[0]! });
    expect(armoryCount(s, 'scope')).toBe(1);
    expect(rec(s, ids[0]!).attachments ?? []).toEqual([]);
  });
});
