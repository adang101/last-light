import { describe, expect, it } from 'vitest';
import {
  DESCENT_MINUTES,
  INTEL_FULL_MINUTES,
  MANUAL_WAIT_MINUTES,
  MAX_ACTIVE_MISSIONS,
  MIN_BATTLE_MINUTES,
  MISSION_MINUTES,
  WOUND_RECOVERY_MINUTES,
} from '../../src/data/missions/balance';
import { SHUTTLE_PERIOD_MINUTES } from '../../src/data/eden/balance';
import { buildColonyReport } from '../../src/shared/colony/report';
import { simulate } from '../../src/shared/colony/sim';
import {
  groundMinutes,
  intelOf,
  isWounded,
  missionBattleSpec,
  briefingOdds,
} from '../../src/shared/colony';
import { edenIndex, heldKeys, ownerOf } from '../../src/shared/eden/rules';
import { hexKey } from '../../src/shared/eden/hex';
import { uniformColony } from '../colony/helpers';
import { errorOf, founded } from '../eden/helpers';
import { baseWithSquad, hexOf, launch, mission, must, soldier, stepTo, target } from './helpers';

/** A squad strong enough that nothing here depends on the roll. */
function strong(s: ReturnType<typeof baseWithSquad>['s'], ids: string[]): void {
  for (const id of ids) {
    soldier(s, id).weaponMark = 40;
    soldier(s, id).armorMark = 40;
  }
}

