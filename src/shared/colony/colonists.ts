/** Seeded colonist generator and the worker contribution rule (bible: "M2 plan: colony prototype"). */
import { FAMILY_NAME_KEYS, GIVEN_NAME_KEYS } from '../../data/colony/names';
import { TRAITS } from '../../data/colony/traits';
import {
  FAST_BUILDER_SKILL,
  MORALE_START,
  SKILL_MAX,
  SKILL_NORM,
  TRAIT_MULT,
} from '../../data/colony/balance';
import type { Rng } from '../rng';
import { SKILL_IDS } from './types';
import type { Colonist, RoomDef, SkillId, SoldierRecord } from './types';

const AGE_MIN = 19;
const AGE_MAX = 58;
/** Chance that a colonist carries one room-specialist trait. */
const SPECIALIST_PERCENT = 45;
/** A "decent" worker for a room skill. */
const DECENT_SKILL = 6;
/** The generator guarantees below apply to rosters of at least this size. */
const ROSTER_GUARANTEE_SIZE = 20;
const MIN_FAST_BUILDERS = 2;
const WORKING_SKILLS: readonly SkillId[] = ['engineering', 'agriculture', 'medicine', 'command'];

const SPECIALIST_TRAITS = TRAITS.filter((t) => t.doublesIn !== undefined);
const FLAVOUR_TRAITS = TRAITS.filter((t) => t.doublesIn === undefined);

function rollSkills(rng: Rng): Record<SkillId, number> {
  const order = rng.shuffle(SKILL_IDS);
  const strongCount = rng.chance(50) ? 1 : 2;
  const skills = {} as Record<SkillId, number>;
  order.forEach((id, i) => {
    skills[id] = i < strongCount ? rng.int(7, SKILL_MAX) : rng.int(2, 6);
  });
  return skills;
}

function rollTraits(rng: Rng): string[] {
  const out: string[] = [];
  if (rng.chance(SPECIALIST_PERCENT)) out.push(rng.pick(SPECIALIST_TRAITS).id);
  for (const t of rng.shuffle(FLAVOUR_TRAITS)) {
    if (out.length >= 3) break;
    out.push(t.id);
  }
  return rng.shuffle(out);
}

/** Raise one skill on random colonists (never above SKILL_MAX) until `ok` colonists satisfy `has`. */
function ensure(
  rng: Rng,
  skillsList: Record<SkillId, number>[],
  skill: SkillId,
  min: number,
  need: number,
  lo: number,
  hi: number,
): void {
  const have = () => skillsList.filter((s) => s[skill] >= min).length;
  while (have() < need) {
    const lacking = skillsList.filter((s) => s[skill] < min);
    rng.pick(lacking)[skill] = Math.min(SKILL_MAX, rng.int(lo, hi));
  }
}

export function generateColonists(rng: Rng, count: number, idStart: number): Colonist[] {
  const used = new Set<string>();
  const out: Colonist[] = [];
  for (let i = 0; i < count; i++) {
    let givenKey = rng.pick(GIVEN_NAME_KEYS);
    let familyKey = rng.pick(FAMILY_NAME_KEYS);
    for (let tries = 0; used.has(`${givenKey}|${familyKey}`) && tries < 200; tries++) {
      givenKey = rng.pick(GIVEN_NAME_KEYS);
      familyKey = rng.pick(FAMILY_NAME_KEYS);
    }
    used.add(`${givenKey}|${familyKey}`);
    out.push({
      id: `c${idStart + i}`,
      givenKey,
      familyKey,
      age: rng.int(AGE_MIN, AGE_MAX),
      traits: rollTraits(rng),
      skills: rollSkills(rng),
      morale: MORALE_START,
      roomId: null,
      building: false,
      locked: false,
      settlementId: null,
    });
  }
  if (count >= ROSTER_GUARANTEE_SIZE) {
    // Mutable view of the freshly built skills; nothing else holds a reference yet.
    const skills = out.map((c) => c.skills as Record<SkillId, number>);
    ensure(
      rng,
      skills,
      'engineering',
      FAST_BUILDER_SKILL,
      MIN_FAST_BUILDERS,
      FAST_BUILDER_SKILL,
      SKILL_MAX,
    );
    for (const s of WORKING_SKILLS) ensure(rng, skills, s, DECENT_SKILL, 1, DECENT_SKILL, 8);
  }
  return out;
}

/** Skill ÷ SKILL_NORM, doubled by a matching trait. Morale is applied by the simulation. */
export function workerContribution(colonist: Colonist, room: RoomDef): number {
  if (!room.skill) return 0;
  const base = colonist.skills[room.skill] / SKILL_NORM;
  const doubled = colonist.traits.some(
    (id) => TRAITS.find((t) => t.id === id)?.doublesIn === room.id,
  );
  return base * (doubled ? TRAIT_MULT : 1);
}

export function colonistName(c: Colonist, t: (key: string) => string): string {
  return `${t(c.givenKey)} ${t(c.familyKey)}`;
}

/**
 * Is the colonist aboard the Ember and so part of the ship's crew? False for colonists living on Eden, for
 * those queued in the Shuttle Bay to go down, and for soldiers out on a mission (they take no ship jobs and are
 * not idle crew).
 */
export function isAboard(
  state: { eden: { shuttle: { down: readonly string[] } } },
  c: Pick<Colonist, 'id' | 'settlementId' | 'convoy' | 'onCall'> & {
    soldier?: Pick<SoldierRecord, 'missionId'> & {
      stationedAt?: string | null;
      homeAt?: number;
    };
  },
): boolean {
  return (
    c.settlementId === null &&
    c.convoy !== true &&
    c.onCall !== true &&
    !state.eden.shuttle.down.includes(c.id) &&
    (c.soldier?.missionId ?? null) === null &&
    (c.soldier?.stationedAt ?? null) === null &&
    c.soldier?.homeAt === undefined
  );
}

/** On the road with the Long Convoy (M4g), as a settler or as its escort: nowhere else until the column is in. */
export const onConvoy = (c: {
  convoy?: boolean;
  soldier?: { missionId: string | null };
}): boolean => c.convoy === true || c.soldier?.missionId === 'convoy';

/** Away with the convoy, or as a guest on a call (M4k): no post, no shuttle and no enlistment until they are back. */
export const onTheRoad = (c: Parameters<typeof onConvoy>[0] & { onCall?: boolean }): boolean =>
  onConvoy(c) || c.onCall === true;

/**
 * Can the colonist work on the ship (a builder, a crew member, a hand to send down)? Aboard and not on the soldier
 * roster: a soldier is aboard between missions but does not take ship jobs.
 */
export function isCrew(
  state: { eden: { shuttle: { down: readonly string[] } } },
  c: Pick<Colonist, 'id' | 'settlementId'> & {
    soldier?: Pick<SoldierRecord, 'missionId' | 'active'> & { stationedAt?: string | null };
  },
): boolean {
  return isAboard(state, c) && !c.soldier?.active;
}
