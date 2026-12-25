import { describe, expect, it } from 'vitest';
import { REBUILD_ALLOYS, RUN_ORDERS, SHUTTLE_UPGRADES } from '../../src/data/eden/shuttle';
import { edenKeys } from '../../src/game/eden/art';
import { shuttleBayModel, upgradeLock } from '../../src/game/eden/shuttleBay';
import { orderOptions, oddsParts, stripModel } from '../../src/game/eden/shuttleStrip';
import { t } from '../../src/i18n';
import { interceptionOdds } from '../../src/shared/eden/shuttle';
import { founded, must } from '../eden/helpers';

const MS = 60_000;

describe('the Shuttle Bay sheet', () => {
  it('lists all six upgrades with icons, costs and effects', () => {
    const { s } = founded(2);
    s.aegis.act = 2; // the sixth, the second shuttle, is Act II's
    const m = shuttleBayModel(s, s.minute);
    const upgrades = m.rows.filter((r) => r.art && r.kind === 'kv');
    expect(upgrades).toHaveLength(SHUTTLE_UPGRADES.length);
    expect(SHUTTLE_UPGRADES).toHaveLength(6); // the second shuttle came with M4f
    for (const u of SHUTTLE_UPGRADES) {
      const row = m.rows.find((r) => r.text === t(u.nameKey))!;
      expect(row.art!.key).toBe(edenKeys.upgrade(u.id));
      expect(row.value).toBe(
        u.salvage
          ? t('ui.eden.bay.cost_salvage', { cost: u.cost, salvage: u.salvage })
          : t('ui.eden.bay.cost', { cost: u.cost }),
      );
      expect(m.rows.some((r) => r.text === t(u.descKey))).toBe(true);
    }
  });

  it('leaves the second shuttle off the list in Act I', () => {
    const { s } = founded(2);
    const m = shuttleBayModel(s, s.minute);
    expect(m.rows.filter((r) => r.art && r.kind === 'kv')).toHaveLength(5);
    expect(m.rows.some((r) => r.text === t('eden.upgrade.second_shuttle'))).toBe(false);
  });

  it('puts a padlock and the reason on the upgrades that wait for research or salvage', () => {
    const { s } = founded(2);
    s.aegis.act = 2;
    const m = shuttleBayModel(s, s.minute);
    const locked = SHUTTLE_UPGRADES.filter((u) => upgradeLock(s, u.id) !== null);
    expect(locked.length).toBeGreaterThan(0);
    for (const u of locked) {
      const row = m.rows.find((r) => r.text === t(u.nameKey))!;
      expect(row.art).toMatchObject({ lock: true, dim: true });
      expect(m.rows.some((r) => r.text === upgradeLock(s, u.id))).toBe(true);
      expect(m.actions.some((a) => a.id === `buy_${u.id}`)).toBe(false);
    }
    const open = SHUTTLE_UPGRADES.filter((u) => upgradeLock(s, u.id) === null);
    for (const u of open) {
      const buy = m.actions.find((a) => a.id === `buy_${u.id}`)!;
      expect(buy.command).toEqual({
        kind: 'dispatch',
        action: { type: 'upgradeShuttle', upgrade: u.id },
      });
    }
  });

  it('shows a bought upgrade as fitted and the buy button gone; a short purse is a disabled button with a reason', () => {
    const { s } = founded(2);
    const open = SHUTTLE_UPGRADES.find((u) => upgradeLock(s, u.id) === null)!;
    s.resources.alloys = 0;
    const poor = shuttleBayModel(s, s.minute).actions.find((a) => a.id === `buy_${open.id}`)!;
    expect(poor.enabled).toBe(false);
    expect(poor.reasonKey).toBeDefined();
    s.resources.alloys = 5000;
    const bought = must(s, { type: 'upgradeShuttle', upgrade: open.id });
    const m = shuttleBayModel(bought, bought.minute);
    expect(m.rows.find((r) => r.text === t(open.nameKey))!.value).toBe(t('ui.eden.bay.fitted'));
    expect(m.actions.some((a) => a.id === `buy_${open.id}`)).toBe(false);
  });

  it('says the shuttle is grounded, and what rebuilding costs', () => {
    const { s } = founded(2);
    s.eden.shuttle.destroyed = true;
    const m = shuttleBayModel(s, s.minute);
    expect(m.rows[1]!.text).toBe(t('ui.eden.bay.state_down'));
    expect(JSON.stringify(m.rows)).toContain(String(REBUILD_ALLOYS));
  });
});

