/**
 * Enlisting (pure): which crew can be drafted, how well each fits a class, and the cost of doing it. The colony
 * rules decide who may enlist (`canPerform`); this only ranks the crew and words the answer. Enlisting takes a colonist
 * off their ship job: the picker and the confirm sheet say which one.
 */
import { CLASSES } from '../../data';
import { t } from '../../i18n';
import { canPerform, isCrew } from '../../shared/colony';
import type { ColonyErrorKey, ColonyState, Colonist, SkillId } from '../../shared/colony';
import { colonistName } from '../../shared/colony/colonists';
import type { ClassId, RankId } from '../../shared/types';
import { jobText } from '../colony/colonyText';

/**
 * The skills that make a good soldier of each class, with a weight for each (first pass: the colony has five skills
 * and no combat ones beyond Combat, so each class leans on the nearest). Fit is the weighted average of the levels.
 */
export const CLASS_SKILLS: Readonly<Record<ClassId, readonly (readonly [SkillId, number])[]>> = {
  rifleman: [
    ['combat', 2],
    ['command', 1],
  ],
  marksman: [
    ['combat', 3],
    ['command', 1],
  ],
  heavy: [
    ['combat', 2],
    ['engineering', 1],
  ],
  engineer: [
    ['engineering', 3],
    ['combat', 1],
  ],
  medic: [
    ['medicine', 3],
    ['combat', 1],
  ],
  scout: [
    ['combat', 2],
    ['agriculture', 1],
  ],
};

/** The order the class tabs and the picker list the classes in. */
export const CLASS_ORDER: readonly ClassId[] = CLASSES.map((c) => c.id);

/** How well a colonist's skills suit a class, 0 to 10 (one decimal). */
export function classFit(c: Pick<Colonist, 'skills'>, classId: ClassId): number {
  const parts = CLASS_SKILLS[classId];
  const total = parts.reduce((n, [, w]) => n + w, 0);
  const sum = parts.reduce((n, [skill, w]) => n + c.skills[skill] * w, 0);
  return Math.round((sum / total) * 10) / 10;
}

export interface EnlistCandidate {
  id: string;
  name: string;
  classId: ClassId;
  fit: number;
  /** "Combat 8, Command 4": the skills that matter for the class, with the colonist's levels. */
  skills: string;
  /** The ship job they would leave ("Hydroponics", or "Idle"). */
  job: string;
  /** A returning veteran keeps their class and rank. */
  veteran: { classId: ClassId; rank: RankId } | null;
  enabled: boolean;
  reasonKey?: ColonyErrorKey;
}

const skillsText = (c: Colonist, classId: ClassId): string =>
  CLASS_SKILLS[classId]
    .map(([skill]) => `${t(`skill.${skill}.name`)} ${c.skills[skill]}`)
    .join(', ');

/**
 * The crew who could enlist as a class, best fit first. A veteran who stood down comes back as they were (their
 * class is kept), and is listed first under every class. Colonists the rules refuse (a builder at work) are listed
 * last with the rule's reason.
 */
export function enlistCandidates(
  state: ColonyState,
  classId: ClassId,
  minute: number,
): EnlistCandidate[] {
  const out: EnlistCandidate[] = [];
  for (const c of state.colonists) {
    if (!isCrew(state, c)) continue;
    const vet = c.soldier && !c.soldier.active ? c.soldier : null;
    const as = vet ? vet.classId : classId;
    const check = canPerform(state, { type: 'enlist', colonistId: c.id, classId: as }, minute);
    out.push({
      id: c.id,
      name: colonistName(c, t),
      classId: as,
      fit: classFit(c, as),
      skills: skillsText(c, as),
      job: jobText(state, c),
      veteran: vet ? { classId: vet.classId, rank: vet.rank } : null,
      enabled: check.ok,
      ...(check.ok ? {} : { reasonKey: check.error }),
    });
  }
  return out.sort(
    (a, b) =>
      Number(b.enabled) - Number(a.enabled) ||
      Number(!!b.veteran) - Number(!!a.veteran) ||
      b.fit - a.fit ||
      a.name.localeCompare(b.name),
  );
}

/** The enlist action for a colonist and class. */
export const enlistAction = (colonistId: string, classId: ClassId) =>
  ({ type: 'enlist', colonistId, classId }) as const;
