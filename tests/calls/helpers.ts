/** Shared by the calls' tests: the saved colonies, a way to open one chosen call, and a squad of a stage. */
import { readFileSync } from 'node:fs';
import { ARCHETYPES, getArchetype } from '../../src/data/calls';
import type { ArchetypeId, TwistId } from '../../src/data/calls';
import { markSeen } from '../../src/shared/aegis/online';
import { openCall } from '../../src/shared/calls/draw';
import { newCalls } from '../../src/shared/calls/state';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState, deserializeColony } from '../../src/shared/colony/state';
import type { Call, ColonyAction, ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import type { ClassId, RankId } from '../../src/shared/types';

export type Stage = 'act1' | 'act2' | 'done';
const FILES: Readonly<Record<Stage, string>> = {
  act1: 'v12-act1-ch3',
  act2: 'v12-act2-ch7',
  done: 'v12-act2-done',
};

export const rawFixture = (stage: Stage): string =>
  readFileSync(new URL(`./fixtures/${FILES[stage]}.json`, import.meta.url), 'utf8');

const loaded = new Map<Stage, ColonyState>();
/** A colony of that stage, migrated, with the player here and the story quiet enough for calls. */
export function colony(stage: Stage): ColonyState {
  let s = loaded.get(stage);
  if (!s) {
    s = deserializeColony(rawFixture(stage));
    // Whatever was in flight when it was saved is put away: these tests are about calls.
    s.missions = [];
    s.aegis.attacks = [];
    s.campaign.attacks = {};
    s.campaign.chapterStartedAt = s.minute - 24 * 60;
    s.campaign.events.pending = null;
    if (s.campaign.act2) s.campaign.act2.boarding = 'repelled';
    for (const c of s.colonists) {
      delete c.injuredUntil;
      if (!c.soldier) continue;
      Object.assign(c.soldier, {
        missionId: null,
        woundedUntil: 0,
        fatigueUntil: 0,
        stationedAt: null,
      });
      delete c.soldier.homeAt;
      delete c.soldier.respecUntil;
      delete c.soldier.cinderUntil;
    }
    loaded.set(stage, s);
  }
  return markSeen(cloneState(s), s.minute);
}

/** The first act an archetype can be met in. */
export const stageOf = (a: ArchetypeId): Stage => (getArchetype(a).act === 1 ? 'act1' : 'act2');

/** Every pairing of an archetype with a twist it allows. */
export const PAIRINGS: readonly [ArchetypeId, TwistId][] = ARCHETYPES.flatMap((a) =>
  a.twists.map((t): [ArchetypeId, TwistId] => [a.id, t]),
);

/**
 * A colony with exactly one open call of this archetype and twist: campaign seeds are tried until the draw itself
 * gives it, so the call is one the game could really open.
 */
export function withCall(
  stage: Stage,
  archetype: ArchetypeId,
  twist: TwistId,
  from = 1,
): { s: ColonyState; call: Call } {
  for (let seed = from; seed < from + 600; seed++) {
    const s = colony(stage);
    s.seed = seed;
    s.calls = newCalls();
    // Act I's later archetypes come with their chapter.
    const def = getArchetype(archetype);
    if (s.campaign.act === def.act) s.campaign.chapter = Math.max(s.campaign.chapter, def.chapter);
    const call = openCall(s, s.minute, { archetype });
    if (call && call.archetype === archetype && call.twist === twist) return { s, call };
  }
  throw new Error(`no ${archetype} with ${twist} at ${stage}`);
}

export interface Gear {
  rank: RankId;
  weapon: number;
  armor: number;
}
/** What a sensible squad of the stage carries. */
export const STAGE_GEAR: Readonly<Record<Stage, Gear>> = {
  act1: { rank: 'private', weapon: 1, armor: 1 },
  act2: { rank: 'sergeant', weapon: 2, armor: 2 },
  done: { rank: 'sergeant', weapon: 2, armor: 2 },
};
export const SQUAD: readonly ClassId[] = ['rifleman', 'marksman', 'heavy', 'engineer', 'medic'];

/** Put a squad of the stage on the roster (the first soldiers there are, remade), and return their ids. */
export function squad(s: ColonyState, gear: Gear, classes: readonly ClassId[] = SQUAD): string[] {
  const list = s.colonists.filter((c) => c.soldier?.active && !c.named);
  if (list.length < classes.length) throw new Error('roster too small');
  return classes.map((classId, i) => {
    const c = list[i]!;
    Object.assign(c.soldier!, {
      classId,
      rank: gear.rank,
      weaponMark: gear.weapon,
      armorMark: gear.armor,
    });
    delete c.soldier!.picks;
    delete c.soldier!.weaponId;
    delete c.soldier!.attachments;
    delete c.soldier!.utility;
    c.settlementId = null;
    return c.id;
  });
}

export function launchCall(
  _s: ColonyState,
  call: Call,
  soldierIds: string[],
  extra: Partial<Extract<ColonyAction, { type: 'launchMission' }>> = {},
): ColonyAction {
  const a = getArchetype(call.archetype);
  return {
    type: 'launchMission',
    kind: a.kind,
    hex: call.hex,
    soldierIds,
    mode: 'auto',
    doctrine: a.silent ? 'silent' : 'standard',
    callId: call.id,
    ...extra,
  };
}

export function must(s: ColonyState, a: ColonyAction, minute = s.minute): ColonyState {
  const r = applyAction(s, a, minute);
  if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
  return r.state;
}

/** Simulate to `minute` in steps, the player here all along when `online`. */
export function run(
  s: ColonyState,
  minute: number,
  online = true,
): { s: ColonyState; events: ColonyEvent[] } {
  let state = s;
  const events: ColonyEvent[] = [];
  while (state.minute < minute) {
    const step = Math.min(minute, state.minute + 10);
    const r = simulate(online ? markSeen(cloneState(state), step) : state, step);
    state = r.state;
    events.push(...r.events);
  }
  return { s: state, events };
}
