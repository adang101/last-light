/**
 * Incident pace (M4c; bible: "Incident pace (M4c)"): over 30 simulated days and 8 seeds, with the player always here
 * (the worst case, since offline boardings wait like counterattacks) and Pressure at 0, the strikes a day (a lance fired
 * or a boarding craft launched, blocked or not) stay within 20% of the table, and a ship with a staffed Shield Array
 * and Point Defense takes at most half of them as incidents in a room, with no server day of more than 4.
 */
import { describe, expect, it } from 'vitest';
import type { ColonyEvent } from '../../src/shared/colony/types';
import { playOnline, scenario, tendShip } from './scenarios';

const DAYS = 30;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

interface Row {
  name: string;
  act: 1 | 2;
  tier: number;
  vigils: string[];
  chapter?: number;
  /** Expected strikes a day, and the shares that are lances and boardings. */
  expected: number;
  lances: number;
  boardings: number;
}

const ROWS: Row[] = [
  {
    name: 'Act I, v1, Alert 1',
    act: 1,
    tier: 1,
    vigils: ['v1'],
    expected: 0.45,
    lances: 0.45,
    boardings: 0,
  },
  {
    name: 'Act I, v1, Alert 2',
    act: 1,
    tier: 2,
    vigils: ['v1'],
    expected: 0.6,
    lances: 0.6,
    boardings: 0,
  },
  {
    name: 'Act II before chapter 7, v1 v2, Alert 2',
    act: 2,
    tier: 2,
    vigils: ['v1', 'v2'],
    chapter: 6,
    expected: 1.2,
    lances: 1.2,
    boardings: 0,
  },
  {
    name: 'Act II before chapter 7, v1 v2, Alert 3',
    act: 2,
    tier: 3,
    vigils: ['v1', 'v2'],
    chapter: 6,
    expected: 1.5,
    lances: 1.5,
    boardings: 0,
  },
  {
    name: 'Act II after chapter 7, v2, Alert 2',
    act: 2,
    tier: 2,
    vigils: ['v2'],
    chapter: 7,
    expected: 0.8,
    lances: 0.6,
    boardings: 0.2,
  },
  {
    name: 'Act II after chapter 7, v2, Alert 3',
    act: 2,
    tier: 3,
    vigils: ['v2'],
    chapter: 7,
    expected: 1.2,
    lances: 0.75,
    boardings: 0.45,
  },
];

interface Tally {
  lances: number;
  boardings: number;
  reachedRoom: number;
  incidentsByDay: Map<number, number>;
}

function measure(row: Row): Tally {
  const t: Tally = { lances: 0, boardings: 0, reachedRoom: 0, incidentsByDay: new Map() };
  for (const seed of SEEDS) {
    const s = scenario({
      seed,
      act: row.act,
      tier: row.tier,
      vigils: row.vigils,
      chapter: row.chapter,
      defended: true,
    });
    const start = s.minute;
    const run = playOnline(s, DAYS, { step: 10, tend: tendShip });
    const day = (e: ColonyEvent): number => Math.floor((e.minute - start) / 1440) + seed * 100;
    for (const e of run.events) {
      if (e.type === 'lance_hit') {
        t.lances++;
        if (!e.blocked) t.reachedRoom++;
      } else if (e.type === 'boarding_launched') {
        t.boardings++;
        if (!e.stopped) t.reachedRoom++;
      } else if (e.type === 'incident_started') {
        t.incidentsByDay.set(day(e), (t.incidentsByDay.get(day(e)) ?? 0) + 1);
      }
    }
  }
  return t;
}

describe('incident pace over a simulated month', () => {
  for (const row of ROWS) {
    it(`${row.name}: about ${row.expected} strikes a day, at most half reaching a room`, () => {
      const t = measure(row);
      const perDay = (n: number): number => n / (DAYS * SEEDS.length);
      const strikes = perDay(t.lances + t.boardings);
      expect(strikes).toBeGreaterThan(row.expected * 0.8);
      expect(strikes).toBeLessThan(row.expected * 1.2);
      expect(perDay(t.lances)).toBeGreaterThan(row.lances * 0.8);
      expect(perDay(t.lances)).toBeLessThan(row.lances * 1.2);
      if (row.boardings === 0) expect(t.boardings).toBe(0);
      else {
        expect(perDay(t.boardings)).toBeGreaterThan(row.boardings * 0.8);
        expect(perDay(t.boardings)).toBeLessThan(row.boardings * 1.2);
      }
      // A staffed Shield Array and Point Defense (both tier 1) turn at most half the strikes into incidents.
      expect(t.reachedRoom / (t.lances + t.boardings)).toBeLessThanOrEqual(0.5);
      expect(Math.max(0, ...t.incidentsByDay.values())).toBeLessThanOrEqual(4);
    }, 120_000);
  }
});
