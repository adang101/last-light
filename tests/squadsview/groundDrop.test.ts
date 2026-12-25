import { describe, expect, it } from 'vitest';
import { START_REGION } from '../../src/data/eden/regions';
import { missionKindsFor, hexOfKey } from '../../src/game/eden/hexSheet';
import { hexSheetModel } from '../../src/game/eden/hexSheet';
import { strikeLines } from '../../src/game/aegis/strikeText';
import { defenseCrew, dropDefenseSheet, readyCinders } from '../../src/game/ground/groundModel';
import {
  briefingModel,
  dropDraft,
  dropGate,
  squadCandidates,
} from '../../src/game/squads/briefingModel';
import { t } from '../../src/i18n';
import { applyAction } from '../../src/shared/colony/actions';
import { mission, target } from '../missions/helpers';
import { strike } from '../aegisview/helpers';
import { makeCinders, put, warColony } from '../ground/helpers';

/** A war colony with a Drop Bay and a team of four Cinders, and a gather target. */
function bay() {
  const { s, ids } = warColony();
  put(s, 'drop_bay', 2);
  makeCinders(s, ids.slice(0, 4));
  const hex = target(s, 2, 0, 'flats');
  return { s, ids: ids.slice(0, 4), hex, spare: ids[4]! };
}

describe('the drop from a hex', () => {
  it('offers Drop Cinders on a hex a mission could take, and not without a Drop Bay or in Act I', () => {
    const { s, hex } = bay();
    const sheet = hexSheetModel(s, hex, s.minute)!;
    const a = sheet.actions.find((x) => x.id === 'drop_here')!;
    expect(a).toBeDefined();
    expect(a.enabled).toBe(true);
    expect(a.command).toMatchObject({ kind: 'brief', drop: true });
    s.rooms = s.rooms.filter((r) => r.type !== 'drop_bay');
    expect(hexSheetModel(s, hex, s.minute)!.actions.some((x) => x.id === 'drop_here')).toBe(false);
    const act1 = bay();
    act1.s.aegis.act = 1;
    act1.s.campaign.act = 1;
    expect(
      hexSheetModel(act1.s, act1.hex, act1.s.minute)!.actions.some((x) => x.id === 'drop_here'),
    ).toBe(false);
  });

  it("refuses under an active Vigil with the rule's reason, and with fewer than four ready Cinders", () => {
    const { s, hex } = bay();
    const kind = missionKindsFor(s, hexOfKey(s, hex)!, hex)[0]!;
    expect(dropGate(s, kind, hex, s.minute).enabled).toBe(true);
    s.vault.vigils.push({ id: 'vg', region: START_REGION, active: true, nextPass: 0 });
    const g = dropGate(s, kind, hex, s.minute);
    expect(g.enabled).toBe(false);
    expect(g.reasonKey).toBe('colony.error.support_vigil');
    const b = briefingModel(s, kind, hex, dropDraft(s, s.minute), s.minute)!;
    expect(b.launch.enabled).toBe(false);
    expect(b.sheet.rows.some((r) => r.text === t('colony.error.support_vigil'))).toBe(true);
    s.vault.vigils[0]!.active = false;
    // one Cinder short of a squad
    const rec = s.colonists.find((c) => c.soldier?.cinder === true)!;
    rec.soldier!.cinder = false;
    expect(dropGate(s, kind, hex, s.minute).reasonKey).toBe('ui.ground.reason.few_cinders');
  });

  it('the drop briefing is a Cinders-only squad, 15 minutes out, and launches a drop mission', () => {
    const { s, ids, hex, spare } = bay();
    const kind = 'gather' as const;
    const d = dropDraft(s, s.minute);
    expect(d.drop).toBe(true);
    expect(d.soldierIds.slice().sort()).toEqual(ids.slice().sort());
    expect(squadCandidates(s, s.minute, true).map((c) => c.id)).not.toContain(spare);
    const b = briefingModel(s, kind, hex, d, s.minute)!;
    expect(b.outMinutes).toBe(15);
    expect(b.launch.enabled).toBe(true);
    expect(b.sheet.rows[0]!.text).toBe(
      t('ui.ground.drop.title', {
        kind: t('mission.kind.gather'),
        place: b.sheet.rows[0]!.text.split(' at ')[1]!,
      }),
    );
    expect(b.sheet.actions.find((a) => a.id === 'launch')!.labelKey).toBe('ui.ground.action.drop');
    const go = b.sheet.actions.find((a) => a.id === 'launch')!;
    expect(go.command.kind).toBe('dispatch');
    if (go.command.kind !== 'dispatch') return;
    const r = applyAction(s, go.command.action, s.minute);
    if (!r.ok) throw new Error(r.error);
    expect(mission(r.state).drop).toBe(true);
    expect(r.state.ground.drops).toHaveLength(1);
  });
});

