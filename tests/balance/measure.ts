/**
 * The measuring jobs of the M4 balance report (`npm run balance:act2`, `scripts/balance-act2.mjs`). Each job is
 * independent and returns plain numbers. Everything is played through the rules the server and the app use; the players
 * are the existing test players. `OFFSET` moves every seed, to check a tuned number on seeds it was not tuned on.
 */
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { prepareMission, type MissionHost } from '../../src/game/battle/missionHandoff';
import { ARCHETYPES, getArchetype } from '../../src/data/calls';
import type { ArchetypeId, TwistId } from '../../src/data/calls';
import { markSeen } from '../../src/shared/aegis/online';
import { defenseOdds } from '../../src/shared/aegis/battle';
import { callCards, callBriefing } from '../../src/shared/calls';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type {
  CallResult,
  ColonyEvent,
  ColonyState,
  FeatureId,
  MissionKind,
} from '../../src/shared/colony/types';
import {
  HAND_FIELD,
  HAND_FIELD_ACT_ONE,
  HAND_FIELD_ELITE,
  KEL_VAS_HAND,
} from '../../src/data/missions/balance';
import { hexKey } from '../../src/shared/eden/hex';
import { briefingOdds } from '../../src/shared/missions/plan';
import type { BattleSpec } from '../../src/shared/missions';
import type { BattleState } from '../../src/shared/battle';
import { answerCalls } from '../calls/answering';
import { createFairPlayer } from '../battle/fairBot';
import { callPlayer, fight } from '../calls/bot';
import { contact, fightCall } from '../calls/fight';
import { colony, PAIRINGS, squad, stageOf, STAGE_GEAR, withCall } from '../calls/helpers';
import type { Stage } from '../calls/helpers';
import { won } from '../calls/winnable';
import { runActOne } from '../campaign/actOnePlayer';
import { runActTwo, startOf } from '../campaign/actTwoPlayer';
import { at } from '../campaign/actTwoStates';
import { nextPloughAction } from '../campaign/ploughBot';
import { applyAction as applyBattle } from '../../src/shared/battle';
import { post, strike } from '../aegisview/helpers';

export interface Rate {
  won: number;
  n: number;
  /** Auto's chance for the same fights, summed (divide by `autoN`). */
  auto?: number;
  autoN?: number;
}

const rate = (): Rate => ({ won: 0, n: 0, auto: 0, autoN: 0 });
const add = (r: Rate, win: boolean): void => {
  r.n++;
  if (win) r.won++;
};
const addAuto = (r: Rate, chance: number): void => {
  r.auto = (r.auto ?? 0) + chance;
  r.autoN = (r.autoN ?? 0) + 1;
};

/** The battle a waiting mission (or counterattack) opens, as the app opens it. */
export function specFor(state: ColonyState, id: string): BattleSpec {
  let s = state;
  const host: MissionHost = {
    slot: 0,
    state: () => s,
    minute: () => s.minute,
    seq: () => 0,
    acked: () => 0,
    dispatch: (a) => {
      const r = applyAction(s, a, s.minute);
      s = r.state;
      return r.ok ? null : (r.error as never);
    },
  };
  const prepared = prepareMission(host, id, (k) => k);
  if (!prepared.ok) throw new Error(prepared.error);
  return prepared.context.spec;
}

const hand = (spec: BattleSpec, seed: number): BattleState =>
  fight(buildMissionBattle({ ...spec, battleSeed: seed }, {})).state;

/** How a battle of a spec is played, with the seed given: was it won? */
export type Play = (spec: BattleSpec, seed: number) => boolean;
const byHand: Play = (spec, seed) => won(hand(spec, seed));
/** The competent player of the hand-played balance (`tests/battle/fairBot.ts`), taught a call's own objectives too. */
export const byFairPlayer: Play = (spec, seed) =>
  won(
    fight(buildMissionBattle({ ...spec, battleSeed: seed }, {}), 80, callPlayer(createFairPlayer()))
      .state,
  );

// ------------------------------------------------------------------------------------------------ campaigns

export interface Campaign {
  seed: number;
  sessions1: number | null;
  sessions2: number | null;
  sessions2Answering: number | null;
  hungry1: number;
  hungry2: number;
  detection: number;
  chapterSessions: number;
  end: Record<string, number>;
  lost: { soldiers: number; hexes: number };
  plough: { fights: number; won: number; dead: number };
  calls: { opened: number; openedAnswering: number; sent: number; results: Record<string, number> };
}

