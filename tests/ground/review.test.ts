/**
 * The M4e code review's findings, each held by a test: the forces a battle must seat, what Extraction gives up, what
 * cannot be rerolled, who comes out of a held crew's pen, and what Take Command does with support already called.
 */
import { describe, expect, it } from 'vitest';
import { DEFENSE_DROP_MAX, MEDEVAC_ALLOYS } from '../../src/data/ground/balance';
import { START_REGION } from '../../src/data/eden/regions';
import { VEHICLE_COST } from '../../src/data/gear/items';
import { BIOME_BY_TERRAIN } from '../../src/data/missions/garrison';
import { beginWarning } from '../../src/shared/aegis/counterattack';
import { hexGarrison } from '../../src/shared/aegis/garrison';
import { applyAction } from '../../src/shared/colony/actions';
import { isAboard } from '../../src/shared/colony/colonists';
import { migrateColony } from '../../src/shared/colony/migrate';
import { parseSyncRequest } from '../../src/shared/colony/sync';
import type { Attack, ColonyAction, ColonyState } from '../../src/shared/colony/types';
import { eventOpen, eventShowAt } from '../../src/shared/ground/midMission';
import { rollKey } from '../../src/shared/ground/effects';
import { MODIFIERS_FOR } from '../../src/data/missions/modifiers';
import { previewModifiers } from '../../src/game/ground/groundModel';
import { missionBattleSpec } from '../../src/shared/missions/battle';
import { silentNoticeChance } from '../../src/shared/signal/spikes';
import { defenseSpecOf } from '../../src/game/battle/missionHandoff';
import {
  battleResultFrom,
  buildMissionBattle,
  buildMissionMap,
} from '../../src/game/battle/missionBattle';
import { eventText } from '../../src/game/colony/colonyText';
import { reportModel } from '../../src/game/colony/reportText';
import { afterAction } from '../../src/game/squads/afterAction';
import { missionSheetModel } from '../../src/game/squads/missionSheet';
import { buildColonyReport } from '../../src/shared/colony/report';
import { t } from '../../src/i18n';
import { getReachableTiles } from '../../src/shared/battle/movement';
import type { BattleState } from '../../src/shared/battle';
import type { BattleSpec } from '../../src/shared/missions';
import { playBotBattle } from '../battle/bot';
import { kindling } from '../kindlings/helpers';
import { launch, mission, soldier, stepTo, target } from '../missions/helpers';
import { nextEvent, nextRolls } from './forcing';
import { crew, makeCinders, put, stepOnline, warColony } from './helpers';

const act = (s: ColonyState, a: ColonyAction) => {
  const r = applyAction(s, a, s.minute);
  if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
  return r.state;
};
const errorOf = (s: ColonyState, a: ColonyAction) => {
  const r = applyAction(s, a, s.minute);
  return r.ok ? null : r.error;
};
const alive = (ids: readonly string[]) =>
  ids.map((id) => ({ id, hp: 8, maxHp: 8, wounded: false, dead: false, kills: 0 }));

/** Extra soldiers cloned from `like`, out of the idle colonists. */
function recruit(s: ColonyState, like: string, n: number): string[] {
  const idle = s.colonists
    .filter((c) => !c.soldier && c.settlementId === null && c.roomId === null)
    .slice(0, n);
  for (const c of idle) c.soldier = { ...structuredClone(soldier(s, like)) };
  expect(idle).toHaveLength(n);
  return idle.map((c) => c.id);
}

const parses = (action: ColonyAction) =>
  parseSyncRequest({
    slot: 1,
    op: 'actions',
    baseSeq: 0,
    actions: [{ seq: 1, minute: 10, action }],
  });

/** Five soldiers stationed at the base, five Cinders aboard, and a warning on the base hex. */
function warned() {
  const { s, ids } = warColony();
  put(s, 'drop_bay', 1);
  const cinders = recruit(s, ids[0]!, DEFENSE_DROP_MAX);
  makeCinders(s, cinders);
  const base = s.eden.settlements[0]!.id;
  for (const id of ids) {
    soldier(s, id).stationedAt = base;
    soldier(s, id).arrivesAt = 0;
  }
  const attack: Attack = {
    id: 'a99',
    status: 'waiting',
    tier: 1,
    hex: null,
    dueAt: s.minute,
    landAt: s.minute,
    choice: 'none',
    soldierIds: [],
    garrison: 0,
    garrisonSize: 3,
    battleSeed: 5,
    contactAt: null,
    openedAt: null,
  };
  s.aegis.attacks.push(attack);
  s.aegis.lastSeen = s.minute;
  beginWarning(s, attack, '0,0', s.minute, []);
  return { s, ids, cinders };
}

