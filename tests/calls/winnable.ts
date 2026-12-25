/**
 * The winnability gate (bible: M4k): a call fought in the real battle engine by the scripted battle player with a
 * sensible squad of the stage it first comes in (Act I: five Privates in Mk I; Act II: five Sergeants in Mk II). A false
 * call is fought as bait. Fights are slow, so the suite takes one pairing of each archetype (`SAMPLE`, with a battle
 * seed known to win tried first). `CALLS_FULL=1` fights every pairing with `CALLS_SEEDS` battle seeds (6 unless set)
 * and prints the counts; it is split over two files so they run side by side.
 */
import { describe, expect, it } from 'vitest';
import { survivorsSaved } from '../../src/shared/battle';
import type { BattleState } from '../../src/shared/battle';
import type { ArchetypeId, TwistId } from '../../src/data/calls';
import { contact, fightCall } from './fight';
import { PAIRINGS } from './helpers';

const FULL = process.env.CALLS_FULL === '1';
const SEEDS = Array.from({ length: 6 }, (_, i) => (i + 1) * 101);
const FULL_COUNT = Number(process.env.CALLS_SEEDS ?? 6);

/** One pairing of each archetype, and a seed it is known to be won with. */
const SAMPLE: readonly [ArchetypeId, TwistId, number][] = [
  ['pod_beacon', 'guest', 101],
  ['supply_column', 'second_wave', 101],
  ['downed_drone', 'already_looted', 202],
  ['precursor_cache', 'second_wave', 101],
  ['listening_post', 'scattered', 202],
  ['cut_off_crew', 'guest', 101],
  ['garrison_relief', 'borrowed_ground', 101],
  ['courier_hunt', 'scattered', 303],
  ['storm_salvage', 'borrowed_ground', 101],
  ['quiet_ground', 'guest', 101],
];

/** A victory, and on a map with people, at least one of them brought out: with none the call has failed. */
export const won = (state: BattleState): boolean =>
  state.outcome === 'victory' && (!state.survivors?.length || survivorsSaved(state) > 0);

export function winnable(part: number): void {
  const list: readonly [ArchetypeId, TwistId, number?][] = FULL ? PAIRINGS : SAMPLE;
  const mine = list.filter((_, i) => i % 2 === part);
  describe(`calls can be won (part ${part + 1} of 2)`, () => {
    it.each(mine)(
      '%s with %s',
      (archetype, twist, known) => {
        const spec = contact(archetype, twist);
        const seeds = FULL
          ? SEEDS.slice(0, FULL_COUNT)
          : [...new Set([...(known === undefined ? [] : [known]), ...SEEDS])];
        let wins = 0;
        let fought = 0;
        let quickest: { seed: number; turns: number } | null = null;
        for (const seed of seeds) {
          const f = fightCall(spec, seed);
          fought++;
          if (!won(f.state)) continue;
          wins++;
          if (!quickest || f.turns < quickest.turns) quickest = { seed, turns: f.turns };
          if (!FULL) break;
        }
        if (FULL) {
          console.info(
            `WIN ${archetype} ${twist} ${wins}/${fought} seed ${quickest?.seed} turns ${quickest?.turns}`,
          );
        }
        expect(wins).toBeGreaterThan(0);
      },
      FULL ? 600_000 : 60_000,
    );
  });
}