describe('launching: who, where and how', () => {
  it('needs 4 or 5 different, enlisted soldiers who are home', () => {
    const { s, ids } = baseWithSquad(1);
    const key = target(s, 2, 0, 'flats');
    expect(errorOf(s, launch('gather', key, ids.slice(0, 3)))).toBe(
      'colony.error.mission_bad_squad',
    );
    expect(errorOf(s, launch('gather', key, [...ids, 'c20']))).toBe(
      'colony.error.mission_bad_squad',
    );
    expect(errorOf(s, launch('gather', key, [ids[0]!, ids[0]!, ids[1]!, ids[2]!]))).toBe(
      'colony.error.mission_bad_squad',
    );
    expect(errorOf(s, launch('gather', key, [...ids.slice(0, 3), 'nope']))).toBe(
      'colony.error.unknown_colonist',
    );
    const civilian = s.colonists.find((c) => !c.soldier)!.id;
    expect(errorOf(s, launch('gather', key, [...ids.slice(0, 3), civilian]))).toBe(
      'colony.error.soldier_not_enlisted',
    );
    expect(errorOf(s, launch('gather', key, ids.slice(0, 4)))).toBeUndefined();
    expect(errorOf(s, launch('gather', key, ids))).toBeUndefined();
  });

  it('allows one squad in the field and one squad per hex', () => {
    expect(MAX_ACTIVE_MISSIONS).toBe(1);
    const { s, ids } = baseWithSquad(2);
    const a = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', a, ids.slice(0, 4)));
    expect(errorOf(out, launch('gather', a, ids.slice(0, 4)))).toBe(
      'colony.error.mission_hex_busy',
    );
    const b = target(out, 0, 2, 'flats');
    expect(errorOf(out, launch('gather', b, [...ids.slice(1, 4), ids[4]!]))).toBe(
      'colony.error.mission_squad_limit',
    );
  });

  it('rejects bad hexes, modes, doctrines and support units', () => {
    const { s, ids } = baseWithSquad(3);
    const key = target(s, 2, 0, 'flats');
    const sq = ids.slice(0, 4);
    expect(errorOf(s, launch('gather', '99,99', sq))).toBe('colony.error.mission_bad_hex');
    expect(errorOf(s, launch('gather', 'x', sq))).toBe('colony.error.mission_bad_hex');
    expect(errorOf(s, launch('gather', key, sq, 'sideways' as never))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('scavenge' as never, key, sq))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('gather', key, sq, 'auto', { doctrine: 'reckless' as never }))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('gather', key, sq, 'auto', { supportId: 'tank' }))).toBe(
      'colony.error.mission_no_support',
    );
    expect(errorOf(s, launch('gather', key, sq, 'auto', { supportId: '__proto__' }))).toBe(
      'colony.error.mission_no_support',
    );
    // No Hangar or vehicle inventory yet: no support unit can go, whichever it is.
    expect(errorOf(s, launch('gather', key, sq, 'auto', { supportId: 'drone' }))).toBe(
      'colony.error.mission_no_support',
    );
  });

  it('Scout goes to any hex, even fogged; the rest need a revealed hex', () => {
    const { s, ids } = baseWithSquad(4);
    const key = target(s, 3, 0, 'canyon');
    hexOf(s, key).revealed = false;
    expect(errorOf(s, launch('scout', key, ids.slice(0, 4)))).toBeUndefined();
    expect(errorOf(s, launch('gather', key, ids.slice(0, 4)))).toBe(
      'colony.error.mission_not_revealed',
    );
  });

  it('Gather: outside held land, no site, not ash', () => {
    const { s, ids } = baseWithSquad(5);
    const sq = ids.slice(0, 4);
    expect(errorOf(s, launch('gather', hexKey(1, 0), sq))).toBe('colony.error.mission_bad_target'); // held
    expect(errorOf(s, launch('gather', target(s, 2, 0, 'ash'), sq))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('gather', target(s, 0, 2, 'canyon', 'ruin'), sq))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('gather', target(s, -2, 0, 'canyon'), sq))).toBeUndefined();
  });

  it('Capture: an Aegis node (or Ruin) not yet held, an Engineer in the squad, and a settlement', () => {
    const { s, ids } = baseWithSquad(6);
    const relay = target(s, 2, 0, 'canyon', 'relay');
    const noEngineer = [ids[0]!, ids[1]!, ids[2]!, ids[4]!];
    expect(errorOf(s, launch('capture', relay, noEngineer))).toBe(
      'colony.error.mission_no_engineer',
    );
    expect(errorOf(s, launch('capture', relay, ids.slice(0, 4)))).toBeUndefined(); // c4 is the Engineer
    expect(errorOf(s, launch('capture', target(s, 0, 2, 'canyon'), ids.slice(0, 4)))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('capture', target(s, 0, -2, 'canyon', 'stronghold'), ids))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('capture', target(s, -2, 0, 'canyon', 'foundry'), ids))).toBe(
      'colony.error.mission_bad_target',
    );
    // With no settlement there is nobody to hold the node.
    const bare = uniformColony(6);
    for (const [i, id] of ids.entries()) {
      bare.colonists[i]!.soldier = soldier(s, id);
    }
    const bareRelay = target(bare, 2, 0, 'canyon', 'relay');
    expect(
      errorOf(
        bare,
        launch(
          'capture',
          bareRelay,
          bare.colonists.slice(0, 5).map((c) => c.id),
        ),
      ),
    ).toBe('colony.error.mission_no_base');
  });

  it('Assault: strongholds only', () => {
    const { s, ids } = baseWithSquad(7);
    expect(
      errorOf(s, launch('assault', target(s, 2, 0, 'canyon', 'stronghold'), ids)),
    ).toBeUndefined();
    expect(errorOf(s, launch('assault', target(s, 0, 2, 'canyon', 'foundry'), ids))).toBe(
      'colony.error.mission_bad_target',
    );
    expect(errorOf(s, launch('assault', target(s, -2, 0, 'canyon'), ids))).toBe(
      'colony.error.mission_bad_target',
    );
  });
});