describe('the research upgrades (M4a)', () => {
  it('stay locked, naming the node, until it is researched, then can be bought with salvage', () => {
    const { s } = founded(2);
    s.resources.alloys = 2000;
    s.resources.salvage = 100;
    const lock = upgradeLock(s, 'tail_turret');
    expect(lock).toBe(t('ui.eden.bay.locked_node', { node: t('research.node.ballistics_i.name') }));
    expect(shuttleBayModel(s, s.minute).actions.some((a) => a.id === 'buy_tail_turret')).toBe(
      false,
    );
    s.research.done.push('ballistics_i', 'emission_discipline');
    expect(upgradeLock(s, 'tail_turret')).toBeNull();
    const m = shuttleBayModel(s, s.minute);
    for (const id of ['tail_turret', 'baffled_hull']) {
      const buy = m.actions.find((a) => a.id === `buy_${id}`)!;
      expect(buy.enabled).toBe(true);
    }
    const hull = m.rows.find((r) => r.text === t('eden.upgrade.baffled_hull'))!;
    expect(hull.value).toBe(t('ui.eden.bay.cost_salvage', { cost: 500, salvage: 30 }));
    s.resources.salvage = 5;
    const poor = shuttleBayModel(s, s.minute).actions.find((a) => a.id === 'buy_baffled_hull')!;
    expect(poor.enabled).toBe(false);
    expect(poor.reasonKey).toBe('ui.eden.bay.salvage_short');
  });
});

describe('the run orders on the strip', () => {
  it('offers three orders with the chance each gives and what it costs', () => {
    const { s } = founded(2);
    s.resources.alloys = 25;
    const orders = orderOptions(s, s.eden.shuttle.nextRun, false);
    expect(orders.map((o) => o.id)).toEqual(['standard', 'burn', 'chaff']);
    for (const o of orders) {
      const chance = interceptionOdds(s, s.eden.shuttle.nextRun, false, o.id).chance;
      expect(o.detail).toContain(`${chance}%`);
      expect(o.icon).toBe(edenKeys.runOrder(o.id));
    }
    expect(orders.find((o) => o.id === 'burn')!.detail).toContain(String(RUN_ORDERS.burn.cost));
    expect(orders.find((o) => o.id === 'standard')!.selected).toBe(true);
    // 25 alloys pays the chaff screen (20) but not the burn (30)
    expect(orders.map((o) => o.enabled)).toEqual([true, false, true]);
  });

  it('follows the chosen order, and says when it cannot be paid and the run flies Standard', () => {
    const { s } = founded(2);
    s.resources.alloys = 500;
    const burn = must(s, { type: 'runOrder', order: 'burn' });
    const m = stripModel(burn, burn.minute * MS, null);
    expect(m.orders.find((o) => o.selected)!.id).toBe('burn');
    // the run is hours away and the player is not marked as here then: the order would not fly
    expect(m.orderShort).toContain(t('ui.eden.order.burn'));
    burn.aegis.lastSeen = burn.eden.shuttle.nextRun;
    expect(stripModel(burn, burn.minute * MS, null).orderShort).toBeNull();
    burn.resources.alloys = 3;
    expect(stripModel(burn, burn.minute * MS, null).orderShort).toContain(t('ui.eden.order.burn'));
  });

  it('shows the interception chance with the parts that made it', () => {
    const { s } = founded(2);
    const odds = interceptionOdds(s, s.eden.shuttle.nextRun, false);
    const m = stripModel(s, s.minute * MS, null);
    expect(m.odds).toContain(`${odds.chance}%`);
    expect(oddsParts(odds)).toContain(String(odds.parts.base));
  });

  it('shows the grounded state with the rebuild cost, and a repair under way', () => {
    const { s } = founded(2);
    s.eden.shuttle.destroyed = true;
    const down = stripModel(s, s.minute * MS, null);
    expect(down.status).toContain(String(REBUILD_ALLOYS));
    expect(down.countdown).toBe(t('ui.eden.shuttle.down'));
    s.eden.shuttle.destroyed = false;
    s.eden.shuttle.readyAt = s.minute + 45;
    expect(stripModel(s, s.minute * MS, null).status).toContain('45 min');
    s.eden.shuttle.readyAt = 0;
    expect(stripModel(s, s.minute * MS, null).status).toBeNull();
  });

  it('adds how the last run met the drones to the last-run line', () => {
    const { s } = founded(2);
    const run = {
      type: 'shuttle_run',
      minute: 10,
      delivered: {},
      down: [],
      up: [],
      outcome: 'damaged',
    } as never;
    expect(stripModel(s, 0, run).last).toContain(t('ui.eden.shuttle.hit.damaged'));
  });
});
