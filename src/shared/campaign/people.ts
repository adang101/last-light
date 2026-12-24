/**
 * The people the story brings aboard: Sgt. Kestrel Hale (a unique named soldier), the pod survivor, the story wake's
 * sleepers and event survivors. They are ordinary colonists from then on (one population).
 */
import {
  HALE_GRAVE_MINUTES,
  WAKE_NEEDED_MORALE,
  WAKE_SKILL_BONUS,
  WAKE_VOLUNTEER_MORALE,
  WAKE_VOLUNTEER_TRAIT,
} from '../../data/campaign/balance';
import { addFlag } from './state';
import { SKILL_MAX } from '../../data/colony/balance';
import { bedCountOf } from './beds';
import { autoAssignColonists } from '../colony/autoassign';
import { generateColonists } from '../colony/colonists';
import { SKILL_IDS } from '../colony/types';
import type { Colonist, ColonyEvent, ColonyState, SkillId, WakeChoice } from '../colony/types';
import { actOf } from '../aegis/footprint';
import { Rng, seedFromString } from '../rng';

export const HALE = 'hale';

/** The number the next colonist id takes (`c<n>`): one past the highest on the roll, so ids never clash. */
export const nextColonistNo = (s: Pick<ColonyState, 'colonists'>): number =>
  s.colonists.reduce((m, c) => Math.max(m, Number(/^c(\d+)$/.exec(c.id)?.[1] ?? 0)), 0) + 1;

/** The one named soldier of Act I. Her ranks and gear are those of a veteran sergeant. */
export function newHale(s: ColonyState): Colonist {
  return {
    id: `c${nextColonistNo(s)}`,
    givenKey: 'colonist.given.kestrel',
    familyKey: 'colonist.family.hale',
    age: 34,
    traits: ['loyal', 'grudge_holder', 'haunted'],
    skills: { engineering: 4, combat: 9, medicine: 3, agriculture: 2, command: 7 },
    morale: 70,
    roomId: null,
    building: false,
    locked: false,
    settlementId: null,
    named: HALE,
    soldier: {
      classId: 'rifleman',
      rank: 'sergeant',
      xp: 500,
      kills: 12,
      weaponMark: 2,
      armorMark: 2,
      active: true,
      missionId: null,
      woundedUntil: 0,
    },
  };
}

/** Is this colonist a named character the act will not let die? Sgt. Hale, in Acts I and II (her fate turns in III). */
export const isSpared = (
  s: Pick<ColonyState, 'aegis'>,
  c: Pick<Colonist, 'named'> | undefined,
): boolean => c?.named === HALE && actOf(s) <= 2;

/**
 * Hale would have died: she is gravely wounded instead, out for days. Returns true when she was spared (the caller
 * counts her injured, not dead). `events` may be undefined where the caller has none.
 */
export function spareHale(
  s: ColonyState,
  id: string,
  now: number,
  events?: ColonyEvent[],
): boolean {
  const c = s.colonists.find((x) => x.id === id);
  if (!isSpared(s, c) || !c) return false;
  const until = now + HALE_GRAVE_MINUTES;
  c.injuredUntil = Math.max(c.injuredUntil ?? 0, until);
  if (c.soldier) c.soldier.woundedUntil = Math.max(c.soldier.woundedUntil, until);
  c.roomId = null;
  events?.push({ type: 'story', minute: now, what: 'hale_wounded', id: c.id });
  return true;
}

/** Sgt. Hale comes aboard (once): returns her id, or null when she is already with the ship. */
export function joinHale(s: ColonyState, now: number, events: ColonyEvent[]): string | null {
  if (s.colonists.some((c) => c.named === HALE)) return null;
  const hale = newHale(s);
  s.colonists.push(hale);
  addFlag(s.campaign, 'hale_joined');
  events.push({ type: 'story', minute: now, what: 'hale_joined', id: hale.id });
  return hale.id;
}

/** Hale and the pod's survivor come aboard. Returns their ids. */
export function rescuePod(s: ColonyState, now: number, events: ColonyEvent[]): string[] {
  const ids: string[] = [];
  const hale = joinHale(s, now, events);
  if (hale !== null) ids.push(hale);
  const rng = new Rng(seedFromString(`${s.seed}:pod`));
  const survivors = generateColonists(rng, 1, nextColonistNo(s));
  for (const c of survivors) {
    s.colonists.push(c);
    ids.push(c.id);
  }
  events.push({ type: 'story', minute: now, what: 'pod_rescued', n: survivors.length + 1 });
  autoAssignColonists(s, new Set(ids));
  return ids;
}

/**
 * Beds free for a thaw: the ship's beds and every settlement's housing, less everyone who lives there and everyone a
 * standard wake is still thawing.
 */
export function freeBeds(s: ColonyState): number {
  return bedCountOf(s) - s.colonists.length - (s.military.hull.cryo_bay.thawing?.count ?? 0);
}

const topSkills = (c: Colonist): SkillId[] =>
  [...SKILL_IDS].sort((a, b) => c.skills[b] - c.skills[a]).slice(0, 2);

/**
 * Wake `count` sleepers. Those the ship needs come with sharper skills (+2 on their two best); the volunteers wake in
 * good heart, with a loyal streak. Seeded by the colony seed and the batch, so the same wake gives the same people.
 */
export function wakeBatch(
  s: ColonyState,
  choice: WakeChoice,
  count: number,
  batch: number,
  now: number,
  events: ColonyEvent[],
): string[] {
  const rng = new Rng(seedFromString(`${s.seed}:wake:${choice}:${batch}`));
  const fresh = generateColonists(rng, count, nextColonistNo(s));
  const made: Colonist[] = fresh.map((c) => {
    if (choice === 'needed') {
      const skills = { ...c.skills } as Record<SkillId, number>;
      for (const id of topSkills(c))
        skills[id] = Math.min(SKILL_MAX, skills[id] + WAKE_SKILL_BONUS);
      return { ...c, skills, morale: WAKE_NEEDED_MORALE };
    }
    const traits = c.traits.includes(WAKE_VOLUNTEER_TRAIT)
      ? c.traits
      : [...c.traits.slice(0, 2), WAKE_VOLUNTEER_TRAIT];
    return { ...c, traits, morale: WAKE_VOLUNTEER_MORALE };
  });
  s.colonists.push(...made);
  const ids = made.map((c) => c.id);
  events.push({ type: 'story', minute: now, what: 'wake_arrived', n: made.length });
  autoAssignColonists(s, new Set(ids));
  return ids;
}