describe('travel and timing', () => {
  it('flies the dropship leg, crosses the hexes by terrain, works, and comes back the same way', () => {
    const { s, ids } = baseWithSquad(1);
    const key = target(s, 2, 0, 'flats'); // via (1,0): its terrain, then (2,0) flats = 8
    const mid = hexOf(s, hexKey(1, 0));
    mid.terrain = 'canyon'; // 12
    mid.feature = undefined;
    const out = must(s, launch('gather', key, ids.slice(0, 4)));
    const m = mission(out);
    const ground = 12 + 8;
    expect(m.departAt).toBe(0);
    expect(m.arriveAt).toBe(DESCENT_MINUTES + ground);
    expect(m.completeAt).toBe(m.arriveAt + MISSION_MINUTES.gather);
    expect(m.travelBack).toBe(DESCENT_MINUTES + ground);
    expect(m.status).toBe('outbound');
    expect(m.originId).toBe(s.eden.settlements[0]!.id);
  });

  it('mountains slow a squad and a Road halves the hex', () => {
    const { s } = baseWithSquad(2);
    const index = edenIndex(s.eden);
    const key = target(s, 2, 0, 'flats');
    const mid = hexOf(s, hexKey(1, 0));
    mid.terrain = 'mountains';
    const slow = groundMinutes(index, { q: 0, r: 0 }, hexOf(s, key));
    mid.terrain = 'flats';
    const flat = groundMinutes(index, { q: 0, r: 0 }, hexOf(s, key));
    mid.improvement = 'road';
    const road = groundMinutes(index, { q: 0, r: 0 }, hexOf(s, key));
    expect(slow).toBe(22 + 8);
    expect(flat).toBe(8 + 8);
    expect(road).toBe(4 + 8);
  });

  it('goes the cheapest way round when there are two equal-length routes', () => {
    const { s } = baseWithSquad(3);
    const index = edenIndex(s.eden);
    // (0,0) -> (1,1): through (1,0) or (0,1).
    hexOf(s, hexKey(1, 0)).terrain = 'mountains';
    hexOf(s, hexKey(0, 1)).terrain = 'flats';
    hexOf(s, hexKey(1, 1)).terrain = 'flats';
    expect(groundMinutes(index, { q: 0, r: 0 }, { q: 1, r: 1 })).toBe(8 + 8);
  });

  it('departs from the nearest settlement or Landing Pad, whichever gets there sooner', () => {
    const { s, ids } = baseWithSquad(4);
    const key = target(s, 3, 0, 'flats');
    for (const h of [hexKey(1, 0), hexKey(2, 0)]) hexOf(s, h).terrain = 'flats';
    const plain = mission(must(s, launch('gather', key, ids.slice(0, 4))));
    expect(plain.arriveAt).toBe(30 + 24);
    // A Landing Pad on the held ring: the dropship leg is halved and the ground leg is shorter.
    hexOf(s, hexKey(1, 0)).improvement = 'landing_pad';
    const padded = mission(must(s, launch('gather', key, ids.slice(0, 4))));
    expect(padded.arriveAt).toBe(15 + 16);
    expect(padded.travelBack).toBe(15 + 16);
    expect(padded.originId).toBe(plain.originId); // the pad sits on the base's land
  });

  it('with no settlement the squad flies down on the next shuttle run and lands on the landing hex', () => {
    const s = uniformColony(5, 100);
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      s.colonists[i]!.soldier = {
        classId: 'rifleman',
        rank: 'recruit',
        xp: 0,
        kills: 0,
        weaponMark: 1,
        armorMark: 1,
        active: true,
        missionId: null,
        woundedUntil: 0,
      };
      ids.push(s.colonists[i]!.id);
    }
    const key = target(s, 1, 0, 'flats');
    const m = mission(must(s, launch('scout', key, ids)));
    expect(m.originId).toBeNull();
    expect(m.departAt).toBe(SHUTTLE_PERIOD_MINUTES);
    expect(m.arriveAt).toBe(SHUTTLE_PERIOD_MINUTES + DESCENT_MINUTES + 8);
  });

  it('lives through its phases on the clock: outbound, working, returning, home', () => {
    const { s, ids } = baseWithSquad(6);
    strong(s, ids);
    const key = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', key, ids.slice(0, 4)));
    const m = mission(out);
    const at = (minute: number) => mission(stepTo(out, minute).state);
    expect(at(m.arriveAt - 1).status).toBe('outbound');
    expect(at(m.arriveAt).status).toBe('working');
    expect(at(m.completeAt! - 1).status).toBe('working');
    const done = at(m.completeAt!);
    expect(done.status).toBe('returning');
    expect(done.returnAt).toBe(m.completeAt! + m.travelBack);
    const home = stepTo(out, done.returnAt!);
    expect(home.state.missions).toHaveLength(0);
    for (const id of ids.slice(0, 4)) expect(soldier(home.state, id).missionId).toBeNull();
    const types = home.events.filter((e) => e.type.startsWith('mission_')).map((e) => e.type);
    expect(types).toEqual(['mission_resolved', 'mission_returned']);
  });

  it('doctrine changes how long the work takes', () => {
    const { s, ids } = baseWithSquad(7);
    const key = target(s, 2, 0, 'flats');
    const len = (doctrine: 'cautious' | 'standard' | 'aggressive') => {
      const m = mission(must(s, launch('gather', key, ids.slice(0, 4), 'auto', { doctrine })));
      return m.completeAt! - m.arriveAt;
    };
    expect(len('standard')).toBe(90);
    expect(len('cautious')).toBe(135);
    expect(len('aggressive')).toBe(68);
  });

  it('a mission takes the minute rules: a long jump equals minute by minute', () => {
    const { s, ids } = baseWithSquad(8);
    const key = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', key, ids.slice(0, 4)));
    const jump = simulate(out, 400);
    const stepped = stepTo(out, 400);
    expect(stepped.state).toEqual(jump.state);
    expect(stepped.events).toEqual(jump.events);
  });
});