const count = (events: readonly ColonyEvent[], type: ColonyEvent['type']): number =>
  events.filter((e) => e.type === type).length;

/** One seed: Act I, then Act II twice, once letting every call go and once answering sensibly. */
export function campaign(seed: number): Campaign {
  const act1 = runActOne(seed, { startMinute: startOf(seed) });
  const ignoring = runActTwo(seed);
  let sent = 0;
  const extra: ColonyEvent[] = [];
  const answering = runActTwo(seed, {
    before: (s) => ((sent += answerCalls(s, extra, 'before')), false),
    after: (s) => void (sent += answerCalls(s, extra)),
  });
  const all = [...answering.log.events, ...extra];
  const closed = all.filter((e) => e.type === 'call_closed');
  // The longest stay in one chapter, in sessions: a story blocker would show here.
  const marks = [...Object.values(ignoring.chapterAt), ignoring.sessions.length].sort(
    (a, b) => a - b,
  );
  const r = ignoring.state.resources as unknown as Record<string, number>;
  const events = [...act1.log.events, ...ignoring.log.events];
  return {
    seed,
    sessions1: act1.finishedSession,
    sessions2: ignoring.finishedSession,
    sessions2Answering: answering.finishedSession,
    hungry1: act1.longestHungry,
    hungry2: ignoring.longestHungry,
    detection: ignoring.maxDetection,
    chapterSessions: Math.max(...marks.map((m, i) => m - (marks[i - 1] ?? 0))),
    end: {
      ...r,
      colonists: ignoring.state.colonists.length,
      settlements: ignoring.state.eden.settlements.length,
    },
    lost: {
      soldiers: ignoring.fights.reduce((n, f) => n + f.dead, 0),
      hexes: events.filter((e) => e.type === 'hex_contest_ended' && !e.held).length,
    },
    plough: {
      fights: ignoring.fights.length,
      won: ignoring.fights.filter((f) => f.won).length,
      dead: ignoring.fights.reduce((n, f) => n + f.dead, 0),
    },
    calls: {
      opened: count(ignoring.log.events, 'call_opened'),
      openedAnswering: count(all, 'call_opened'),
      sent,
      results: closed.reduce<Record<string, number>>((out, e) => {
        const key = (e as { result: CallResult }).result;
        out[key] = (out[key] ?? 0) + 1;
        return out;
      }, {}),
    },
  };
}

// ------------------------------------------------------------------------------------------------ calls

/** One pairing by hand: `n` fights, each on its own draw of the call, the stage's squad, unscouted. */
export function callPairing(
  archetype: ArchetypeId,
  twist: TwistId,
  n: number,
  offset = 0,
  play?: Play,
): Rate {
  const r = rate();
  const stage = stageOf(archetype);
  for (let i = 0; i < n; i++) {
    const seed = offset + i + 1;
    const spec = contact(archetype, twist, stage, STAGE_GEAR[stage], 1 + seed * 37);
    add(r, play ? play(spec, seed * 101) : won(fightCall(spec, seed * 101).state));
  }
  return r;
}

/** What Auto offers for every pairing (no fight: the card's own figure). */
export function callAuto(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [archetype, twist] of PAIRINGS) {
    const stage = stageOf(archetype);
    const { s, call } = withCall(stage, archetype, twist);
    const ids = squad(s, STAGE_GEAR[stage]);
    const brief = callBriefing(s, call.id, ids);
    if (!brief || !callCards(s).some((c) => c.id === call.id)) throw new Error('no briefing');
    out[`${archetype}:${twist}`] = brief.chance;
  }
  return out;
}

export const callKinds = ARCHETYPES.map((a) => a.id);
export const callPairings = PAIRINGS;
export const objectiveOf = (a: ArchetypeId): string => getArchetype(a).kind;

// ------------------------------------------------------------------------------------------------ the Plough

type Member = BattleSpec['squad'][number];
const squadOf = (
  classes: Member['classId'][],
  rank: Member['rank'],
  weaponMark: number,
  armorMark = weaponMark,
): BattleSpec['squad'] =>
  classes.map((classId, i) => ({
    id: `x${i}`,
    classId,
    rank,
    weaponMark,
    armorMark,
    wounded: false,
    ...(classId === 'heavy' && rank !== 'recruit'
      ? { picks: { private: 'shredder', branch: 'demolisher' } }
      : {}),
    ...(classId === 'marksman' && rank !== 'recruit' ? { picks: { private: 'deadeye' } } : {}),
  })) as BattleSpec['squad'];