const attackOf = (s: ColonyState) => s.aegis.attacks.find((a) => a.id === 'a99')!;

/** The soldiers who start with no legal move at all. */
const boxedIn = (b: BattleState) =>
  b.units
    .filter((u) => u.team === 'player' && u.classId !== null)
    .filter((u) => getReachableTiles(b, u.id, 1).length === 0)
    .map((u) => u.id);

describe('nine and ten soldiers', () => {
  const squad = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `s${i}`,
      classId: 'rifleman' as const,
      rank: 'private' as const,
      weaponMark: 1,
      armorMark: 1,
      wounded: false,
    }));
  const KINDS = [
    ['defense', 'eliminate'],
    ['assault', 'eliminate'],
    ['sabotage', 'sabotage'],
    ['capture', 'capture_node'],
  ] as const;

  it('every one has a move, on every biome and mission kind, on foot or dropped', () => {
    const bad: string[] = [];
    for (const [kind, missionType] of KINDS)
      for (const biome of new Set(Object.values(BIOME_BY_TERRAIN)))
        for (const n of [9, 10])
          for (const way of ['foot', 'turrets', 'drop'] as const) {
            if (way === 'drop' && kind === 'defense') continue;
            const spec: BattleSpec = {
              missionId: 'm1',
              kind,
              biome,
              missionType,
              battleSeed: 977 * n,
              mapSize: { width: 56, height: 56 },
              pods: [['warden', 'mote'], ['mote', 'mote'], ['sentry']],
              intel: 'none',
              marks: { objective: false, podCount: false, podDetail: false },
              squad: squad(n),
              supportId: way === 'turrets' ? 'turret_kit' : null,
              bonuses: { aim: 0, will: 0, hackTurns: 2 },
              ...(way === 'drop' ? { drop: true } : {}),
              ...(kind === 'defense' ? { defense: { turrets: 1, walls: 1 } } : {}),
            };
            const b = buildMissionBattle(spec, {});
            const stuck = boxedIn(b);
            if (stuck.length > 0) bad.push(`${kind} ${biome} ${n} ${way}: ${stuck.join(',')}`);
            const at = b.units
              .filter((u) => u.status !== 'dead')
              .map((u) => `${u.pos.x},${u.pos.y}`);
            expect(new Set(at).size).toBe(at.length);
          }
    expect(bad).toEqual([]);
  }, 60_000);
});