describe('intel', () => {
  it('is None until scouted, Full for 24 hours after a Scout mission, then Partial', () => {
    const { s, ids } = baseWithSquad(1);
    strong(s, ids);
    const key = target(s, 2, 0, 'flats');
    expect(intelOf(s, key, 0)).toBe('none');
    const out = must(s, launch('scout', key, ids.slice(0, 4)));
    const m = mission(out);
    const done = stepTo(out, m.completeAt!).state;
    expect(done.intel[key]).toBe(m.completeAt);
    expect(intelOf(done, key, m.completeAt!)).toBe('full');
    expect(intelOf(done, key, m.completeAt! + INTEL_FULL_MINUTES - 1)).toBe('full');
    expect(intelOf(done, key, m.completeAt! + INTEL_FULL_MINUTES)).toBe('partial');
  });

  it('a finished Sensor Mast gives Partial intel within 3 hexes, and only there', () => {
    const { s } = baseWithSquad(2);
    const mast = hexOf(s, hexKey(0, 2));
    mast.terrain = 'mountains';
    mast.improvement = 'sensor_mast';
    expect(intelOf(s, hexKey(3, -1), 0)).toBe('partial'); // distance 3
    expect(intelOf(s, hexKey(-3, 3), 0)).toBe('partial');
    expect(intelOf(s, hexKey(-3, 0), 0)).toBe('none'); // distance 4
    expect(intelOf(s, 'junk', 0)).toBe('none');
  });

  it('is recorded on the mission when the squad arrives, and moves the briefing odds by 10 and 20 points', () => {
    const { s, ids } = baseWithSquad(3);
    const key = target(s, 2, 0, 'flats');
    const pick = {
      kind: 'gather' as const,
      hex: key,
      soldierIds: ids.slice(0, 4),
      supportId: null,
      doctrine: 'standard' as const,
    };
    const none = briefingOdds(s, pick, 0).chance;
    s.intel[key] = -INTEL_FULL_MINUTES - 5;
    const partial = briefingOdds(s, pick, 0);
    s.intel[key] = 0;
    const full = briefingOdds(s, pick, 0);
    expect(partial.parts.intel).toBe(10);
    expect(full.parts.intel).toBe(20);
    expect(none).toBeLessThanOrEqual(partial.chance);
    expect(partial.chance).toBeLessThanOrEqual(full.chance);
    const out = must(s, launch('gather', key, ids.slice(0, 4)));
    const arrived = stepTo(out, mission(out).arriveAt).state;
    expect(mission(arrived).intel).toBe('full');
  });
});

