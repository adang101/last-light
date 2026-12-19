/**
 * The Memorial Wall in the Chapel (M4c screens): the overlay step by the number of the fallen, the list of the fallen
 * (name, role, cause, date) newest first, only while a Chapel stands, and the tap target on the wall.
 */
import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n';
import type { ColonyState, Room } from '../../src/shared/colony/types';
import { recordFallen } from '../../src/shared/vault';
import { MEMORIAL_STEPS, MEMORIAL_WALL, colonyKeys, memorialStep } from '../../src/game/colony/art';
import { planFx } from '../../src/game/colony/IncidentFx';
import { ROOM_PAD_TOP } from '../../src/game/colony/art';
import { roomRect } from '../../src/game/colony/layout';
import { roomPanelActions } from '../../src/game/colony/roomActions';
import { roomSheetRows } from '../../src/game/colony/roomSheet';
import type { ColonyUiHost } from '../../src/game/colony/interaction';
import { defenseRows, formatDate, memorialRows, wallHit } from '../../src/game/colony/shipModel';
import { addRoom } from '../colony/helpers';
import { addDefense, scenario } from '../vault/scenarios';

function withChapel(fallen = 0): { s: ColonyState; chapel: Room } {
  const s = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
  addDefense(s);
  const chapel = addRoom(s, 'chapel', 1, 8, 1);
  for (let i = 0; i < fallen; i++) recordFallen(s, s.colonists[i]!, 'boarding', 1000 + i * 100);
  return { s, chapel };
}

describe('the Memorial Wall overlay', () => {
  it('shows the step for the fallen so far, over the Chapel, at the room origin', () => {
    for (const n of [0, 1, 6, 9]) {
      const { s, chapel } = withChapel(n);
      const item = planFx(s).find((i) => i.id === `${chapel.id}:memorial`)!;
      expect(item.keys).toEqual([colonyKeys.memorial(memorialStep(n))]);
      const r = roomRect(chapel);
      expect([item.x, item.y]).toEqual([r.x, r.y - ROOM_PAD_TOP]);
    }
    expect(memorialStep(1000)).toBe(MEMORIAL_STEPS - 1);
  });

  it('is not drawn without a standing Chapel', () => {
    const { s, chapel } = withChapel(2);
    chapel.down = true;
    expect(planFx(s).some((i) => i.id.endsWith(':memorial'))).toBe(false);
    chapel.down = false;
    chapel.construction = { kind: 'build', remaining: 5, builderId: s.colonists[0]!.id } as never;
    expect(planFx(s).some((i) => i.id.endsWith(':memorial'))).toBe(false);
  });
});

describe('the list of the fallen', () => {
  it('lists name, role, cause and date, newest first', () => {
    const { s } = withChapel(0);
    const [a, b] = s.colonists;
    (a!.skills as { combat: number }).combat = 9;
    recordFallen(s, a!, 'boarding', 1000);
    recordFallen(s, b!, 'mission', 3000);
    const rows = memorialRows(s);
    expect(rows.map((r) => r.id)).toEqual([`fallen:${b!.id}`, `fallen:${a!.id}`]);
    expect(rows[1]!.label).toBe(
      t('ui.ship.fallen_name', { given: t(a!.givenKey), family: t(a!.familyKey) }),
    );
    expect(rows[1]!.detail).toBe(
      [t('skill.combat.name'), t('ui.ship.cause.boarding'), formatDate(1000)].join(' \u00b7 '),
    );
    expect(rows[0]!.detail).toContain(t('ui.ship.cause.mission'));
  });

  it('is empty without a Chapel, however many are lost', () => {
    const s = scenario({ seed: 5, act: 2, tier: 2, vigils: ['v1'], chapter: 8 });
    recordFallen(s, s.colonists[0]!, 'shuttle', 10);
    expect(memorialRows(s)).toEqual([]);
    const row = defenseRows(s).find((r) => r.id === 'memorial')!;
    expect(row.action).toEqual({ kind: 'none' });
    expect(row.detail).toBe(t('ui.ship.memorial_none'));
  });

  it('formats the date in a given time zone', () => {
    expect(formatDate(0, 'en', 'UTC')).toBe('Jan 1');
  });

  it('opens from the Ship status sheet and the Chapel sheet', () => {
    const { s, chapel } = withChapel(3);
    const row = defenseRows(s).find((r) => r.id === 'memorial')!;
    expect(row.action).toEqual({ kind: 'memorial' });
    expect(row.tag).toBe(t('ui.ship.fallen_count', { n: 3 }));
    const host = {
      state: s,
      dispatch: () => null,
      setMode: () => undefined,
      select: () => undefined,
      openMemorial: () => undefined,
    } as unknown as ColonyUiHost;
    const act = roomPanelActions(host, chapel.id).find((a) => a.id === 'memorial')!;
    expect(act.enabled).toBe(true);
    expect(act.vars).toEqual({ n: 3 });
    const sheet = roomSheetRows(s, chapel.id, s.minute)!;
    expect(sheet.find((r) => r.text === t('ui.ship.memorial_lost'))!.value).toBe('3');
  });
});

describe('tapping the wall', () => {
  it('hits inside the wall rectangle of a Chapel and nowhere else', () => {
    const { chapel } = withChapel(0);
    const r = roomRect(chapel);
    const ox = r.x;
    const oy = r.y - ROOM_PAD_TOP;
    const mid = { x: ox + MEMORIAL_WALL.x + MEMORIAL_WALL.w / 2, y: oy + MEMORIAL_WALL.y + 10 };
    expect(wallHit(chapel, mid.x, mid.y)).toBe(true);
    expect(wallHit(chapel, ox + 5, oy + 5)).toBe(false);
    expect(wallHit({ ...chapel, type: 'quarters' }, mid.x, mid.y)).toBe(false);
  });
});