describe('a garrison with a full drop team', () => {
  it('builds, is played to the end, and its report is taken', () => {
    const { s, ids, cinders } = warned();
    let t = act(s, { type: 'dropToDefend', attackId: 'a99', soldierIds: cinders });
    t = act(t, { type: 'respond', attackId: 'a99', response: 'defend' });
    t = stepOnline(t, attackOf(t).landAt).state;
    const spec = defenseSpecOf(t, 'a99')!;
    expect(spec.squad).toHaveLength(ids.length + cinders.length);
    expect(spec.cinders).toEqual(cinders); // carried across to the battle's own spec
    const map = buildMissionMap(spec);
    expect(new Set(map.soldierSpawns.map((p) => `${p.x},${p.y}`)).size).toBeGreaterThanOrEqual(10);
    const battle = buildMissionBattle(spec, {});
    expect(battle.units.filter((u) => u.cinder)).toHaveLength(cinders.length);
    expect(boxedIn(battle)).toEqual([]);
    const end = playBotBattle(battle).state;
    const result = battleResultFrom(end, spec, {});
    const report: ColonyAction = { type: 'reportBattle', missionId: 'a99', result };
    expect(() => parses(report)).not.toThrow();
    t = act(t, { type: 'openBattle', missionId: 'a99' });
    t = stepOnline(t, t.minute + 25).state;
    expect(errorOf(t, report)).toBeNull();
  }, 60_000);

  it('sync takes ten soldiers in a report and no more', () => {
    const report = (n: number): ColonyAction => ({
      type: 'reportBattle',
      missionId: 'a99',
      result: {
        battleSeed: 5,
        outcome: 'success',
        soldiers: alive(Array.from({ length: n }, (_, i) => `c${i}`)),
      },
    });
    expect(() => parses(report(6))).not.toThrow();
    expect(() => parses(report(10))).not.toThrow();
    expect(() => parses(report(11))).toThrow();
  });

  it('a warning with no saved garrison counts the one standing there, not the drop alone', () => {
    const { s, cinders } = warned();
    const standing = hexGarrison(s, '0,0', s.minute).total;
    expect(standing).toBeGreaterThan(0);
    delete attackOf(s).garrison;
    const bare = structuredClone(s);
    const t = act(s, { type: 'dropToDefend', attackId: 'a99', soldierIds: cinders });
    const saved = structuredClone(bare);
    attackOf(saved).garrison = standing;
    const u = act(saved, { type: 'dropToDefend', attackId: 'a99', soldierIds: cinders });
    expect(attackOf(t).garrison).toBe(attackOf(u).garrison);
  });

  it('the dropped Cinders come home by shuttle, then rest; they are not free at once', () => {
    const { s, cinders } = warned();
    let t = act(s, { type: 'dropToDefend', attackId: 'a99', soldierIds: cinders });
    t = act(t, { type: 'respond', attackId: 'a99', response: 'auto' });
    const id = cinders[0]!;
    const away = t.colonists.find((c) => c.id === id)!;
    expect(away.soldier!.homeAt).toBeGreaterThan(t.minute);
    expect(isAboard(t, away)).toBe(false);
    expect(errorOf(t, { type: 'standDown', colonistId: id })).toBe('colony.error.mission_busy');
    const home = stepOnline(t, away.soldier!.homeAt!).state;
    const back = home.colonists.find((c) => c.id === id)!;
    expect(isAboard(home, back)).toBe(true);
    expect(back.soldier!.fatigueUntil).toBeGreaterThan(home.minute);
  }, 60_000);
});

/** An Auto gather on its way, with four of the squad. */
function sortie(extra: Parameters<typeof launch>[4] = {}, prepare?: (s: ColonyState) => void) {
  const { s, ids } = warColony();
  const hex = target(s, 2, 0, 'flats');
  prepare?.(s);
  const t = act(s, launch('gather', hex, ids.slice(0, 4), 'auto', extra));
  return { s: t, ids, hex };
}

