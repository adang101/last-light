/**
 * The Ship status sheet's model (M4c screens gate): the defensive rooms and their readiness, shield charges, each
 * Vigil's next pass window, the Pressure doors purchase and Covering fire's availability, as rows of words. The sheet
 * is built from tabs so the Kindling log (M4j) can add one.
 */
import { notePointer } from '../../src/game/ui/pointer';
import { describe, expect, it } from 'vitest';
import { PASS_MINUTES, SHIP_UPGRADES } from '../../src/data/vault/balance';
import { applyAction } from '../../src/shared/colony/actions';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyState, Room } from '../../src/shared/colony/types';
import { markSeen } from '../../src/shared/aegis/online';
import { vigilSchedule } from '../../src/shared/vault';
import {
  SHIP_TABS,
  defenseRows,
  doorsBlock,
  readinessText,
  shipRows,
  shipTabList,
  vigilRows,
  windowText,
} from '../../src/game/colony/shipModel';
import { t } from '../../src/i18n';
import { spanText } from '../../src/game/squads/squadText';
import { addRoom } from '../colony/helpers';
import { addDefense, scenario } from '../vault/scenarios';

const defended = (): ColonyState => {
  const s = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1', 'v2'], chapter: 8 });
  addDefense(s);
  markSeen(s, s.minute);
  return s;
};
const roomOfType = (s: ColonyState, type: string): Room => s.rooms.find((r) => r.type === type)!;
const row = (s: ColonyState, id: string) => defenseRows(s).find((r) => r.id === id);

describe('the sheet is tabbed', () => {
  it('lists its tabs, each with a label, so a later slice can add one', () => {
    expect(SHIP_TABS).toEqual(['defense', 'vigils', 'kindlings']);
    for (const tab of shipTabList()) expect(t(tab.labelKey)).not.toBe(tab.labelKey);
    for (const tab of SHIP_TABS) expect(Array.isArray(shipRows(defended(), tab))).toBe(true);
  });
});

describe('defensive rooms and readiness', () => {
  it('lists each built room with its tier, role and a readiness tag', () => {
    const s = defended();
    const pd = roomOfType(s, 'point_defense');
    const r = row(s, `room:${pd.id}`)!;
    expect(r.label).toBe(t('room.point_defense.name'));
    expect(r.detail).toContain(t('ui.ship.tier', { tier: 1 }));
    expect(r.tag).toBe(readinessText('ready'));
    expect(r.tagWarn).toBe(false);
    expect(r.action).toEqual({ kind: 'room', roomId: pd.id });
    for (const type of ['shield_array', 'sensor_suite', 'armory']) {
      expect(row(s, `room:${roomOfType(s, type).id}`)).toBeDefined();
    }
  });

  it('says why a room does nothing: no crew, offline, still building', () => {
    const s = defended();
    const pd = roomOfType(s, 'point_defense');
    for (const c of s.colonists) if (c.roomId === pd.id) c.roomId = null;
    expect(row(s, `room:${pd.id}`)!.tag).toBe(readinessText('unstaffed'));
    expect(row(s, `room:${pd.id}`)!.tagWarn).toBe(true);
    pd.down = true;
    expect(row(s, `room:${pd.id}`)!.tag).toBe(readinessText('offline'));
    pd.down = false;
    pd.construction = { kind: 'build', remaining: 10, builderId: s.colonists[0]!.id } as never;
    expect(row(s, `room:${pd.id}`)!.tag).toBe(readinessText('building'));
  });

  it('shows an unlocked room that is not built, dimmed, and never a locked one', () => {
    const s = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
    expect(row(s, 'unbuilt:point_defense')?.dim).toBe(true);
    expect(row(s, 'unbuilt:point_defense')?.action).toEqual({ kind: 'none' });
    s.vault.unlocks = s.vault.unlocks.filter((u) => u !== 'point_defense');
    expect(row(s, 'unbuilt:point_defense')).toBeUndefined();
  });

  it('puts the shield charges and the time to the next one on a row', () => {
    const s = defended();
    s.vault.shield.charges = 0;
    s.vault.shield.progress = 0;
    const r = row(s, 'shield')!;
    expect(r.tag).toBe(t('ui.ship.shield_value', { n: 0, max: 1 }));
    expect(r.tagWarn).toBe(true);
    s.vault.shield.charges = 1;
    expect(row(s, 'shield')!.detail).toBe(t('ui.ship.shield_full'));
    expect(row(s, 'shield')!.tagWarn).toBe(false);
  });
});

describe('Covering fire on the sheet', () => {
  it('is ready with a staffed Point Defense, cooling after a run, and absent without a Point Defense', () => {
    const s = defended();
    expect(row(s, 'covering')!.detail).toContain('8');
    expect(row(s, 'covering')!.tagWarn).toBe(false);
    const cooling = cloneState(s);
    cooling.vault.coveringUntil = cooling.minute + 20;
    expect(row(cooling, 'covering')!.detail).toBe(
      t('ui.ship.covering_cooling', { span: spanText(20) }),
    );
    expect(row(cooling, 'covering')!.tag).toBe(t('ui.ship.covering_off'));
    const none = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
    expect(row(none, 'covering')).toBeUndefined();
  });

  it('marks it chosen once the run order is set', () => {
    const s = defended();
    const r = applyAction(s, { type: 'runOrder', order: 'covering' }, s.minute);
    expect(r.ok).toBe(true);
    expect(row(r.state, 'covering')!.tag).toBe(t('ui.ship.covering_chosen'));
  });
});

