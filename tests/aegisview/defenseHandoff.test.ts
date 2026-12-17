/**
 * A hand-played defense rides the mission battle's handoff: the spec, opening, the report queue (keyed by the attack's
 * id) and the debrief, so a counterattack is fought, reported and filed exactly like a squad's battle.
 */
import { describe, expect, it } from 'vitest';
import { defenseMinMinutes } from '../../src/shared/aegis';
import { DEFENSE_XP } from '../../src/data/aegis/balance';
import { afterActionModel } from '../../src/game/battle/afterAction';
import {
  battleResultFrom,
  buildMissionBattle,
  buildMissionMap,
  debriefOf,
} from '../../src/game/battle/missionBattle';
import {
  fileDueReport,
  prepareMission,
  queueReport,
  readPending,
  specOf,
} from '../../src/game/battle/missionHandoff';
import type { MissionHost } from '../../src/game/battle/missionHandoff';
import { t } from '../../src/i18n';
import { applyAction } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import { stepTo } from '../eden/helpers';
import { garrisoned, must, strike } from './helpers';

const store = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

/** A defense at contact: soldiers stationed, an attack that has landed. */
function landed(): { s: ColonyState; id: string; ids: string[] } {
  const { s: base, ids, base: st, hex } = garrisoned();
  let s = must(base, { type: 'station', settlementId: st, soldierIds: ids.slice(0, 3) });
  const a = strike(s, hex, {
    status: 'awaiting_battle',
    contactAt: s.minute,
    soldierIds: ids.slice(0, 3),
    garrisonSize: 4,
    choice: 'defend',
  });
  s = { ...s };
  return { s, id: a.id, ids: ids.slice(0, 3) };
}

const floor = (c: ColonyState): number => defenseMinMinutes(c.aegis.attacks[0]?.garrisonSize ?? 0);

describe('the defense spec', () => {
  it('is the rules spec in the battle handoff shape: Defense kind, the force as pods, the stationed squad', () => {
    const { s, id, ids } = landed();
    const spec = specOf(s, id)!;
    expect(spec.kind).toBe('defense');
    expect(spec.missionId).toBe(id);
    expect(spec.squad.map((x) => x.id)).toEqual(ids);
    expect(spec.pods.length).toBeGreaterThan(0);
    expect(spec.marks).toEqual({ objective: false, podCount: true, podDetail: false });
    expect(spec.defense).toEqual({ turrets: 0, walls: 0 });
    expect(buildMissionMap(spec).pods.length).toBeGreaterThan(0);
    expect(buildMissionBattle(spec, {}).units.some((u) => u.team === 'player')).toBe(true);
  });

  it('is still there once opened (a battle left and resumed) and gone for any other attack state', () => {
    const { s, id } = landed();
    const open = must(s, { type: 'openBattle', missionId: id });
    expect(open.aegis.attacks[0]!.status).toBe('in_battle');
    expect(specOf(open, id)!.battleSeed).toBe(specOf(s, id)!.battleSeed);
    expect(specOf(s, 'nope')).toBeNull();
    const warn = {
      ...s,
      aegis: {
        ...s.aegis,
        attacks: s.aegis.attacks.map((a) => ({ ...a, status: 'warning' as const })),
      },
    };
    expect(specOf(warn, id)).toBeNull();
  });
});