const HEAVY: Member['classId'][] = ['heavy', 'heavy', 'marksman', 'marksman', 'medic'];
export const PLOUGH_SQUADS: Readonly<Record<string, () => BattleSpec['squad']>> = {
  recruits: () =>
    squadOf(['rifleman', 'rifleman', 'rifleman', 'rifleman', 'rifleman'], 'recruit', 1),
  recruits_mk2: () => squadOf(HEAVY, 'recruit', 2),
  unprepared: () =>
    squadOf(['rifleman', 'heavy', 'marksman', 'rifleman', 'rifleman'], 'sergeant', 1).map(
      (m, i) => ({
        ...m,
        picks: undefined,
        ...(i === 0 ? { rank: 'lieutenant' as const, weaponMark: 2, armorMark: 2 } : {}),
      }),
    ),
  prepared: () => squadOf(HEAVY, 'sergeant', 2),
  mk3: () => squadOf(HEAVY, 'sergeant', 2, 3),
};

/** The Plough's site in the Act II player's colony, Hale's trust High and the Alert at the cap, as plough.test has it. */
export function ploughSpec(): BattleSpec {
  let s = at('plough', 3);
  const ids = s.colonists
    .filter((c) => c.soldier?.active)
    .slice(0, 5)
    .map((c) => c.id);
  for (const c of s.colonists) {
    if (ids.includes(c.id)) {
      Object.assign(c.soldier!, { woundedUntil: 0, fatigueUntil: 0, missionId: null });
    }
  }
  const r = applyAction(
    s,
    {
      type: 'launchMission',
      kind: 'assault',
      hex: s.campaign.sites.plough!,
      soldierIds: ids,
      mode: 'manual',
    },
    s.minute,
  );
  if (!r.ok) throw new Error(r.error);
  s = simulate(r.state, r.state.missions[0]!.arriveAt).state;
  const spec = specFor(s, s.missions[0]!.id);
  return { ...spec, alertTier: 3, bonuses: { ...spec.bonuses!, will: 10 } };
}

export function plough(variant: string, n: number, offset = 0): Rate {
  const spec = ploughSpec();
  const team = PLOUGH_SQUADS[variant]!();
  const r = rate();
  for (let i = 0; i < n; i++) {
    let b = buildMissionBattle({ ...spec, battleSeed: 1000 + offset + i, squad: team }, {});
    for (let k = 0; b.outcome === 'ongoing' && b.turn <= 60 && k < 3000; k++) {
      const next = applyBattle(b, nextPloughAction(b) ?? { type: 'endTurn' });
      if (!next.ok) throw new Error('the Plough bot made an illegal move');
      b = next.state;
    }
    add(r, b.outcome === 'victory');
  }
  return r;
}

// ------------------------------------------------------------------------------------------------ Kel-Vas

/** Kel-Vas as the Act I player reaches them (that seed's own squad, research and gear), fought `n` times. */
export function kelVas(
  seed: number,
  n: number,
  offset = 0,
  play: Play = byFairPlayer,
  gear?: (spec: BattleSpec) => BattleSpec,
): Rate {
  const { spec, auto } = kelVasSpec(seed);
  const r = rate();
  addAuto(r, Math.min(50, auto));
  const fought = gear ? gear(spec) : spec;
  for (let i = 0; i < n; i++) add(r, play(fought, seed * 1000 + offset + i));
  return r;
}

const kelSpecs = new Map<number, { spec: BattleSpec; auto: number }>();
export function kelVasSpec(seed: number): { spec: BattleSpec; auto: number } {
  const kept = kelSpecs.get(seed);
  if (kept) return kept;
  let found: BattleSpec | null = null;
  let auto = 0;
  runActOne(seed, {
    startMinute: startOf(seed),
    onStoryBattle: (s, id) => {
      const m = s.missions.find((x) => x.id === id);
      if (!m || m.story !== 'canyon_mouth' || found) return;
      auto = briefingOdds(s, m, s.minute).chance;
      found = specFor(cloneState(s), id);
    },
  });
  if (!found) throw new Error(`seed ${seed} never met Kel-Vas`);
  const out = { spec: found as BattleSpec, auto };
  kelSpecs.set(seed, out);
  return out;
}

// ------------------------------------------------------------------------------------------------ the convoy

