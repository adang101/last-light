import { describe, expect, it } from 'vitest';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import type { ColonyState } from '../../src/shared/colony/types';
import { runActTwo } from './actTwoPlayer';
import type { ActTwoRun } from './actTwoPlayer';
import { at } from './actTwoStates';

/**
 * The M4g gate (bible: M4g Act II). A scripted player who finished Act I, three short sessions a day, plays Act II
 * from the Act I gate's end state: the four chapters, the Long Convoy and the Plough (capped at 50% on Auto, so it is
 * prepared for and fought for real: the battle engine, with real deaths). For every seed it finishes within 32 sessions (median 21 to 26), is never Hungry for a full hour,
 * touches at most two modes in every session, never sees Detection above 50, ends with at least 3 settlements and has
 * Sgt. Hale alive. Over all seeds, most sessions open with Detection below the cap (the player dampens as the act
 * teaches, and a colony that does not would fail this). Each seed is its own test so no single one is slow.
 */
const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const runs = new Map<number, ActTwoRun>();
/** A summary run by itself plays every seed first: long enough for that, not only for one. */
const ALL_SEEDS_MS = SEEDS.length * 20_000;
const runOf = (seed: number): ActTwoRun => {
  let r = runs.get(seed);
  if (!r) runs.set(seed, (r = runActTwo(seed)));
  return r;
};

describe('Act II gate: a player who finished Act I finishes Act II', () => {
  it.each(SEEDS)(
    'seed %i: finishes in time, fed, quiet enough, three settlements, Hale alive',
    (seed) => {
      const r = runOf(seed);
      expect(r.finishedSession).not.toBeNull();
      expect(r.finishedSession as number).toBeLessThanOrEqual(32);
      expect(r.longestHungry).toBeLessThan(60);
      // Every builder the player names is one the Build button could have named: no build is silently lost.
      expect(
        r.log.failures.filter(
          (f) =>
            (f.action === 'build' || f.action === 'upgrade') &&
            f.error !== 'colony.error.cannot_afford',
        ),
      ).toEqual([]);
      for (const x of r.sessions)
        expect(x.modes.length, `session ${x.index}`).toBeLessThanOrEqual(2);
      expect(r.maxDetection).toBeLessThanOrEqual(50);
      expect(r.state.eden.settlements.length).toBeGreaterThanOrEqual(3);
      expect(r.state.colonists.some((c) => c.named === 'hale')).toBe(true);
      const c = r.state.campaign;
      expect(c.flags).toEqual(
        expect.arrayContaining(['act_2_complete', 'plough_down', 'first_drop', 'wreck_chosen']),
      );
      expect(['strip', 'bury']).toContain(c.choices.wreck);
    },
    60_000,
  );

  it(
    'has a median of 21 to 26 sessions',
    () => {
      const sorted = SEEDS.map((s) => runOf(s).finishedSession as number).sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] as number;
      console.info(
        `Act II gate: finished in ${sorted[0]} to ${sorted.at(-1)} sessions (median ${median}) over ${sorted.length} seeds`,
      );
      const all = SEEDS.map(runOf);
      console.info(
        `Act II gate: longest Hungry spell ${Math.max(...all.map((r) => r.longestHungry))} min, Detection at most ${Math.max(...all.map((r) => r.maxDetection))}, modes a session at most ${Math.max(...all.flatMap((r) => r.sessions.map((x) => x.modes.length)))}, settlements at least ${Math.min(...all.map((r) => r.state.eden.settlements.length))}, Hale alive in ${all.filter((r) => r.state.colonists.some((c) => c.named === 'hale')).length} of ${all.length}; sessions ${sorted.join(' ')}`,
      );
      expect(median).toBeGreaterThanOrEqual(21);
      expect(median).toBeLessThanOrEqual(26);
    },
    ALL_SEEDS_MS,
  );

  it(
    'opens most sessions with Detection below the cap',
    () => {
      const all = SEEDS.map(runOf);
      const share = all.map((r) =>
        Math.round((100 * r.openedAt.filter((d) => d < 50).length) / r.openedAt.length),
      );
      const below = all.reduce((n, r) => n + r.openedAt.filter((d) => d < 50).length, 0);
      const sessions = all.reduce((n, r) => n + r.openedAt.length, 0);
      console.info(
        `Act II gate: Detection below the cap as ${below} of ${sessions} sessions open; by seed (%): ${share.sort((a, b) => a - b).join(' ')}`,
      );
      expect(below / sessions).toBeGreaterThan(0.55);
    },
    ALL_SEEDS_MS,
  );

  it(
    'fights the Plough for real',
    () => {
      const fights = SEEDS.flatMap((s) => runOf(s).fights);
      const won = fights.filter((f) => f.won).length;
      console.info(
        `Act II gate: the Plough won in ${won} of ${fights.length} battles, ${fights.reduce((n, f) => n + f.dead, 0)} soldiers lost`,
      );
      for (const s of SEEDS) expect(runOf(s).fights.at(-1)?.won, `seed ${s}`).toBe(true);
    },
    ALL_SEEDS_MS,
  );

  it(
    'opens the chapters in order, then the convoy and the Plough',
    () => {
      for (const seed of SEEDS) {
        const at = runOf(seed).chapterAt;
        const order = [5, 6, 7, 8].map((n) => at[n]!);
        expect(
          order.every((n) => n !== undefined),
          `seed ${seed}`,
        ).toBe(true);
        expect(
          [...order].sort((a, b) => a - b),
          `seed ${seed}`,
        ).toEqual(order);
        // the finale: the column or the Plough is seen after the fourth chapter (one visit can hold both)
        const finale = Math.min(at[9] ?? Infinity, at[10] ?? Infinity);
        expect(finale, `seed ${seed}`).toBeGreaterThanOrEqual(order[3]!);
        expect(finale, `seed ${seed}`).toBeLessThan(Infinity);
      }
    },
    ALL_SEEDS_MS,
  );
});