describe('Extraction', () => {
  const extract = (s: ColonyState): ColonyAction => ({
    type: 'extractSquad',
    missionId: mission(s).id,
  });

  it('works while the squad is out or waiting, never once a battle is open, filed or over', () => {
    const { s } = sortie();
    expect(errorOf(s, extract(s))).toBeNull(); // outbound
    const working = stepOnline(s, mission(s).arriveAt).state;
    expect(mission(working).status).toBe('working');
    expect(errorOf(working, extract(working))).toBeNull();

    const w = warColony();
    const hex = target(w.s, 2, 0, 'canyon', 'stronghold');
    const sent = act(w.s, launch('assault', hex, w.ids.slice(0, 4), 'manual'));
    const waiting = stepOnline(sent, mission(sent).arriveAt).state;
    expect(errorOf(waiting, extract(waiting))).toBeNull();
    let open = act(waiting, { type: 'openBattle', missionId: mission(waiting).id });
    expect(errorOf(open, extract(open))).toBe('colony.error.extract_late');
    // a result filed before the floor: the dead stay dead
    const dead = w.ids
      .slice(0, 4)
      .map((id) => ({ id, hp: 0, maxHp: 8, wounded: false, dead: true, kills: 0 }));
    open = act(open, {
      type: 'reportBattle',
      missionId: mission(open).id,
      result: { battleSeed: mission(open).battleSeed, outcome: 'failure', soldiers: dead },
    });
    expect(mission(open).pendingResult).toBeDefined();
    expect(errorOf(open, extract(open))).toBe('colony.error.extract_late');
    const after = stepOnline(open, open.minute + 10).state;
    expect(mission(after).status).toBe('returning');
    expect(errorOf(after, extract(after))).toBe('colony.error.extract_late');
  }, 60_000);

  it('gives up the XP, the loot and the pods on the way, and the unit is not damaged', () => {
    const { s } = sortie({ supportId: 'mule' }, (c) => {
      put(c, 'hangar', 1);
      c.military.armory['mule@1'] = 1;
      (c.kindlings.emberPods as unknown[]) = [
        {
          id: 'px',
          hex: '2,0',
          found: true,
          home: false,
          people: 20,
          load: null,
          specialist: null,
        },
      ];
    });
    const xp = mission(s).soldierIds.map((id) => soldier(s, id).xp);
    const out = act(s, extract(s));
    const home = stepTo(out, mission(out).returnAt!);
    expect(mission(out).soldierIds.map((id) => soldier(home.state, id).xp)).toEqual(xp);
    expect(home.events.some((e) => e.type === 'pods_home')).toBe(false);
    expect(home.state.ground.repair).toEqual([]);
    expect(home.state.military.armory['mule@1']).toBe(1);
  }, 60_000);

  it('is told as pulling out, on either mode, never as a defeat or a battle', () => {
    for (const mode of ['auto', 'manual'] as const) {
      const { s, ids } = warColony();
      const hex = target(s, 2, 0, 'canyon', 'stronghold');
      let st = act(s, launch('assault', hex, ids.slice(0, 4), mode));
      if (mode === 'manual') st = stepTo(st, mission(st).arriveAt).state;
      const done = applyAction(st, { type: 'extractSquad', missionId: mission(st).id }, st.minute);
      if (!done.ok) throw new Error(done.error);
      const event = done.events.find((e) => e.type === 'mission_resolved')!;
      if (event.type !== 'mission_resolved') throw new Error('unreachable');
      expect(event.extracted).toBe(true);
      expect(mission(done.state).result?.extracted).toBe(true);
      const after = afterAction(done.state, st, event)!;
      const sheet = missionSheetModel(
        done.state,
        event.missionId,
        { nowMs: done.state.minute * 60_000, resultPending: false },
        done.state.minute,
      )!;
      const back = stepTo(done.state, mission(done.state).returnAt!);
      const home = back.events.find((e) => e.type === 'mission_returned')!;
      const report = reportModel(
        buildColonyReport(st, back.state, [...done.events, ...back.events]),
        { colonists: back.state.colonists, eden: back.state.eden, rooms: back.state.rooms },
      );
      const said = [
        after.toast,
        ...after.rows.map((r) => `${r.text} ${r.value ?? ''}`),
        ...sheet.rows.map((r) => `${r.text} ${r.value ?? ''}`),
        eventText(event, done.state),
        eventText(home, back.state),
        JSON.stringify(report),
      ];
      const all = said.join('\n');
      expect(after.tone).toBe('warn');
      expect(all).toContain(t('mission.outcome.extracted'));
      expect(all).toContain(t('colony.event.mission_returned_extracted'));
      expect(JSON.stringify(report)).toContain('pulled out on your order');
      expect(all).not.toContain(t('mission.outcome.failure'));
      expect(all).not.toContain(t('ui.squads.after.how_hand'));
      expect(all).not.toContain(t('ui.squads.mission.sub_manual', { status: '' }).split('.')[0]!);
      expect(all).not.toContain(t('ui.squads.result.xp_value', { each: 0 }));
    }
  }, 60_000);

  it('settles an open decision and leaves no banner', () => {
    const { s } = sortie({}, (c) => nextEvent(c, 'gather', '2,0', true));
    const shown = stepOnline(s, eventShowAt(s, mission(s))).state;
    expect(eventOpen(mission(shown))).toBe(true);
    const out = act(shown, extract(shown));
    expect(mission(out).event!.done).toBeDefined();
    expect(eventOpen(mission(out))).toBe(false);
  });

  it('a returning mission never shows an open event', () => {
    const { s } = sortie({}, (c) => nextEvent(c, 'gather', '2,0', true));
    const m = { ...mission(s), status: 'returning' as const };
    m.event = { ...m.event!, shownAt: 1 };
    expect(eventOpen(m)).toBe(false);
  });
});

