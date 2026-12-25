import { HAND_FIELD, HAND_FIELD_ACT_ONE } from '../../data/missions/balance';
import type { Pod } from '../../data/missions/garrison';
import { ENEMY_VALUE } from '../../data/missions/garrison';

/** Units no share takes off the field. */
const KEPT: ReadonlySet<string> = new Set(['kel_vas', 'plough_core', 'plough_leg']);

/**
 * The part of a garrison that is on the field of a hand-played battle: units are taken away, the strongest of the
 * strongest pod first, while the rest is still worth at least `share` of the whole. A pod left empty is gone; at least
 * one unit stays.
 */
export function handField(pods: readonly Pod[], share: number): Pod[] {
  const out = pods.map((p) => [...p]);
  const value = (p: readonly string[]) => p.reduce((n, id) => n + (ENEMY_VALUE[id] ?? 0), 0);
  // The share is of what can be taken: a boss's own strength is not weighed against its escort.
  let total = out.reduce((n, p) => n + value(p.filter((id) => !KEPT.has(id))), 0);
  const target = total * share;
  let units = out.reduce((n, p) => n + p.length, 0);
  while (total > target && units > 1) {
    let pod: string[] | undefined;
    for (const p of out) {
      if (!p.some((id) => !KEPT.has(id))) continue;
      if (!pod || value(p) > value(pod) || (value(p) === value(pod) && p.length > pod.length))
        pod = p;
    }
    if (!pod) break;
    let at = -1;
    pod.forEach((id, i) => {
      if (!KEPT.has(id) && (at < 0 || (ENEMY_VALUE[id] ?? 0) > (ENEMY_VALUE[pod[at]!] ?? 0)))
        at = i;
    });
    total -= ENEMY_VALUE[pod[at]!] ?? 0;
    pod.splice(at, 1);
    units--;
  }
  return out.filter((p) => p.length > 0);
}

/** The share of a garrison on the field, before scouting: by the kind of fight and the act. */
export const fieldShare = (kind: keyof typeof HAND_FIELD, actOne: boolean): number =>
  (actOne ? HAND_FIELD_ACT_ONE[kind] : undefined) ?? HAND_FIELD[kind];