/** The Long Convoy's first ambush of a seed's Act II colony, the escort as that player had it. */
export function convoy(seed: number, n: number, offset = 0): Rate {
  let s = at('convoy', seed);
  s.aegis.attacks = [];
  s.aegis.nextAt = s.minute + 40 * 1440;
  s.aegis.nextExtraAt = s.minute + 40 * 1440;
  s.signal!.sweep = null;
  s.signal!.sweepDay = Math.floor(s.minute / 1440) + 40;
  s.missions = [];
  const escort = s.colonists.filter((c) => c.soldier?.active).slice(0, 5);
  for (const c of escort) {
    Object.assign(c.soldier!, {
      woundedUntil: 0,
      fatigueUntil: 0,
      stationedAt: null,
      missionId: null,
    });
    delete c.soldier!.homeAt;
    delete c.injuredUntil;
  }
  const must = (from: ColonyState, a: Parameters<typeof applyAction>[1]): ColonyState => {
    const out = applyAction(from, a, from.minute);
    if (!out.ok) throw new Error(out.error);
    return out.state;
  };
  s = must(s, { type: 'startConvoy', route: 'river', soldierIds: escort.map((c) => c.id) });
  const attack = () => s.aegis.attacks.find((a) => a.story === 'convoy');
  const r = rate();
  for (let i = 0; i < 900 && attack()?.status !== 'awaiting_battle'; i++) {
    s = simulate(markSeen(cloneState(s), s.minute + 1), s.minute + 1).state;
    const a = attack();
    if (a?.status === 'warning' && a.choice !== 'defend') {
      addAuto(r, defenseOdds(s, a)!.chance);
      s = must(s, { type: 'respond', attackId: a.id, response: 'defend' });
    }
  }
  const spec = specFor(s, attack()!.id);
  for (let i = 0; i < n; i++) add(r, byFairPlayer(spec, seed * 1000 + offset + i));
  return r;
}

// ------------------------------------------------------------------------------------------------ mission kinds

export type PlainKind = MissionKind | 'defense';
export const KINDS: Readonly<Record<'act1' | 'act2', readonly PlainKind[]>> = {
  act1: ['scout', 'gather', 'capture', 'assault', 'defense'],
  act2: ['scout', 'gather', 'capture', 'assault', 'sabotage', 'defense'],
};
const FEATURES: Partial<Record<PlainKind, FeatureId>> = {
  capture: 'relay',
  assault: 'stronghold',
  sabotage: 'foundry',
};

/**
 * A plain mission of a kind, unscouted, by the stage's sensible squad of five, against the hex's own garrison: each
 * trial on another free hex of the board (the feature laid on it where the kind needs one) and another battle seed.
 */
export function plain(
  stage: Stage,
  kind: PlainKind,
  n: number,
  offset = 0,
  play: Play = byFairPlayer,
  intel: 0 | 1 | 2 = 0,
  /** Force an Elite presence on (true) or off (false) on the very same draws; absent, the draws as the game makes them. */
  elite?: boolean,
): Rate {
  const base = colony(stage);
  const free = base.eden.hexes
    .filter((h) => h.revealed && h.feature === undefined && h.improvement === undefined)
    .map((h) => hexKey(h.q, h.r))
    .sort();
  const r = rate();
  for (let i = 0; r.n < n && i < n * 6; i++) {
    const s = colony(stage);
    const ids = squad(s, STAGE_GEAR[stage]);
    const seed = offset + i + 1;
    if (kind === 'defense') {
      // The squad stands guard at the settlement, so they are the garrison the strike meets.
      const home = s.eden.settlements[0]!;
      const posted = post(s, home.id, ids);
      const a = strike(posted, home.held[seed % home.held.length]!, {
        status: 'awaiting_battle',
        tier: stage === 'act1' ? 2 : 3,
        contactAt: posted.minute,
        garrisonSize: 8,
        battleSeed: seed * 131,
        choice: 'defend',
      });
      if (a.soldierIds.length === 0) throw new Error('nobody on guard');
      addAuto(r, defenseOdds(posted, a)!.chance);
      add(r, play(specFor(posted, a.id), seed * 131));
      continue;
    }
    const key = free[(seed * 7) % free.length]!;
    const feature = FEATURES[kind];
    if (feature) s.eden.hexes.find((h) => hexKey(h.q, h.r) === key)!.feature = feature;
    // `intel` holds the minute a hex was scouted: none is no entry, full is just now.
    if (intel === 0) delete s.intel[key];
    else s.intel[key] = intel === 2 ? s.minute : s.minute - 3 * 1440;
    const m = { kind, hex: key, soldierIds: ids, supportId: null, doctrine: 'standard' as const };
    const out = applyAction(
      s,
      { type: 'launchMission', kind, hex: key, soldierIds: ids, mode: 'manual' },
      s.minute,
    );
    if (!out.ok) continue;
    const chance = briefingOdds(s, m, s.minute).chance;
    const landed = simulate(
      markSeen(out.state, out.state.missions.at(-1)!.arriveAt),
      out.state.missions.at(-1)!.arriveAt,
    ).state;
    const mission = landed.missions.at(-1);
    if (mission?.status !== 'awaiting_battle') continue;
    if (elite !== undefined) {
      const rest = (mission.modifiers ?? []).filter((x) => x !== 'elite');
      mission.modifiers = elite ? [...rest, 'elite'] : rest;
    }
    addAuto(r, chance);
    add(r, play(specFor(landed, mission.id), seed * 131));
  }
  return r;
}