describe('the Weapons Deck keeps its Charge', () => {
  it('through a brownout, damage, a wreck and an upgrade', () => {
    const { s } = warColony();
    const deck = put(s, 'weapons_deck', 2);
    crew(s, deck);
    s.ground.charge = 4;
    const after = (change: (c: ColonyState) => void) => {
      const c = structuredClone(s);
      change(c);
      return stepOnline(c, c.minute + 2).state.ground.charge;
    };
    const room = (c: ColonyState) => c.rooms.find((r) => r.id === deck.id)!;
    expect(after((c) => void (room(c).down = true))).toBe(4);
    expect(after((c) => c.rooms.forEach((r) => r.type === 'reactor' && (r.down = true)))).toBe(4);
    expect(
      after(
        (c) =>
          void (room(c).construction = { kind: 'upgrade', remaining: 100, builderId: 'nobody' }),
      ),
    ).toBe(4);
    expect(after((c) => void (c.rooms = c.rooms.filter((r) => r.id !== deck.id)))).toBe(0);
  });

  it('refuses a strike under an active Vigil', () => {
    const { s } = sortie({}, (c) => {
      crew(c, put(c, 'weapons_deck', 1));
      c.ground.charge = 2;
      nextRolls(c, 'gather', '2,0', { none: 'storm' });
    });
    s.vault.vigils.push({ id: 'vg', region: START_REGION, active: true, nextPass: 9e9 } as never);
    expect(errorOf(s, { type: 'callSupport', missionId: mission(s).id, option: 'orbital' })).toBe(
      'colony.error.support_vigil',
    );
  });
});

describe('what a hex rolls cannot be rerolled', () => {
  const rolls = (s: ColonyState, hex: string, ids: string[]) => {
    const t = act(s, launch('gather', hex, ids, 'auto'));
    const m = mission(t);
    return { t, roll: [m.modifiers, m.battleSeed, m.event?.kind] };
  };

  it('not by spending ids, nor by launching and extracting; a mission carried through moves it on', () => {
    const { s, ids } = warColony();
    const squad = ids.slice(0, 4);
    const hex = target(s, 2, 0, 'flats');
    const first = rolls(s, hex, squad);
    const spent = structuredClone(s);
    spent.nextId += 17;
    expect(rolls(spent, hex, squad).roll).toEqual(first.roll);
    // launch, extract, come home, launch again
    let t = act(first.t, { type: 'extractSquad', missionId: mission(first.t).id });
    t = stepTo(t, mission(t).returnAt!).state;
    for (const id of squad) soldier(t, id).fatigueUntil = 0;
    expect(t.ground.runs).toBeUndefined();
    expect(rolls(t, hex, squad).roll).toEqual(first.roll);
    // one carried through
    const done = stepTo(first.t, mission(first.t).completeAt! + 500).state;
    expect(done.ground.runs).toEqual({ [`${hex}:gather`]: 1 });
    for (const id of squad) soldier(done, id).fatigueUntil = 0;
    expect(rolls(done, hex, squad).roll[1]).not.toBe(first.roll[1]);
    expect(rollKey(done, 'gather', hex)).not.toBe(rollKey(s, 'gather', hex));
  }, 60_000);

  it('not by another kind of mission at the same hex either', () => {
    const { s, ids } = warColony();
    const squad = ids.slice(0, 4);
    const hex = target(s, 2, 0, 'canyon', 'stronghold');
    const before = [rollKey(s, 'assault', hex), previewModifiers(s, 'assault', hex)];
    let t = act(s, launch('scout', hex, squad, 'auto'));
    t = stepTo(t, mission(t).completeAt! + 500).state;
    expect([rollKey(t, 'assault', hex), previewModifiers(t, 'assault', hex)]).toEqual(before);
    expect(t.ground.runs).toEqual({ [`${hex}:scout`]: 1 });
  }, 60_000);

  it('a saved count survives a v10 load, and a bad one is dropped', () => {
    const { s } = warColony();
    const load = (runs: unknown) => {
      const raw = JSON.parse(JSON.stringify(s)) as { ground: { runs?: unknown } };
      raw.ground.runs = runs;
      return migrateColony(raw).ground.runs;
    };
    expect(load({ '2,0:scout': 3 })).toEqual({ '2,0:scout': 3 });
    const bad = { nonsense: 1, '1,0:gather': -2, '0,1:gather': 1.5, '0,1:dance': 1 };
    expect(load({ '2,0:scout': 3, ...bad })).toEqual({ '2,0:scout': 3 });
    // a count saved for the bare hex stands for every kind there; a newer count of one kind wins
    const old = load({ '2,0:scout': 4, '2,0': 3 })!;
    expect(old['2,0:scout']).toBe(4);
    expect(old['2,0:assault']).toBe(3);
    expect(Object.keys(old)).toHaveLength(Object.keys(MODIFIERS_FOR).length);
    expect(load('lots')).toBeUndefined();
    expect(migrateColony(JSON.stringify(s)).ground.runs).toBeUndefined();
  });
});

