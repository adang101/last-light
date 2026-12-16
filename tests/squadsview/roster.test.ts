import { describe, expect, it } from 'vitest';
import { ROSTER_MAX } from '../../src/data/missions/balance';
import { nextRankOf, rosterModel, soldierMaxHp } from '../../src/game/squads/rosterModel';
import { rowText } from '../../src/game/squads/rosterText';
import { soldierSheetModel } from '../../src/game/squads/soldierSheet';
import { placeLabel, spanText } from '../../src/game/squads/squadText';
import { t } from '../../src/i18n';
import { baseWithSquad, launch, must, soldier, target } from '../missions/helpers';

describe('roster rows', () => {
  it('lists each soldier and pads with empty slots up to the roster size', () => {
    const { s } = baseWithSquad(1, 0);
    const m = rosterModel(s, s.minute);
    expect(m.count).toBe(5);
    expect(m.max).toBe(ROSTER_MAX);
    expect(m.entries).toHaveLength(ROSTER_MAX);
    expect(m.entries.filter((e) => e.kind === 'empty')).toHaveLength(ROSTER_MAX - 5);
    expect(m.ready).toBe(5);
  });

  it('shows class, rank, HP and the XP still needed for the next rank', () => {
    const { s, ids } = baseWithSquad(1, 0);
    soldier(s, ids[0]!).xp = 40;
    const row = rosterModel(s, 0).entries.find((e) => e.kind === 'soldier' && e.id === ids[0])!;
    if (row.kind !== 'soldier') throw new Error('not a soldier');
    expect(row.classId).toBe('rifleman');
    expect(row.rank).toBe('recruit');
    expect(row.nextRank).toBe('private');
    expect(row.xpToNext).toBe(60);
    expect(row.hp).toBe(row.maxHp);
    expect(row.maxHp).toBe(soldierMaxHp('rifleman'));
    const text = rowText(row);
    expect(text.tag).toBe(`${t('class.rifleman.name')}, ${t('rank.recruit.name')}`);
    expect(text.detail).toContain('60');
    expect(text.status).toBe(t('ui.squads.status_ready'));
  });

  it('has no next rank at the top of the ladder a mission can reach', () => {
    expect(nextRankOf(1500)).toBeNull();
    expect(nextRankOf(0)).toEqual({ rank: 'private', need: 100 });
  });

  it('shows a wound timer and half health for a wounded soldier', () => {
    const { s, ids } = baseWithSquad(1, 0);
    soldier(s, ids[1]!).woundedUntil = 95;
    const row = rosterModel(s, 5).entries.find((e) => e.kind === 'soldier' && e.id === ids[1])!;
    if (row.kind !== 'soldier') throw new Error('not a soldier');
    expect(row.status).toBe('wounded');
    expect(row.woundMinutes).toBe(90);
    expect(row.hp).toBe(Math.ceil(row.maxHp / 2));
    expect(rowText(row).status).toBe(t('ui.squads.status_wounded', { time: spanText(90) }));
    expect(rosterModel(s, 5).ready).toBe(4);
  });

  it('says where a soldier on a mission is', () => {
    const { s: base, ids } = baseWithSquad(1, 0);
    const hex = target(base, 2, 0, 'flats');
    const s = must(base, launch('gather', hex, ids.slice(0, 4)));
    const out = rosterModel(s, s.minute).entries.filter(
      (e) => e.kind === 'soldier' && e.status === 'on_mission',
    );
    expect(out).toHaveLength(4);
    const row = out[0]!;
    if (row.kind !== 'soldier') throw new Error('not a soldier');
    expect(row.mission).toMatchObject({ kind: 'gather', hex, status: 'outbound' });
    expect(rowText(row).status).toContain(placeLabel(s, hex));
    expect(rowText(row).status).toContain(t('mission.kind.gather'));
  });
});

describe('soldier sheet', () => {
  it('offers Stand down, and refuses it while the soldier is out, with the rule reason', () => {
    const { s: base, ids } = baseWithSquad(1, 0);
    const home = soldierSheetModel(base, ids[0]!, 0)!;
    const stand = home.actions.find((a) => a.id === 'stand_down')!;
    expect(stand.enabled).toBe(true);
    expect(stand.command).toEqual({
      kind: 'dispatch',
      action: { type: 'standDown', colonistId: ids[0] },
    });

    const hex = target(base, 2, 0, 'flats');
    const out = must(base, launch('gather', hex, ids.slice(0, 4)));
    const sheet = soldierSheetModel(out, ids[0]!, out.minute)!;
    const refused = sheet.actions.find((a) => a.id === 'stand_down')!;
    expect(refused.enabled).toBe(false);
    expect(refused.reasonKey).toBe('colony.error.mission_busy');
    expect(sheet.actions[0]!.id).toBe('open_mission');
  });

  it('prints stats, kills and gear, and nothing for a colonist who is not enlisted', () => {
    const { s, ids } = baseWithSquad(1, 0);
    soldier(s, ids[0]!).kills = 7;
    const rows = soldierSheetModel(s, ids[0]!, 0)!.rows;
    expect(rows.some((r) => r.text === t('ui.squads.sheet.kills') && r.value === '7')).toBe(true);
    expect(rows[0]!.kind).toBe('title');
    const other = s.colonists.find((c) => !c.soldier)!;
    expect(soldierSheetModel(s, other.id, 0)).toBeNull();
  });
});
