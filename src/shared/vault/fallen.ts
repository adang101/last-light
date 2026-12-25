/**
 * The fallen (M4c; bible: "Chapel and Memorial"): everyone the ship loses goes on the Memorial Wall with the cause and
 * the minute, and a standing Chapel lifts the survivors' morale. Shared by boarders, the shuttle, missions and defenses.
 */
import { MORALE_MAX } from '../../data/colony/balance';
import { returnGear } from '../soldiers/gear';
import { SKILL_IDS } from '../colony/types';
import type { Colonist, ColonyEvent, ColonyState, FallenCause, SkillId } from '../colony/types';
import { chapelBonus } from './defense';

/** Put a colonist on the Memorial Wall (they must already be gone from, or about to leave, the roster) and lift morale. */
export function recordFallen(
  s: ColonyState,
  c: Pick<Colonist, 'id' | 'givenKey' | 'familyKey'> & Partial<Pick<Colonist, 'skills'>>,
  cause: FallenCause,
  now: number,
): void {
  if (s.vault.fallen.some((f) => f.id === c.id)) return;
  const skills = c.skills;
  let best: SkillId | undefined;
  if (skills) {
    best = SKILL_IDS[0];
    for (const id of SKILL_IDS) if (skills[id] > skills[best as SkillId]) best = id;
  }
  s.vault.fallen.push({
    id: c.id,
    givenKey: c.givenKey,
    familyKey: c.familyKey,
    cause,
    minute: now,
    ...(best ? { skill: best } : {}),
  });
  const bonus = chapelBonus(s);
  if (bonus > 0) {
    for (const o of s.colonists) {
      if (o.id !== c.id) o.morale = Math.min(MORALE_MAX, o.morale + bonus);
    }
  }
}

/**
 * Kill a colonist aboard: they leave the colony (their gear goes back to the armory), their place in any answer is
 * freed, and they go on the Memorial Wall. Callers decide whether a death is allowed (online, not Act I).
 */
export function killColonist(
  s: ColonyState,
  c: Colonist,
  cause: FallenCause,
  roomId: string,
  now: number,
  events: ColonyEvent[],
): void {
  if (c.soldier) returnGear(s, c.soldier);
  s.colonists = s.colonists.filter((x) => x.id !== c.id);
  s.vault.responders = s.vault.responders.filter((r) => r.id !== c.id);
  s.vault.armed = s.vault.armed.filter((id) => id !== c.id);
  recordFallen(s, c, cause, now);
  events.push({ type: 'crew_died', minute: now, colonistId: c.id, roomId, cause });
}