/** A hand-played Sabotage of the Foundry holding Kindling 4's crew, opened and past the floor. */
function breakout() {
  const { s, ids } = warColony();
  const hex = target(s, 2, 0, 'canyon', 'foundry');
  const k = kindling(s, 4);
  k.status = 'taken';
  k.site = hex;
  k.survivors = 120;
  let t = act(s, launch('sabotage', hex, ids.slice(0, 4), 'manual'));
  t = stepOnline(t, mission(t).arriveAt).state;
  const spec = missionBattleSpec(t, mission(t).id)!;
  t = act(t, { type: 'openBattle', missionId: mission(t).id });
  t = stepOnline(t, t.minute + 6).state;
  const report = (survivors: number | undefined): ColonyAction => ({
    type: 'reportBattle',
    missionId: mission(t).id,
    result: {
      battleSeed: spec.battleSeed,
      outcome: 'success',
      soldiers: alive(ids.slice(0, 4)),
      ...(survivors === undefined ? {} : { survivors }),
    },
  });
  return { t, spec, hex, report };
}

describe("a held crew's pen", () => {
  it('the count is required and bounded by the captives on the map', () => {
    const { t, spec, report } = breakout();
    expect(spec.survivors).toBe(4);
    expect(errorOf(t, report(undefined))).toBe('colony.error.mission_bad_result');
    expect(errorOf(t, report(5))).toBe('colony.error.mission_bad_result');
  });

  it.each([
    [0, 0, 'taken', 'foundry'],
    [2, 60, 'taken', 'foundry'],
    [4, 120, 'recovered', undefined],
  ] as const)(
    '%i captives out frees %i of the crew',
    (out, freed, status, feature) => {
      const { t, hex, report } = breakout();
      const done = act(t, report(out));
      expect(mission(done).result!.outcome).toBe(out === 4 ? 'success' : 'partial');
      const home = stepTo(done, mission(done).returnAt!).state;
      const k = kindling(home, 4);
      expect(k.status).toBe(status);
      expect(k.home).toBe(freed);
      expect(k.home + (status === 'taken' ? k.survivors : 0)).toBe(120); // nobody is lost
      expect(home.eden.hexes.find((h) => `${h.q},${h.r}` === hex)!.feature).toBe(feature);
    },
    60_000,
  );
});

/** An Auto gather with an event, a strike and three reinforcing Cinders called, then Take Command. */
function commanded() {
  const { s, ids } = warColony();
  put(s, 'drop_bay', 1);
  const cinders = recruit(s, ids[0]!, 3);
  makeCinders(s, cinders);
  crew(s, put(s, 'weapons_deck', 1));
  s.ground.charge = 2;
  const hex = target(s, 2, 0, 'flats');
  nextEvent(s, 'gather', hex, true);
  nextRolls(s, 'gather', hex, { none: 'storm' });
  // (the two steer the same count: take the first that has both)
  const at = `${hex}:gather`;
  let n = s.ground.runs![at]!;
  for (;;) {
    s.ground.runs = { [at]: n++ };
    const probe = act(s, launch('gather', hex, ids, 'auto'));
    const m = mission(probe);
    if (m.event && !m.modifiers!.includes('storm')) break;
  }
  let t = act(s, launch('gather', hex, ids, 'auto'));
  const id = mission(t).id;
  t = act(t, { type: 'callSupport', missionId: id, option: 'orbital' });
  t = act(t, { type: 'callSupport', missionId: id, option: 'reinforce', soldierIds: cinders });
  t = stepOnline(t, eventShowAt(t, mission(t))).state;
  return { s: t, ids, cinders, id };
}