describe('boardings, arming and the Pressure doors', () => {
  it('shows when Skiffs board and how many parties are aboard', () => {
    const early = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1'], chapter: 5 });
    expect(row(early, 'boardings')!.detail).toBe(t('ui.ship.boardings_closed'));
    expect(row(early, 'boardings')!.dim).toBe(true);
    const s = defended();
    expect(row(s, 'boardings')!.detail).toContain('%');
    expect(row(s, 'boardings')!.tag).toBeUndefined();
  });

  it('offers the arming list once there is an Armory', () => {
    notePointer('touch'); // the words for a finger
    const s = defended();
    expect(row(s, 'arm')!.action).toEqual({ kind: 'arm' });
    expect(row(s, 'arm')!.tag).toMatch(/armed/);
    expect(row(s, 'arm')!.detail).toBe(t('ui.ship.armed_detail', { cap: 4 }));
  });

  it('gates the Pressure doors on Damage Control and Alloys, then buys them', () => {
    notePointer('touch'); // the words for a finger
    const s = defended();
    const locked = row(s, 'pressure_doors')!;
    expect(locked.detail).toBe(
      t('ui.ship.doors_locked', { node: t('research.node.damage_control.name') }),
    );
    expect(locked.tagWarn).toBe(true);
    expect(doorsBlock(s)).toBe('colony.error.ship_upgrade_locked');
    s.research.done.push(SHIP_UPGRADES.pressure_doors.node);
    const open = row(s, 'pressure_doors')!;
    expect(open.detail).toBe(t('ui.ship.doors_buy', { cost: SHIP_UPGRADES.pressure_doors.cost }));
    expect(open.tag).toBe(t('ui.ship.cost_alloys', { cost: 300 }));
    expect(open.action.kind).toBe('dispatch');
    expect(doorsBlock(s)).toBeNull();
    const poor = cloneState(s);
    poor.resources.alloys = 10;
    expect(row(poor, 'pressure_doors')!.tagWarn).toBe(true);
    if (open.action.kind !== 'dispatch') throw new Error('no purchase');
    const bought = applyAction(s, open.action.action, s.minute);
    expect(bought.ok).toBe(true);
    const after = row(bought.state, 'pressure_doors')!;
    expect(after.tag).toBe(t('ui.ship.fitted'));
    expect(after.action).toEqual({ kind: 'none' });
  });
});

describe('the Vigils tab', () => {
  it('names each Vigil, its region and the 8-hour window of its next pass', () => {
    const s = defended();
    const rows = vigilRows(s);
    expect(rows.map((r) => r.id)).toEqual(['vigil:v1', 'vigil:v2']);
    const sched = vigilSchedule(s);
    for (const [i, v] of sched.entries()) {
      expect(v.windowEnd - v.windowStart).toBe(PASS_MINUTES);
      expect(rows[i]!.detail).toContain(windowText(v));
      expect(rows[i]!.label).toContain(t(`eden.region.${v.region}`));
    }
    expect(rows[0]!.tag).toBe(t('ui.ship.vigil_landing'));
    expect(rows[1]!.tag).toBeUndefined();
  });

  it('adds the Sensor Suite warning, shows a lance on its way, and a silenced Vigil', () => {
    const s = defended();
    const sensor = roomOfType(s, 'sensor_suite');
    expect(vigilRows(s)[0]!.detail).toContain(
      String(vigilSchedule(s)[0]!.nextPassAt - vigilSchedule(s)[0]!.warnAt),
    );
    for (const c of s.colonists) if (c.roomId === sensor.id) c.roomId = null;
    expect(vigilRows(s)[0]!.detail).not.toContain('warning');
    const room = roomOfType(s, 'point_defense');
    s.vault.pending.push({
      id: 'p1',
      vigilId: 'v1',
      roomId: room.id,
      warnAt: s.minute,
      strikeAt: s.minute + 12,
    });
    expect(vigilRows(s)[0]!.detail).toBe(
      t('ui.ship.vigil_lance', { room: t('room.point_defense.name'), span: spanText(12) }),
    );
    expect(vigilRows(s)[0]!.tagWarn).toBe(true);
    s.vault.vigils[1]!.active = false;
    expect(vigilRows(s)[1]!.tag).toBe(t('ui.ship.vigil_silenced_tag'));
    expect(vigilRows(s)[1]!.dim).toBe(true);
  });
});

describe('the sheet has no raw keys', () => {
  it('every word is translated', () => {
    const s = defended();
    addRoom(s, 'chapel', 1, 8, 1);
    for (const tab of SHIP_TABS) {
      for (const r of shipRows(s, tab)) {
        for (const text of [r.label, r.detail, r.tag ?? ''])
          expect(text).not.toMatch(/^ui\.|\{|undefined/);
      }
    }
  });
});