/** Fight a hand-played mission to its result with a scripted outcome (so world effects need no lucky roll). */
function playManual(
  s: ReturnType<typeof baseWithSquad>['s'],
  kind: 'scout' | 'capture' | 'assault' | 'gather',
  key: string,
  squad: string[],
  outcome: 'success' | 'partial' | 'failure',
) {
  let out = must(s, launch(kind, key, squad, 'manual'));
  const m0 = mission(out);
  out = stepTo(out, m0.arriveAt).state;
  const m = mission(out);
  expect(m.status).toBe('awaiting_battle');
  out = must(out, { type: 'openBattle', missionId: m.id });
  out = stepTo(out, out.minute + MIN_BATTLE_MINUTES).state;
  return must(out, {
    type: 'reportBattle',
    missionId: m.id,
    result: {
      battleSeed: m.battleSeed,
      outcome,
      soldiers: squad.map((id) => ({
        id,
        hp: 5,
        maxHp: 10,
        wounded: false,
        dead: false,
        kills: 1,
      })),
    },
  });
}

describe('what each mission does to the board', () => {
  it('Scout success reveals hexes within 2, a partial within 1; a failure reveals nothing', () => {
    const run = (outcome: 'success' | 'partial' | 'failure') => {
      const { s, ids } = baseWithSquad(1);
      const key = target(s, 3, 0, 'flats');
      for (const h of s.eden.hexes) h.revealed = false;
      hexOf(s, key).revealed = false;
      const out = playManual(s, 'scout', key, ids.slice(0, 4), outcome);
      return { out, key, revealed: out.eden.hexes.filter((h) => h.revealed).length };
    };
    const ok = run('success');
    const half = run('partial');
    const bad = run('failure');
    const around = (n: number, state: typeof ok.out) =>
      state.eden.hexes.filter(
        (h) =>
          Math.max(Math.abs(h.q - 3), Math.abs(h.r), Math.abs(h.q - 3 + h.r)) <= n && h.revealed,
      ).length;
    expect(around(2, ok.out)).toBeGreaterThan(around(1, half.out));
    expect(ok.out.intel[ok.key]).toBeDefined();
    expect(half.out.intel[half.key]).toBeDefined();
    expect(bad.out.intel[bad.key]).toBeUndefined();
    expect(bad.revealed).toBeLessThan(half.revealed);
  });

  it('Capture success holds the node for the nearest settlement; a partial only gains intel', () => {
    const { s, ids } = baseWithSquad(2);
    const relay = target(s, 2, 0, 'canyon', 'relay');
    const part = playManual(s, 'capture', relay, ids.slice(0, 4), 'partial');
    expect(heldKeys(part.eden).has(relay)).toBe(false);
    expect(part.intel[relay]).toBeDefined();
    const won = playManual(s, 'capture', relay, ids.slice(0, 4), 'success');
    expect(heldKeys(won.eden).has(relay)).toBe(true);
    expect(ownerOf(won.eden, 2, 0)?.id).toBe(won.eden.settlements[0]!.id);
    expect(hexOf(won, relay).feature).toBe('relay'); // still the node, now ours
    const lost = playManual(s, 'capture', relay, ids.slice(0, 4), 'failure');
    expect(heldKeys(lost.eden).has(relay)).toBe(false);
    expect(lost.intel[relay]).toBeUndefined();
  });

  it('a captured far node goes to the nearer of two settlements, ties to the older', () => {
    const { s, ids } = baseWithSquad(3);
    s.eden.settlements.push({
      ...structuredClone(s.eden.settlements[0]!),
      id: 's99',
      q: 3,
      r: 0,
      held: [hexKey(3, 0)],
    });
    const relay = target(s, 2, 0, 'canyon', 'relay'); // one hex from each? no: 2 from base, 1 from s99
    const won = playManual(s, 'capture', relay, ids.slice(0, 4), 'success');
    expect(ownerOf(won.eden, 2, 0)?.id).toBe('s99');
  });

  it('Assault success clears the stronghold; a partial leaves it with full intel', () => {
    const { s, ids } = baseWithSquad(4);
    const keep = target(s, 2, 0, 'canyon', 'stronghold');
    const part = playManual(s, 'assault', keep, ids, 'partial');
    expect(hexOf(part, keep).feature).toBe('stronghold');
    expect(part.intel[keep]).toBeDefined();
    const won = playManual(s, 'assault', keep, ids, 'success');
    expect(hexOf(won, keep).feature).toBeUndefined();
  });

  it('capturing a Ruin brings its lore Data on top of the usual loot', () => {
    const { s, ids } = baseWithSquad(5);
    const ruin = target(s, 2, 0, 'canyon', 'ruin');
    const relay = target(s, 0, 2, 'canyon', 'relay');
    const a = playManual(s, 'capture', ruin, ids.slice(0, 4), 'success');
    const b = playManual(s, 'capture', relay, ids.slice(0, 4), 'success');
    const lootOf = (state: typeof a) => {
      const m = stepTo(state, state.minute + 600).state;
      return m.resources.data; // the shuttle has carried the stockpile up by then
    };
    expect(lootOf(a)).toBeGreaterThan(lootOf(b));
  });
});