/** The colony just after the whole squad was lost to the Plough, hand-fought, gear and all. */
function wiped(seed: number): ColonyState {
  const s = at('plough', seed);
  const squad = s.colonists
    .filter((c) => c.soldier?.active && c.soldier.missionId === null && !c.soldier.stationedAt)
    .slice(0, 5);
  for (const c of squad) {
    Object.assign(c.soldier!, { woundedUntil: 0, fatigueUntil: 0 });
    delete c.injuredUntil;
  }
  const must = (from: ColonyState, a: Parameters<typeof applyAction>[1]): ColonyState => {
    const r = applyAction(from, a, from.minute);
    if (!r.ok) throw new Error(r.error);
    return r.state;
  };
  const sent = must(s, {
    type: 'launchMission',
    kind: 'assault',
    hex: s.campaign.sites.plough!,
    soldierIds: squad.map((c) => c.id),
    mode: 'manual',
  });
  const landed = simulate(sent, sent.missions[0]!.arriveAt).state;
  const m = landed.missions[0]!;
  const open = must(landed, { type: 'openBattle', missionId: m.id });
  open.minute += 20; // past the battle's floor
  return must(open, {
    type: 'reportBattle',
    missionId: m.id,
    result: {
      battleSeed: m.battleSeed,
      outcome: 'failure',
      soldiers: m.soldierIds.map((id) => ({
        id,
        hp: 0,
        maxHp: 10,
        wounded: false,
        dead: true,
        kills: 0,
      })),
    },
  });
}

describe('a lost Plough is not the end', () => {
  // Seed 4 did not win again while finished Sergeants held the Training Range's places.
  it.each([1, 2, 4, 7])(
    'seed %i: with the whole squad dead, another is raised and wins',
    (seed) => {
      const from = wiped(seed);
      const lostAt = from.minute;
      const r = runActTwo(seed, { from });
      expect(r.finishedSession).not.toBeNull();
      const days = (r.sessions.at(-1)!.minute - lostAt) / 1440;
      console.info(
        `Act II: back from a wipe, seed ${seed}: ${r.finishedSession} sessions (${days.toFixed(1)} days)`,
      );
      expect(r.finishedSession as number).toBeLessThanOrEqual(30);
    },
    120_000,
  );
});
