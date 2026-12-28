/** What time does to the craft: a Kindling's repair ends, and a run that is hit costs one of its escort. */
import { CRAFT_REPAIR_MINUTES } from '../../data/hangar/balance';
import { INJURY_MINUTES } from '../../data/eden/shuttle';
import type { ColonyEvent, ColonyState } from '../colony/types';
import { kindlingsOnPost, onPost } from './rules';

/** A repair that ends this minute: the Kindling is ready, stood down until a post is chosen. */
export function stepHangar(s: ColonyState, now: number, events: ColonyEvent[]): boolean {
  let changed = false;
  for (const k of s.hangar.kindlings) {
    if (k.status !== 'repair' || k.until > now) continue;
    k.status = 'ready';
    k.until = 0;
    events.push({ type: 'kindling_ready', minute: now, no: k.no });
    changed = true;
  }
  return changed;
}

/**
 * A run with an escort is hit. Damaged: one escort comes back damaged and is in repair. Lost: one escort is lost with
 * it. A Flint goes before a Kindling, the oldest first. A Kindling lost is lost for good; its crew comes home by pod,
 * and its pilot is hurt.
 */
export function hitEscort(s: ColonyState, lost: boolean, now: number, events: ColonyEvent[]): void {
  const flint = onPost(s, 'flint', 'escort', now)[0];
  const k = flint ? undefined : kindlingsOnPost(s, 'escort', now)[0];
  if (!flint && !k) return;
  const who = k ? { craft: 'kindling' as const, no: k.no } : { craft: 'flint' as const };
  if (!lost) {
    (flint ?? k)!.until = now + CRAFT_REPAIR_MINUTES;
    events.push({ type: 'escort_damaged', minute: now, ...who });
    return;
  }
  if (flint) s.hangar.craft.splice(s.hangar.craft.indexOf(flint), 1);
  else if (k) {
    const pilot = s.colonists.find((c) => c.id === k.pilot);
    if (pilot) {
      pilot.locked = false;
      pilot.injuredUntil = Math.max(pilot.injuredUntil ?? 0, now + INJURY_MINUTES);
    }
    k.status = 'lost';
    k.post = 'stood_down';
    k.pilot = null;
  }
  events.push({ type: 'escort_lost', minute: now, ...who });
}
