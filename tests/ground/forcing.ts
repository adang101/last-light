/**
 * Steering a seeded roll in a test: what a launch rolls is seeded by the hex, the kind and the missions carried through
 * there (`rollKey`), so set that count to one whose modifiers or event are the ones a test needs.
 */
import type { ModifierId } from '../../src/data/missions/modifiers';
import type { ColonyState, MissionKind } from '../../src/shared/colony/types';
import { rollKey, rollModifiers } from '../../src/shared/ground/effects';
import { runKey } from '../../src/shared/ground/state';
import { rollEvent } from '../../src/shared/ground/midMission';

function search(s: ColonyState, at: string, fits: () => boolean, what: string): void {
  const from = s.ground.runs?.[at] ?? 0;
  for (let n = from; n < from + 5000; n++) {
    s.ground.runs = { ...(s.ground.runs ?? {}), [at]: n };
    if (fits()) return;
  }
  throw new Error(what);
}

/** Make the next mission at the hex roll exactly these modifiers (`only`) or at least this one (`has`). */
export function nextRolls(
  s: ColonyState,
  kind: MissionKind,
  hex: string,
  want: { has?: ModifierId; only?: readonly ModifierId[]; none?: ModifierId },
): void {
  search(
    s,
    runKey(kind, hex),
    () => {
      const mods = rollModifiers(s.seed, rollKey(s, kind, hex), kind);
      if (want.has && !mods.includes(want.has)) return false;
      if (want.none && mods.includes(want.none)) return false;
      return (
        !want.only || (mods.length === want.only.length && want.only.every((m) => mods.includes(m)))
      );
    },
    'no roll fits that',
  );
}

/** Make the next auto mission at the hex draw an event (`event`) or none (`event: false`). */
export function nextEvent(
  s: ColonyState,
  kind: MissionKind,
  hex: string,
  event: boolean,
  noAmbushSite = true,
): void {
  search(
    s,
    runKey(kind, hex),
    () => {
      const key = rollKey(s, kind, hex);
      const modifiers = rollModifiers(s.seed, key, kind);
      if (noAmbushSite && modifiers.includes('ambush_site')) return false;
      const m = { id: 'm1', story: undefined, mode: 'auto' as const, modifiers, arriveAt: 100 };
      return (rollEvent(s, m, 60, key) !== undefined) === event;
    },
    'no roll draws that',
  );
}