describe('opening, reporting and filing', () => {
  function hostOf(start: ColonyState) {
    let s = start;
    let seq = 0;
    let acked = 0;
    const host: MissionHost = {
      slot: 0,
      state: () => s,
      minute: () => s.minute,
      seq: () => seq,
      acked: () => acked,
      dispatch: (a) => {
        const r = applyAction(s, a, s.minute);
        s = r.state;
        if (r.ok) seq++;
        return r.ok ? null : (r.error as never);
      },
    };
    return {
      host,
      now: () => s,
      ack: () => (acked = seq),
      advance: (to: number) => (s = stepTo(s, to).state),
    };
  }

  it('opens the attack with openBattle and files the result once, by the attack id', () => {
    const { s, id } = landed();
    const h = hostOf(s);
    const prepared = prepareMission(h.host, id, t);
    if (!prepared.ok) throw new Error(prepared.error);
    expect(prepared.context.spec.kind).toBe('defense');
    expect(h.now().aegis.attacks[0]!.status).toBe('in_battle');
    const spec = prepared.context.spec;
    const battle = buildMissionBattle(spec, prepared.context.names);
    for (const u of battle.units) if (u.team === 'enemy') u.status = 'dead';
    battle.outcome = 'victory';
    const result = battleResultFrom(battle, spec, { [spec.squad[0]!.id]: 2 });
    const st = store();
    expect(queueReport(st, 0, { missionId: id, result, defense: true })).toBe(true);
    expect(queueReport(st, 0, { missionId: id, result, defense: true })).toBe(false);
    expect(readPending(st, 0)!.defense).toBe(true);
    // before the floor the colony holds it; sent but not acknowledged
    expect(fileDueReport(h.host, st)).toBe('sent');
    expect(h.now().aegis.attacks[0]!.pendingResult).toBeDefined();
    expect(fileDueReport(h.host, st)).toBe('waiting');
    h.ack();
    expect(fileDueReport(h.host, st)).toBe('filed');
    expect(readPending(st, 0)).toBeNull();
    // past the floor the rules apply it and the attack is resolved
    h.advance(h.now().minute + floor(h.now()));
    const events = h.now().aegis.attacks;
    expect(events).toHaveLength(0);
  });

  it('files a result the colony already applied (the attack left the list) as filed, after the acknowledgement', () => {
    const { s, id } = landed();
    const h = hostOf(s);
    const prepared = prepareMission(h.host, id, t);
    if (!prepared.ok) throw new Error(prepared.error);
    h.advance(h.now().minute + floor(h.now()));
    const spec = prepared.context.spec;
    const battle = buildMissionBattle(spec, prepared.context.names);
    for (const u of battle.units) if (u.team === 'enemy') u.status = 'dead';
    battle.outcome = 'victory';
    const result = battleResultFrom(battle, spec, {});
    const st = store();
    queueReport(st, 0, { missionId: id, result, defense: true });
    expect(fileDueReport(h.host, st)).toBe('sent');
    expect(h.now().aegis.attacks).toHaveLength(0);
    h.ack();
    expect(fileDueReport(h.host, st)).toBe('filed');
  });

  it('drops a report for an attack that is gone before it was ever sent', () => {
    const { s, id } = landed();
    const h = hostOf({ ...s, aegis: { ...s.aegis, attacks: [] } });
    const st = store();
    const result = { battleSeed: 1, outcome: 'success' as const, soldiers: [] };
    queueReport(st, 0, { missionId: id, result, defense: true });
    expect(fileDueReport(h.host, st)).toBe('dropped');
  });

  it('a mission report for a missing mission is still dropped (the old rule)', () => {
    const { s } = landed();
    const h = hostOf(s);
    const st = store();
    queueReport(st, 0, {
      missionId: 'gone',
      result: { battleSeed: 1, outcome: 'success', soldiers: [] },
    });
    expect(fileDueReport(h.host, st)).toBe('dropped');
  });
});

describe('the defense debrief', () => {
  it('says how the counterattack ended and pays XP, with no loot', () => {
    const { s, id } = landed();
    const h = must(s, { type: 'openBattle', missionId: id });
    const spec = specOf(h, id)!;
    const names = Object.fromEntries(spec.squad.map((x) => [x.id, x.id]));
    const battle = buildMissionBattle(spec, names);
    for (const u of battle.units) if (u.team === 'enemy') u.status = 'dead';
    battle.outcome = 'victory';
    const won = battleResultFrom(battle, spec, { [spec.squad[0]!.id]: 2 });
    const d = debriefOf(h, spec, won, battle, names)!;
    expect(d.kind).toBe('defense');
    expect(d.defense).toEqual({ held: true });
    expect(d.loot).toEqual({});
    expect(d.soldiers[0]!.xp).toBe(DEFENSE_XP + 20);
    const model = afterActionModel(d, 0);
    expect(model.subtitle).toBe(t('mission.kind.defense'));
    expect(model.summary).toContain(t('battle.after.defense_held'));
    expect(model.summary.some((l) => l.includes(t('battle.after.loot_none')))).toBe(false);

    const lostBattle = buildMissionBattle(spec, names);
    for (const u of lostBattle.units) if (u.team === 'player') u.status = 'dead';
    lostBattle.outcome = 'defeat';
    const lost = battleResultFrom(lostBattle, spec, {});
    const dl = debriefOf(h, spec, lost, lostBattle, names)!;
    expect(dl.defense).toEqual({ held: false });
    expect(afterActionModel(dl, 0).summary).toContain(t('battle.after.defense_lost'));
    expect(
      debriefOf({ ...h, aegis: { ...h.aegis, attacks: [] } }, spec, won, battle, names),
    ).toBeNull();
  });
});