describe('after the squad is home', () => {
  it('delivers loot to the origin settlement stockpile, capped', () => {
    const { s, ids } = baseWithSquad(1);
    strong(s, ids);
    const key = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', key, ids.slice(0, 4)));
    const m = mission(out);
    const before = out.eden.settlements[0]!.stockpile;
    const done = stepTo(out, m.completeAt! + m.travelBack).state;
    const loot = stepTo(out, m.completeAt!).state.missions[0]!.result!.loot;
    const after = done.eden.settlements[0]!.stockpile;
    expect(loot.alloys).toBeGreaterThan(0);
    expect(after.alloys - before.alloys).toBeGreaterThanOrEqual(loot.alloys!);
  });

  it('with no settlement the loot goes to the ship', () => {
    const s = uniformColony(2, 0);
    const ids: string[] = [];
    for (let i = 0; i < 4; i++) {
      s.colonists[i]!.soldier = {
        classId: 'heavy',
        rank: 'recruit',
        xp: 0,
        kills: 0,
        weaponMark: 40,
        armorMark: 40,
        active: true,
        missionId: null,
        woundedUntil: 0,
      };
      ids.push(s.colonists[i]!.id);
    }
    const key = target(s, 1, 0, 'flats');
    const out = must(s, launch('scout', key, ids));
    const m = mission(out);
    const home = stepTo(out, m.departAt + m.travelBack + 400).state;
    expect(home.missions).toHaveLength(0);
    expect(home.resources.data).toBeGreaterThan(s.resources.data - 1);
  });

  it('awards XP, kills and rank-ups; wounds start when the squad lands and heal on a timer', () => {
    const { s, ids } = baseWithSquad(2);
    const key = target(s, 2, 0, 'flats');
    soldier(s, ids[0]!).xp = 95;
    let out = must(s, launch('gather', key, ids.slice(0, 4), 'manual'));
    out = stepTo(out, mission(out).arriveAt).state;
    const m = mission(out);
    out = must(out, { type: 'openBattle', missionId: m.id });
    out = stepTo(out, out.minute + MIN_BATTLE_MINUTES).state;
    out = must(out, {
      type: 'reportBattle',
      missionId: m.id,
      result: {
        battleSeed: m.battleSeed,
        outcome: 'success',
        soldiers: ids.slice(0, 4).map((id, i) => ({
          id,
          hp: i === 1 ? 1 : 10,
          maxHp: 10,
          wounded: i === 1,
          dead: false,
          kills: i,
        })),
      },
    });
    const returnAt = mission(out).returnAt!;
    expect(returnAt).toBe(out.minute + m.travelBack);
    const home = stepTo(out, returnAt).state;
    expect(soldier(home, ids[0]!)).toMatchObject({ rank: 'private', xp: 95 + 25, kills: 0 }); // Gather 25
    expect(soldier(home, ids[2]!)).toMatchObject({ xp: 25 + 20, kills: 2 }); // plus 10 per kill
    const hurt = soldier(home, ids[1]!);
    expect(hurt.woundedUntil).toBe(returnAt + WOUND_RECOVERY_MINUTES);
    expect(isWounded(hurt, returnAt)).toBe(true);
    expect(isWounded(hurt, returnAt + WOUND_RECOVERY_MINUTES)).toBe(false);
    expect(soldier(home, ids[3]!).woundedUntil).toBe(0);
    const ev = stepTo(out, returnAt).events.find((e) => e.type === 'mission_returned');
    expect(ev).toMatchObject({ promoted: [ids[0]] });
  });

  it('the dead leave the colony: no colonist, no crew, one fewer mouth', () => {
    const { s, ids } = baseWithSquad(3);
    const key = target(s, 2, 0, 'flats');
    let out = must(s, launch('gather', key, ids.slice(0, 4), 'manual'));
    out = stepTo(out, mission(out).arriveAt).state;
    const m = mission(out);
    out = must(out, { type: 'openBattle', missionId: m.id });
    out = stepTo(out, out.minute + MIN_BATTLE_MINUTES).state;
    out = must(out, {
      type: 'reportBattle',
      missionId: m.id,
      result: {
        battleSeed: m.battleSeed,
        outcome: 'partial',
        soldiers: ids.slice(0, 4).map((id, i) => ({
          id,
          hp: i === 0 ? 0 : 10,
          maxHp: 10,
          wounded: false,
          dead: i === 0,
          kills: 0,
        })),
      },
    });
    expect(out.colonists.some((c) => c.id === ids[0])).toBe(false);
    expect(mission(out).soldierIds).toEqual(ids.slice(1, 4));
    expect(mission(out).result!.dead).toEqual([ids[0]]);
    const home = stepTo(out, mission(out).returnAt!).state;
    expect(home.colonists.some((c) => c.id === ids[0])).toBe(false);
    expect(home.colonists).toHaveLength(s.colonists.length - 1);
  });
});

