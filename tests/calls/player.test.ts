/**
 * The calls' player gate (bible: M4k). The gate players of both acts ignore Eden: their gates (tests/colony and
 * tests/campaign) run with calls opening and lapsing around them, and here they are checked on a few seeds with the
 * calls counted. A third player answers sensibly: it finishes Act II as soon or stronger, and never by more than a
 * quarter. `CALLS_FULL=1` measures all 24 seeds and prints them; the suite takes three.
 */
import { describe, expect, it } from 'vitest';
import type { ColonyEvent } from '../../src/shared/colony/types';
import { runActOne } from '../campaign/actOnePlayer';
import { runActTwo, startOf } from '../campaign/actTwoPlayer';
import type { ActTwoRun } from '../campaign/actTwoPlayer';
import { answerCalls } from './answering';

const FULL = process.env.CALLS_FULL === '1';
const SEEDS = Array.from({ length: FULL ? 24 : 3 }, (_, i) => i + 1);

const count = (events: readonly ColonyEvent[], type: ColonyEvent['type']): number =>
  events.filter((e) => e.type === type).length;

interface Pair {
  ignoring: ActTwoRun;
  answering: ActTwoRun;
  sent: number;
}
const runs = new Map<number, Pair>();
const pairOf = (seed: number): Pair => {
  let p = runs.get(seed);
  if (!p) {
    let sent = 0;
    const ignoring = runActTwo(seed);
    const answering = runActTwo(seed, {
      before: (s) => ((sent += answerCalls(s, undefined, 'before')), false),
      after: (s) => void (sent += answerCalls(s)),
    });
    runs.set(seed, (p = { ignoring, answering, sent }));
  }
  return p;
};

const xp = (r: ActTwoRun): number =>
  r.state.colonists.reduce((n, c) => n + (c.soldier?.xp ?? 0), 0);
const median = (list: number[]): number => {
  const s = [...list].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)]! + s[Math.ceil((s.length - 1) / 2)]!) / 2;
};
const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);

describe('players who ignore Eden', () => {
  it('finish Act I in its sessions with calls lapsing around them', () => {
    let opened = 0;
    for (const seed of [1, 2, 3]) {
      const r = runActOne(seed, { startMinute: startOf(seed) });
      opened += count(r.log.events, 'call_opened');
      expect(r.finishedSession, `seed ${seed}`).not.toBeNull();
      expect(r.finishedSession as number).toBeLessThanOrEqual(21);
      expect(r.longestHungry).toBeLessThan(60);
    }
    expect(opened).toBeGreaterThan(0);
  }, 60_000);

  it.each(SEEDS)(
    'finish Act II with calls lapsing around them (seed %i)',
    (seed) => {
      const r = pairOf(seed).ignoring;
      expect(count(r.log.events, 'call_opened')).toBeGreaterThan(0);
      expect(r.finishedSession).not.toBeNull();
      expect(r.longestHungry).toBeLessThan(60);
      expect(r.maxDetection).toBeLessThanOrEqual(50);
    },
    60_000,
  );
});

describe('a player who answers sensibly', () => {
  it.each(SEEDS)(
    'is never Hungry for it and answers some (seed %i)',
    (seed) => {
      const { answering, sent } = pairOf(seed);
      expect(sent).toBeGreaterThan(0);
      expect(answering.longestHungry).toBeLessThan(60);
      expect(answering.maxDetection).toBeLessThanOrEqual(50);
    },
    60_000,
  );

  it('finishes Act II as soon or stronger, and by no more than a quarter', () => {
    const all = SEEDS.map(pairOf);
    // A run that never finished counts as very late, so it cannot flatter the median.
    const finish = (r: ActTwoRun): number => r.finishedSession ?? 99;
    const ignoring = median(all.map((p) => finish(p.ignoring)));
    const answering = median(all.map((p) => finish(p.answering)));
    const strength = sum(all.map((p) => xp(p.answering))) / sum(all.map((p) => xp(p.ignoring)));
    console.info(
      `Calls player gate over ${SEEDS.length} seeds: median sessions ${ignoring} ignoring, ${answering} answering; ` +
        `soldier XP ${strength.toFixed(3)} times; calls answered ${sum(all.map((p) => p.sent))}; ` +
        all
          .map((p, i) => `${SEEDS[i]}:${p.ignoring.finishedSession}/${p.answering.finishedSession}`)
          .join(' '),
    );
    // Sooner or stronger, and not by more than a quarter either way of counting it.
    expect(answering < ignoring || strength > 1).toBe(true);
    expect(ignoring / answering).toBeLessThanOrEqual(1.25);
    expect(strength).toBeLessThanOrEqual(1.25);
    // And answering is no burden: the typical campaign is not slowed by more than a session or two.
    expect(answering).toBeLessThanOrEqual(ignoring + 2);
  }, 60_000);
});
