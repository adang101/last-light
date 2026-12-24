/** Steering a seeded roll in a test: find the mission id whose modifiers or event are the ones a test needs. */
import type { ModifierId } from '../../src/data/missions/modifiers';
import type { ColonyState, MissionKind } from '../../src/shared/colony/types';
import { rollModifiers } from '../../src/shared/ground/effects';
import { rollEvent } from '../../src/shared/ground/midMission';

/** Set `nextId` so the next mission launched rolls exactly these modifiers (`only`) or at least this one (`has`). */
export function nextRolls(
  s: ColonyState,
  kind: MissionKind,
  want: { has?: ModifierId; only?: readonly ModifierId[]; none?: ModifierId },
): void {
  for (let n = s.nextId; n < s.nextId + 5000; n++) {
    const mods = rollModifiers(s.seed, `m${n}`, kind);
    if (want.has && !mods.includes(want.has)) continue;
    if (want.none && mods.includes(want.none)) continue;
    if (
      want.only &&
      (mods.length !== want.only.length || !want.only.every((m) => mods.includes(m)))
    )
      continue;
    s.nextId = n;
    return;
  }
  throw new Error('no mission id rolls that');
}

/** Set `nextId` so the next auto mission draws an event (`event`) or none (`event: false`). */
export function nextEvent(
  s: ColonyState,
  kind: MissionKind,
  event: boolean,
  noAmbushSite = true,
): void {
  for (let n = s.nextId; n < s.nextId + 5000; n++) {
    const id = `m${n}`;
    const mods = rollModifiers(s.seed, id, kind);
    if (noAmbushSite && mods.includes('ambush_site')) continue;
    const drawn =
      rollEvent(s, { id, story: undefined, mode: 'auto', modifiers: mods, arriveAt: 100 }, 60) !==
      undefined;
    if (drawn === event) {
      s.nextId = n;
      return;
    }
  }
  throw new Error('no mission id draws that');
}