describe("the drop on a counterattack's warning", () => {
  function warned() {
    const { s, ids, hex } = bay();
    const atk = strike(s, hex);
    return { s, ids, atk };
  }

  it('the strip offers Drop Cinders on a warning when a Drop Bay stands', () => {
    const { s, atk } = warned();
    const line = strikeLines(s, s.minute * 60_000).find((l) => l.attackId === atk.id)!;
    const a = line.actions.find((x) => x.id === 'drop')!;
    expect(a).toBeDefined();
    expect(a.enabled).toBe(true);
    // under a Vigil it is refused with the reason
    s.vault.vigils.push({ id: 'vg', region: START_REGION, active: true, nextPass: 0 });
    const refused = strikeLines(s, s.minute * 60_000)
      .find((l) => l.attackId === atk.id)!
      .actions.find((x) => x.id === 'drop')!;
    expect(refused.enabled).toBe(false);
    expect(refused.reasonKey).toBe('colony.error.support_vigil');
  });

  it('shows no drop in Act I', () => {
    const { s, atk } = warned();
    s.aegis.act = 1;
    s.campaign.act = 1;
    const line = strikeLines(s, s.minute * 60_000).find((l) => l.attackId === atk.id)!;
    expect(line.actions.some((x) => x.id === 'drop')).toBe(false);
  });

  it('the drop sheet names the team, shows the strength it adds, and dispatches dropToDefend', () => {
    const { s, ids, atk } = warned();
    expect(readyCinders(s, s.minute)).toHaveLength(4);
    const crew = defenseCrew(s, s.minute);
    expect(crew.slice().sort()).toEqual(ids.slice().sort());
    const sheet = dropDefenseSheet(s, { attackId: atk.id, soldierIds: crew }, s.minute)!;
    expect(sheet.rows[0]!.kind).toBe('title');
    expect(sheet.rows.some((r) => r.text === t('ui.ground.drop.adds'))).toBe(true);
    const drop = sheet.actions.find((a) => a.id === 'drop')!;
    expect(drop.enabled).toBe(true);
    if (drop.command.kind !== 'dispatch') throw new Error('dispatch expected');
    const before = atk.garrison ?? 0;
    const r = applyAction(s, drop.command.action, s.minute);
    if (!r.ok) throw new Error(r.error);
    expect(r.state.aegis.attacks.find((a) => a.id === atk.id)!.garrison).toBeGreaterThan(before);
    // already dropped: the sheet offers nothing more
    expect(
      dropDefenseSheet(
        r.state,
        { attackId: atk.id, soldierIds: crew },
        r.state.minute,
      )!.actions.find((a) => a.id === 'drop')!.enabled,
    ).toBe(false);
  });

  it('the drop sheet refuses under a Vigil with its reason, and with nobody named', () => {
    const { s, atk } = warned();
    s.vault.vigils.push({ id: 'vg', region: START_REGION, active: true, nextPass: 0 });
    const sheet = dropDefenseSheet(
      s,
      { attackId: atk.id, soldierIds: defenseCrew(s, s.minute) },
      s.minute,
    )!;
    const drop = sheet.actions.find((a) => a.id === 'drop')!;
    expect(drop.enabled).toBe(false);
    expect(drop.reasonKey).toBe('colony.error.support_vigil');
    expect(
      sheet.rows.some((r) => r.kind === 'warn' && r.text === t('colony.error.support_vigil')),
    ).toBe(true);
    const none = dropDefenseSheet(s, { attackId: atk.id, soldierIds: [] }, s.minute)!;
    expect(none.actions.find((a) => a.id === 'drop')!.reasonKey).toBe('ui.ground.reason.no_team');
    expect(dropDefenseSheet(s, { attackId: 'gone', soldierIds: [] }, s.minute)).toBeNull();
  });
});