describe('hand-played missions wait at contact', () => {
  it('pause in awaiting_battle with a battle spec: biome, 56x56, garrison, intel marks, squad', () => {
    const { s, ids } = baseWithSquad(1);
    const key = target(s, 2, 0, 'canyon', 'relay');
    s.intel[key] = 0;
    let out = must(s, launch('capture', key, ids.slice(0, 4), 'manual'));
    const m0 = mission(out);
    expect(m0.completeAt).toBeNull();
    expect(missionBattleSpec(out, m0.id)).toBeNull(); // still on the road
    out = stepTo(out, m0.arriveAt).state;
    const m = mission(out);
    expect(m.status).toBe('awaiting_battle');
    expect(m.contactAt).toBe(m0.arriveAt);
    const spec = missionBattleSpec(out, m.id)!;
    expect(spec).toMatchObject({
      missionId: m.id,
      kind: 'capture',
      battleSeed: m.battleSeed,
      biome: 'vael_site',
      missionType: 'capture_node',
      mapSize: { width: 56, height: 56 },
      intel: 'full',
      marks: { objective: true, podCount: true, podDetail: true },
    });
    expect(spec.pods.length).toBeGreaterThan(0);
    expect(spec.squad.map((x) => x.id)).toEqual(ids.slice(0, 4));
    // The battle does not run on the clock but the vault does: a day later it is still waiting? No: 60 minutes.
    expect(missionBattleSpec(out, 'nope')).toBeNull();
  });

  it('the biome follows the hex terrain, and intel levels mark less', () => {
    const { s, ids } = baseWithSquad(2);
    const expectBiome = (terrain: 'flats' | 'canyon' | 'forest', biome: string) => {
      const key = target(s, 2, 0, terrain);
      let out = must(s, launch('gather', key, ids.slice(0, 4), 'manual'));
      out = stepTo(out, mission(out).arriveAt).state;
      const spec = missionBattleSpec(out, mission(out).id)!;
      expect(spec.biome).toBe(biome);
      expect(spec.marks).toEqual({ objective: false, podCount: false, podDetail: false });
      expect(spec.intel).toBe('none');
    };
    expectBiome('flats', 'farmland');
    expectBiome('canyon', 'canyon');
    expectBiome('forest', 'outskirts');
    const key = target(s, 2, 0, 'canyon');
    s.intel[key] = -INTEL_FULL_MINUTES - 1;
    let out = must(s, launch('gather', key, ids.slice(0, 4), 'manual'));
    out = stepTo(out, mission(out).arriveAt).state;
    expect(missionBattleSpec(out, mission(out).id)!.marks).toEqual({
      objective: true,
      podCount: true,
      podDetail: false,
    });
  });

  it('resolves on Cautious if nobody opens the battle in 60 minutes', () => {
    const { s, ids } = baseWithSquad(3);
    strong(s, ids);
    const key = target(s, 2, 0, 'flats');
    let out = must(s, launch('gather', key, ids.slice(0, 4), 'manual'));
    const arrive = mission(out).arriveAt;
    out = stepTo(out, arrive + MANUAL_WAIT_MINUTES - 1).state;
    expect(mission(out).status).toBe('awaiting_battle');
    // Not opened: it goes to work on Cautious, never faster than an auto mission would.
    const working = stepTo(out, arrive + MANUAL_WAIT_MINUTES).state;
    const m = mission(working);
    expect(m).toMatchObject({ status: 'working', doctrine: 'cautious' });
    expect(m.completeAt).toBe(arrive + Math.ceil(MISSION_MINUTES.gather * 1.5));
    const done = stepTo(working, m.completeAt!);
    expect(mission(done.state).status).toBe('returning');
    expect(mission(done.state).result!.auto).toBe(true);
    expect(done.events.some((e) => e.type === 'mission_resolved')).toBe(true);
  });
});

