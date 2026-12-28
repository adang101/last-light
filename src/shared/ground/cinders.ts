/**
 * Cinders (M4e): soldiers trained in the Drop Bay's 12-hour course (they keep their class), who can be dropped in
 * pods into any hex whose region has no active Vigil. Sgt. Hale is the first Cinder. A drop that answers a counterattack's
 * warning adds the team's strength in full to the hex's garrison for that strike.
 */
import { CINDER_COURSE_MINUTES, DEFENSE_DROP_MAX } from '../../data/ground/balance';
import { SPIKES } from '../../data/signal/balance';
import type {
  ColonyAction,
  ColonyErrorKey,
  ColonyEvent,
  ColonyState,
  Colonist,
} from '../colony/types';
import { isAboard } from '../colony/colonists';
import { addSpike, regionOfHex } from '../signal/spikes';
import { fighting, soldierStrength } from '../missions/squad';
import { hexGarrison } from '../aegis/garrison';
import { notReady } from '../soldiers/readiness';
import { groundWarOn } from './effects';
import { dropBayTier, dropRefusal, isCinder } from './rules';

type Outcome = { error: ColonyErrorKey } | { ok: true; events: ColonyEvent[] };
const fail = (error: ColonyErrorKey): Outcome => ({ error });

/** `trainCinder`: start the 12-hour course for an aboard soldier. */
export function trainCinder(
  s: ColonyState,
  a: Extract<ColonyAction, { type: 'trainCinder' }>,
): Outcome {
  const c =
    typeof a.colonistId === 'string' ? s.colonists.find((x) => x.id === a.colonistId) : undefined;
  if (!c?.soldier?.active) return fail('colony.error.soldier_not_enlisted');
  if (!groundWarOn(s) || dropBayTier(s) === 0) return fail('colony.error.cinder_no_bay');
  if (isCinder(c)) return fail('colony.error.cinder_already');
  if ((c.soldier.cinderUntil ?? 0) > s.minute) return fail('colony.error.cinder_course');
  if (!isAboard(s, c)) return fail('colony.error.mission_busy');
  c.soldier.cinderUntil = s.minute + CINDER_COURSE_MINUTES;
  return { ok: true, events: [] };
}

/** Finish the courses that have run their 12 hours (one step of the ground war). */
export function stepCinderCourses(s: ColonyState, now: number, events: ColonyEvent[]): void {
  for (const c of s.colonists) {
    const rec = c.soldier;
    if (!rec || rec.cinderUntil === undefined || rec.cinderUntil > now) continue;
    delete rec.cinderUntil;
    rec.cinder = true;
    events.push({ type: 'cinder_trained', minute: now, colonistId: c.id });
  }
}

/** The strength a team of Cinders adds to a hex's garrison. */
export const teamStrength = (s: ColonyState, ids: readonly string[], now: number): number =>
  ids.reduce((n, id) => {
    const c = s.colonists.find((x) => x.id === id);
    return c?.soldier ? n + soldierStrength(fighting(c), now) : n;
  }, 0);

/**
 * `dropToDefend`: drop a Cinder team on the hex of an attack in its warning. Their strength is added to the
 * hex's garrison for that strike (`attack.garrison`, what Auto and the strip's odds use), they are committed to it like its
 * defenders, and they fight it by hand with the rest if the player defends. A drop counts against the Drop Bay's day.
 */
export function dropToDefend(
  s: ColonyState,
  a: Extract<ColonyAction, { type: 'dropToDefend' }>,
): Outcome {
  const atk = s.aegis.attacks.find((x) => x.id === a.attackId);
  if (!atk || atk.status !== 'warning' || atk.hex === null)
    return fail('colony.error.cinder_not_drop');
  if (!groundWarOn(s)) return fail('colony.error.cinder_no_bay');
  const ids = a.soldierIds;
  if (
    !Array.isArray(ids) ||
    ids.length < 1 ||
    ids.length > DEFENSE_DROP_MAX ||
    (atk.dropIds?.length ?? 0) > 0
  ) {
    return fail('colony.error.cinder_not_drop');
  }
  const crew: Colonist[] = [];
  for (const id of ids) {
    const c = typeof id === 'string' ? s.colonists.find((x) => x.id === id) : undefined;
    if (!c?.soldier?.active || crew.includes(c)) return fail('colony.error.unknown_colonist');
    if (!isCinder(c)) return fail('colony.error.cinder_not_cinder');
    if (!isAboard(s, c)) return fail('colony.error.mission_busy');
    const why = notReady(c.soldier, s.minute);
    if (why) return fail(why);
    crew.push(c);
  }
  // The column's beacon guides the pods down to a convoy ambush, Vigil or no Vigil (M4g).
  const refused = dropRefusal(s, atk.hex, s.minute, atk.story === 'convoy');
  if (refused) return fail(refused);
  const strength = teamStrength(s, ids, s.minute);
  // A warning saved without its garrison counts the one standing there now, not the drop team alone.
  const standing =
    atk.garrison !== undefined && atk.garrison > 0
      ? atk.garrison
      : hexGarrison(
          s,
          atk.hex,
          s.minute,
          undefined,
          s.colonists.filter((c) => atk.soldierIds.includes(c.id)),
        ).total;
  atk.garrison = standing + strength;
  atk.dropIds = [...ids];
  for (const c of crew) (c.soldier as NonNullable<Colonist['soldier']>).missionId = atk.id;
  atk.soldierIds = [...atk.soldierIds, ...ids.filter((id) => !atk.soldierIds.includes(id))];
  s.ground.drops.push(s.minute);
  const events: ColonyEvent[] = [
    { type: 'cinder_defense', minute: s.minute, attackId: atk.id, hex: atk.hex, strength },
  ];
  addSpike(s, 'cinder_drop', SPIKES.cinder_drop, s.minute, events, regionOfHex(s, atk.hex));
  return { ok: true, events };
}