describe('Take Command with support already called', () => {
  it('seats the reinforcements and lands the strike, and the played battle reports and pays them', () => {
    const c = commanded();
    let t = act(c.s, { type: 'answerMissionEvent', missionId: c.id, choice: 'command' });
    const spec = missionBattleSpec(t, c.id)!;
    expect(spec.squad.map((x) => x.id)).toEqual([...c.ids, ...c.cinders]);
    expect(spec.cinders).toEqual(c.cinders);
    expect(spec.strike).toBe(true);
    const struck = buildMissionBattle(spec, {});
    const calm = buildMissionBattle({ ...spec, strike: false }, {});
    const health = (b: typeof calm) =>
      b.units.filter((u) => u.team === 'enemy').reduce((n, u) => n + u.hp + u.shield, 0);
    expect(health(struck)).toBeLessThan(health(calm));
    const end = playBotBattle(struck).state;
    const result = battleResultFrom(end, spec, {});
    const report: ColonyAction = { type: 'reportBattle', missionId: c.id, result };
    expect(() => parses(report)).not.toThrow();
    t = act(t, { type: 'openBattle', missionId: c.id });
    t = stepOnline(t, t.minute + 6).state;
    t = act(t, report);
    const xp = mission(t).result!.xp;
    for (const id of c.cinders) {
      if (!mission(t).result!.dead.includes(id)) expect(xp[id]).toBeGreaterThan(0);
    }
  }, 60_000);

  it('on Auto the reinforcements run the same risks and tire like the squad', () => {
    let hurt = false;
    for (let seed = 1; seed <= 40 && !hurt; seed++) {
      const c = commanded();
      mission(c.s).battleSeed = seed;
      mission(c.s).modifiers = ['elite'];
      const answered = act(c.s, { type: 'answerMissionEvent', missionId: c.id, choice: 0 });
      const rolled = stepTo(answered, mission(answered).completeAt!).state;
      hurt = mission(rolled).result!.injured.some((id) => c.cinders.includes(id));
      if (!hurt) continue;
      const home = stepTo(rolled, mission(rolled).returnAt!).state;
      expect(soldier(home, c.cinders[0]!).fatigueUntil).toBeGreaterThan(home.minute);
    }
    expect(hurt).toBe(true);
  }, 60_000);
});

describe('the modifiers in a battle fought by hand', () => {
  function assault(mods: string[], support?: string) {
    const { s, ids } = warColony();
    if (support) {
      put(s, 'hangar', 1);
      s.military.armory['recon_drone@1'] = 1;
    }
    const hex = target(s, 2, 0, 'canyon', 'stronghold');
    let t = act(
      s,
      launch('assault', hex, ids.slice(0, 4), 'manual', support ? { supportId: support } : {}),
    );
    mission(t).modifiers = mods as never;
    t = stepOnline(t, mission(t).arriveAt).state;
    return { t, ids, spec: missionBattleSpec(t, mission(t).id)! };
  }

  it('Elite presence puts a Castellan in the fight, counted in the garrison', () => {
    const plain = assault([]);
    const elite = assault(['elite']);
    const castellans = (spec: typeof plain.spec) =>
      spec.pods.flat().filter((u) => u === 'hierarch').length;
    expect(castellans(elite.spec) - castellans(plain.spec)).toBe(1);
    expect(mission(elite.t).garrisonSize).toBe(mission(plain.t).garrisonSize + 1);
  }, 60_000);

  it('a Storm grounds the recon drone', () => {
    expect(buildMissionBattle(assault([], 'drone').spec, {}).recon).toBe(12);
    expect(buildMissionBattle(assault(['storm'], 'drone').spec, {}).recon).toBeUndefined();
  }, 60_000);

  it('Night makes a night map', () => {
    // (the Aegis's own site is dark anyway: judge it on open ground)
    const open = { ...assault([]).spec, biome: BIOME_BY_TERRAIN.flats, missionType: 'eliminate' };
    expect(buildMissionMap(open).mood).not.toBe('night');
    expect(buildMissionMap({ ...open, modifiers: ['night'] }).mood).toBe('night');
    // the dark is all it is: its text promises no shorter sight
    expect(t('modifier.night.desc')).not.toMatch(/vision|sight|see/i);
  }, 60_000);

  it('Hostages and Relic pay nothing by hand; Timed pays only when the clock is beaten', () => {
    const pay = (mods: string[], beatClock?: boolean) => {
      const a = assault(mods);
      let t = act(a.t, { type: 'openBattle', missionId: mission(a.t).id });
      t = stepOnline(t, t.minute + 6).state;
      t = act(t, {
        type: 'reportBattle',
        missionId: mission(t).id,
        result: {
          battleSeed: a.spec.battleSeed,
          outcome: 'success',
          soldiers: alive(a.ids.slice(0, 4)),
          ...(beatClock === undefined ? {} : { beatClock }),
        },
      });
      return mission(t).result!.loot;
    };
    const plain = pay([]);
    expect(pay(['hostages', 'relic'])).toEqual(plain);
    expect(pay(['timed'], false)).toEqual(plain);
    expect(pay(['timed'], true).alloys).toBeGreaterThan(plain.alloys!);
  }, 60_000);

  it('the battle says whether the clock was beaten', () => {
    const a = assault(['timed']);
    expect(a.spec.bonusTurns).toBe(12);
    const b = buildMissionBattle(a.spec, {});
    const at = (turn: number, outcome: 'victory' | 'defeat') =>
      battleResultFrom({ ...b, turn, outcome }, a.spec, {}).beatClock;
    expect(at(12, 'victory')).toBe(true);
    expect(at(13, 'victory')).toBe(false);
    expect(at(3, 'defeat')).toBe(false);
  }, 60_000);
});