// ------------------------------------------------------------------------------------------------ for comparison

/** The same job under the rules before a squad under command met only part of a garrison (and Kel-Vas by hand). */
export function asBefore<T>(run: () => T): T {
  const shares = HAND_FIELD as Record<string, number>;
  const kept = { ...shares };
  const boss = { ...KEL_VAS_HAND };
  const elite = { ...HAND_FIELD_ELITE };
  for (const k of Object.keys(shares)) shares[k] = 1;
  const early = HAND_FIELD_ACT_ONE as Record<string, number>;
  const keptEarly = { ...early };
  for (const k of Object.keys(early)) delete early[k];
  Object.assign(KEL_VAS_HAND, { damage: [4, 6], motes: 6 });
  Object.assign(HAND_FIELD_ELITE, { damage: [6, 9] });
  kelSpecs.clear();
  try {
    return run();
  } finally {
    Object.assign(shares, kept);
    Object.assign(early, keptEarly);
    Object.assign(KEL_VAS_HAND, boss);
    Object.assign(HAND_FIELD_ELITE, elite);
    kelSpecs.clear();
  }
}

/** Kel-Vas's squad well prepared: the same five, every one a Sergeant in Mk II gear. */
export const prepared = (spec: BattleSpec): BattleSpec => ({
  ...spec,
  squad: spec.squad.map((m) => ({ ...m, rank: 'sergeant', weaponMark: 2, armorMark: 2 })),
});

// ------------------------------------------------------------------------------------------------ the runner's door

/** One job by name, as `scripts/balance-act2.mjs` asks for it: `kind:arg:arg`, its trials `n`, its seeds moved by `offset`. */
export function job(id: string, n: number, offset: number): unknown {
  const [kind, a, b] = id.split(':') as [string, string?, string?];
  if (kind === 'campaign') return campaign(Number(a) + offset);
  if (kind === 'call') return callPairing(a as ArchetypeId, b as TwistId, n, offset);
  if (kind === 'callauto') return callAuto();
  if (kind === 'plough') return plough(a!, n, offset);
  if (kind === 'kelvas') return kelVas(Number(a), n, offset);
  if (kind === 'kelvasold') return kelVas(Number(a), n, offset, byHand);
  if (kind === 'kelvasfull') return asBefore(() => kelVas(Number(a), n, offset));
  if (kind === 'kelvasprep') return kelVas(Number(a), n, offset, byFairPlayer, prepared);
  if (kind === 'plainold') return plain(a as Stage, b as PlainKind, n, offset, byHand);
  if (kind === 'plainfull') return asBefore(() => plain(a as Stage, b as PlainKind, n, offset));
  if (kind === 'plainscout') return plain(a as Stage, b as PlainKind, n, offset, byFairPlayer, 2);
  if (kind === 'plainelite')
    return plain(a as Stage, b as PlainKind, n, offset, byFairPlayer, 0, true);
  if (kind === 'plaincommon')
    return plain(a as Stage, b as PlainKind, n, offset, byFairPlayer, 0, false);
  if (kind === 'callfair')
    return callPairing(a as ArchetypeId, b as TwistId, n, offset, byFairPlayer);
  if (kind === 'convoy') return convoy(Number(a), n, offset);
  if (kind === 'plain') return plain(a as Stage, b as PlainKind, n, offset);
  throw new Error(`no such job: ${id}`);
}
