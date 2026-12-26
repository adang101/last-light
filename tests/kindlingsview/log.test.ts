/** The Kindling log tab of the Ship status sheet (M4j): header, one line per Kindling, the shuttle pilot and the free wake. */
import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/shared/colony/actions';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { SHIP_TABS, kindlingRows, shipRows, shipTabList } from '../../src/game/colony/shipModel';
import { kindlingLog } from '../../src/shared/kindlings/log';
import { t } from '../../src/i18n';
import { storyColony, kindling } from '../kindlings/helpers';

const story = (): ColonyState => storyColony(7);
const rowIds = (s: ColonyState): string[] => kindlingRows(s).map((r) => r.id);

describe('the Kindling log tab', () => {
  it('is a tab of the Ship status sheet, with a label', () => {
    expect(SHIP_TABS).toContain('kindlings');
    const tab = shipTabList().find((x) => x.id === 'kindlings')!;
    expect(t(tab.labelKey)).not.toBe(tab.labelKey);
    expect(shipRows(story(), 'kindlings')).toEqual(kindlingRows(story()));
  });

  it('starts with "Home: n of 4,800 and officers m of 64" and the swarm study', () => {
    const rows = kindlingRows(story());
    expect(rows[0]!.id).toBe('kindling:home');
    const log = kindlingLog(story());
    expect(rows[0]!.label).toBe(`Home: ${log.home} of 4,800 · officers ${log.officersHome} of 64`);
    expect(rows[0]!.detail).toBe(t('ui.kindling.swarm', { points: 0 }));
  });

  it('has one line for each of the sixteen Kindlings: number, name and state', () => {
    const s = story();
    const lines = kindlingRows(s).filter((r) => /^kindling:K-/.test(r.id));
    expect(lines).toHaveLength(16);
    const first = lines[0]!;
    expect(first.label).toBe(`K-01 ${t('kindling.name.1')}`);
    const k = kindling(s, 1);
    expect(first.detail).toContain(t(`kindling.status.${k.status}`));
    expect(first.action).toEqual({ kind: 'none' });
  });

  it('names the pilot and the region on every line, and shows a Heard or Located wreck on the board', () => {
    const s = story();
    const k = kindling(s, 4);
    const pilot = k.officers.find((o) => o.role === 'pilot')!;
    const name = t('ui.ship.fallen_name', { given: t(pilot.givenKey), family: t(pilot.familyKey) });
    const plain = kindlingRows(s).find((r) => r.id === `kindling:${k.id}`)!;
    expect(plain.detail).toContain(t(`kindling.place.${k.place}`));
    expect(plain.detail).toContain(name);
    // Located: the row shows it on the board, and a second row launches the recovery (opening the briefing)
    k.status = 'located';
    k.hex = k.hex ?? '3,3';
    const located = kindlingRows(s);
    expect(located.find((r) => r.id === `kindling:${k.id}`)!.action).toEqual({
      kind: 'board',
      hex: k.hex,
    });
    expect(located.find((r) => r.id === `kindling-launch:${k.id}`)!.action).toEqual({
      kind: 'recover',
      hex: k.hex,
    });
    // Heard: shows the beacon fix; nothing to launch yet
    k.status = 'heard';
    k.fix = '2,2';
    const heard = kindlingRows(s);
    expect(heard.find((r) => r.id === `kindling:${k.id}`)!.action).toEqual({
      kind: 'board',
      hex: '2,2',
    });
    expect(heard.some((r) => r.id === `kindling-launch:${k.id}`)).toBe(false);
  });

  it('counts survivors home on a recovered Kindling and marks the lost', () => {
    const s = story();
    const k = kindling(s, 3);
    k.status = 'recovered';
    const line = kindlingRows(s).find((r) => r.id === `kindling:${k.id}`)!;
    expect(line.detail).toContain(t('kindling.status.recovered'));
    const k2 = kindling(s, 5);
    k2.status = 'lost';
    expect(kindlingRows(s).find((r) => r.id === `kindling:${k2.id}`)!.tagWarn).toBe(true);
  });

  it('shows nothing in a sandbox colony, which has no wing', () => {
    const s = story();
    s.kindlings.wing = [];
    expect(kindlingRows(s)).toEqual([]);
  });
});

describe('the shuttle pilot and the free wake', () => {
  const withPilot = (s: ColonyState) => {
    const c = s.colonists.find(
      (x) => x.settlementId === null && !x.soldier && !s.eden.shuttle.down.includes(x.id),
    )!;
    c.kindling = { id: 'K-01', role: 'pilot', rating: 2 };
    delete c.injuredUntil; // a pilot who can take the stick is a well one
    return c;
  };

  it('lists a recovered pilot who can take the stick, and posts them with one tap', () => {
    const s = story();
    const p = withPilot(s);
    expect(rowIds(s)).toContain(`kindling:pick:${p.id}`);
    const row = kindlingRows(s).find((r) => r.id === `kindling:pick:${p.id}`)!;
    expect(row.action).toEqual({
      kind: 'dispatch',
      action: { type: 'assignPilot', colonistId: p.id },
    });
    const r = applyAction(
      cloneState(s),
      (row.action as unknown as { action: ColonyAction }).action,
      s.minute,
    );
    expect(r.ok).toBe(true);
    const after = (r as { state: ColonyState }).state;
    expect(after.eden.shuttle.pilot).toBe(p.id);
    // now the pilot is at the stick: the row stands them down, and they are no longer offered
    const rows = kindlingRows(after);
    expect(rows.find((x) => x.id === 'kindling:pilot')!.action).toEqual({
      kind: 'dispatch',
      action: { type: 'assignPilot', colonistId: null },
    });
    expect(rows.some((x) => x.id === `kindling:pick:${p.id}`)).toBe(false);
    const cleared = applyAction(after, { type: 'assignPilot', colonistId: null }, after.minute);
    expect(cleared.ok).toBe(true);
    expect((cleared as { state: ColonyState }).state.eden.shuttle.pilot).toBeNull();
  });

  it('offers no one who is not a Kindling pilot', () => {
    expect(rowIds(story()).filter((id) => id.startsWith('kindling:pick:'))).toEqual([]);
  });

  it('shows the free wake as unavailable until one is banked, and spends it when there is one', () => {
    const s = story();
    const none = kindlingRows(s).find((r) => r.id === 'kindling:wake')!;
    expect(none.dim).toBe(true);
    expect(none.tag).toBe(t('ui.kindling.wake_tag_none'));
    s.kindlings.asleep = 120; // two wakes' worth (one per 50 survivors home)
    const some = kindlingRows(s).find((r) => r.id === 'kindling:wake')!;
    expect(some.tag).toBe(t('ui.kindling.wake_tag', { n: 2 }));
    expect(some.action).toEqual({ kind: 'dispatch', action: { type: 'freeWake' } });
  });
});