describe('Night, Medevac, the ground war gate and the Hangar', () => {
  it('Night lowers the chance a Silent squad is noticed by 10 points', () => {
    const { s, ids } = warColony();
    expect(silentNoticeChance(s, ids, 10)).toBe(silentNoticeChance(s, ids) - 10);
    // and the landing uses it
    const count = (mods: string[]) => {
      let noticed = 0;
      for (let n = 0; n < 60; n++) {
        const w = warColony();
        const hex = target(w.s, 2, 0, 'flats');
        const t = act(w.s, launch('gather', hex, w.ids, 'auto', { doctrine: 'silent' }));
        mission(t).modifiers = mods as never;
        mission(t).battleSeed = n * 7919;
        if (mission(stepOnline(t, mission(t).arriveAt).state).noticed) noticed++;
      }
      return noticed;
    };
    expect(count(['night'])).toBeLessThan(count([]));
  }, 60_000);

  it('a Medevac costs Alloys and is refused without them', () => {
    const { s } = sortie();
    const medevac: ColonyAction = {
      type: 'callSupport',
      missionId: mission(s).id,
      option: 'medevac',
    };
    s.resources.alloys = MEDEVAC_ALLOYS - 1;
    expect(errorOf(s, medevac)).toBe('colony.error.cannot_afford');
    s.resources.alloys = MEDEVAC_ALLOYS + 5;
    expect(act(s, medevac).resources.alloys).toBe(5);
  });

  it('Sabotage and the Rescue map wait for Act II, in the rules', () => {
    const { s, ids } = warColony();
    s.aegis.act = 1;
    s.campaign.act = 1;
    const foundry = target(s, 2, 0, 'canyon', 'foundry');
    expect(errorOf(s, launch('sabotage', foundry, ids.slice(0, 4)))).toBe(
      'colony.error.sabotage_locked',
    );
    const hex = target(s, 2, 1, 'canyon', 'stronghold');
    const k = kindling(s, 4);
    k.status = 'taken';
    k.site = hex;
    k.survivors = 120;
    const t = act(s, launch('assault', hex, ids.slice(0, 4), 'manual'));
    const spec = missionBattleSpec(stepTo(t, mission(t).arriveAt).state, mission(t).id)!;
    expect(spec.missionType).toBe('eliminate');
    expect(spec.survivors).toBeUndefined();
  }, 60_000);

  it('standing a trainee down cancels the Cinder course', () => {
    const { s, ids } = warColony();
    put(s, 'drop_bay', 1);
    let t = act(s, { type: 'trainCinder', colonistId: ids[0]! });
    t = act(t, { type: 'standDown', colonistId: ids[0]! });
    t = stepTo(t, t.minute + 800).state;
    expect(soldier(t, ids[0]!).cinder).toBeUndefined();
  });

  it('the vehicles cost what the bible says', () => {
    expect(VEHICLE_COST.mule).toMatchObject({ alloys: 400, salvage: 0 });
    expect(VEHICLE_COST.bulldog).toMatchObject({ alloys: 800, salvage: 20 });
  });
});