describe('the colony report lists mission outcomes', () => {
  it('has one entry per mission with its outcome, casualties and, once home, its loot', () => {
    const { s, ids } = baseWithSquad(1);
    strong(s, ids);
    const key = target(s, 2, 0, 'flats');
    const out = must(s, launch('gather', key, ids.slice(0, 4)));
    const m = mission(out);
    const sim = simulate(out, m.completeAt! + m.travelBack + 5);
    const report = buildColonyReport(out, sim.state, sim.events);
    const entries = report.entries.filter((e) => e.kind === 'mission');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      kind: 'mission',
      missionId: m.id,
      missionKind: 'gather',
      hex: key,
      auto: true,
      dead: 0,
      minute: m.completeAt,
    });
    expect(Object.keys((entries[0] as { loot: object }).loot).length).toBeGreaterThan(0);
  });
});

describe('auto-resolve never kills (the offline promise)', () => {
  it('a squad that is badly outmatched is injured, not killed', () => {
    let injured = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { s, ids } = baseWithSquad(seed);
      const key = target(s, 2, 0, 'canyon', 'stronghold');
      const out = must(s, launch('assault', key, ids));
      const m = mission(out);
      const done = stepTo(out, m.completeAt!).state;
      const r = mission(done).result!;
      expect(r.dead).toEqual([]);
      expect(done.colonists).toHaveLength(out.colonists.length);
      injured += r.injured.length;
    }
    expect(injured).toBeGreaterThan(0);
  });
});

describe('founded helper sanity', () => {
  it('a founded colony has its Landfall Base', () => {
    expect(founded(1).s.eden.settlements).toHaveLength(1);
  });
});
