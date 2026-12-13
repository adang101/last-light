import { describe, expect, it, vi } from 'vitest';
import {
  FAST_BUILDER_SKILL,
  MORALE_START,
  SKILL_MAX,
  SKILL_MIN,
} from '../../src/data/colony/balance';
import { ROOMS, getRoomDef } from '../../src/data/colony/rooms';
import { TRAITS } from '../../src/data/colony/traits';
import {
  colonistName,
  generateColonists,
  workerContribution,
} from '../../src/shared/colony/colonists';
import { SKILL_IDS } from '../../src/shared/colony/types';
import type { Colonist } from '../../src/shared/colony/types';
import { Rng } from '../../src/shared/rng';

vi.setConfig({ testTimeout: 60_000 });

const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);
const gen = (seed: number, n = 20, start = 1) => generateColonists(new Rng(seed), n, start);

describe('generateColonists', () => {
  it('is deterministic and advances the rng', () => {
    expect(gen(42)).toEqual(gen(42));
    expect(gen(42)).not.toEqual(gen(43));
    const rng = new Rng(5);
    const before = rng.getState();
    generateColonists(rng, 3, 1);
    expect(rng.getState()).not.toBe(before);
  });

  it('assigns ids from idStart and sane defaults', () => {
    const list = gen(1, 5, 30);
    expect(list.map((c) => c.id)).toEqual(['c30', 'c31', 'c32', 'c33', 'c34']);
    for (const c of list) {
      expect(c.morale).toBe(MORALE_START);
      expect(c.roomId).toBeNull();
      expect(c.building).toBe(false);
      expect(c.locked).toBe(false);
    }
  });

  it('keeps ages, skills, traits and names within the rules', () => {
    const traitIds = new Set(TRAITS.map((t) => t.id));
    for (const seed of SEEDS) {
      const list = gen(seed);
      const names = new Set<string>();
      for (const c of list) {
        expect(c.age).toBeGreaterThanOrEqual(19);
        expect(c.age).toBeLessThanOrEqual(58);
        expect(c.traits).toHaveLength(3);
        expect(new Set(c.traits).size).toBe(3);
        expect(c.traits.every((t) => traitIds.has(t))).toBe(true);
        const specialists = c.traits.filter((t) => TRAITS.find((d) => d.id === t)?.doublesIn);
        expect(specialists.length).toBeLessThanOrEqual(1);
        for (const s of SKILL_IDS) {
          expect(c.skills[s]).toBeGreaterThanOrEqual(SKILL_MIN);
          expect(c.skills[s]).toBeLessThanOrEqual(SKILL_MAX);
        }
        names.add(`${c.givenKey}|${c.familyKey}`);
      }
      expect(names.size).toBe(list.length);
    }
  });

  it('gives each colonist one or two strong skills, the rest mostly 2-6', () => {
    for (const seed of SEEDS.slice(0, 100)) {
      for (const c of gen(seed)) {
        const strong = SKILL_IDS.filter((s) => c.skills[s] >= 7).length;
        expect(strong).toBeGreaterThanOrEqual(1);
        expect(strong).toBeLessThanOrEqual(3); // roster fix-ups may add one
      }
    }
  });

  it('averages about 5 across a population', () => {
    let sum = 0;
    let n = 0;
    for (const seed of SEEDS) {
      for (const c of gen(seed)) {
        for (const s of SKILL_IDS) {
          sum += c.skills[s];
          n++;
        }
      }
    }
    const avg = sum / n;
    expect(avg).toBeGreaterThan(4.6);
    expect(avg).toBeLessThan(5.8);
  });

  it('guarantees builders and decent workers in a 20-colonist roster', () => {
    for (const seed of SEEDS) {
      const list = gen(seed);
      expect(
        list.filter((c) => c.skills.engineering >= FAST_BUILDER_SKILL).length,
      ).toBeGreaterThanOrEqual(2);
      for (const room of ROOMS) {
        if (!room.skill) continue;
        const skill = room.skill;
        expect(
          list.some((c) => c.skills[skill] >= 6),
          `${room.id} seed ${seed}`,
        ).toBe(true);
      }
    }
  });

  it('offers every specialist trait across the population', () => {
    const seen = new Set<string>();
    for (const seed of SEEDS.slice(0, 50))
      for (const c of gen(seed)) c.traits.forEach((t) => seen.add(t));
    for (const t of TRAITS) expect(seen.has(t.id), t.id).toBe(true);
  });
});

describe('workerContribution', () => {
  const base: Colonist = {
    ...gen(1, 1)[0]!,
    traits: ['haunted', 'night_owl', 'loyal'],
    skills: { engineering: 5, combat: 10, medicine: 10, agriculture: 10, command: 1 },
  };
  const withTrait = (trait: string, skills = base.skills): Colonist => ({
    ...base,
    traits: [trait, 'night_owl', 'loyal'],
    skills,
  });

  it('is skill / 5 for the room skill', () => {
    expect(workerContribution(base, getRoomDef('reactor'))).toBe(1);
    expect(workerContribution(base, getRoomDef('hydroponics'))).toBe(2);
    expect(workerContribution(base, getRoomDef('mess_hall'))).toBeCloseTo(0.2);
    expect(workerContribution(base, getRoomDef('lab'))).toBe(2);
  });

  it('doubles for a matching trait only', () => {
    expect(workerContribution(withTrait('born_farmer'), getRoomDef('hydroponics'))).toBe(4);
    expect(workerContribution(withTrait('born_farmer'), getRoomDef('lab'))).toBe(2);
    expect(workerContribution(withTrait('steady_hands'), getRoomDef('reactor'))).toBe(2);
    expect(workerContribution(withTrait('steady_hands'), getRoomDef('mine_shaft'))).toBe(1);
  });

  it('is 0 for rooms without a skill and ignores morale', () => {
    expect(workerContribution(base, getRoomDef('quarters'))).toBe(0);
    expect(workerContribution(base, getRoomDef('storage_depot'))).toBe(0);
    expect(workerContribution({ ...base, morale: 0 }, getRoomDef('reactor'))).toBe(1);
  });
});

describe('colonistName', () => {
  it('joins translated given and family names', () => {
    const c = gen(3, 1)[0]!;
    const t = (k: string) => `<${k}>`;
    expect(colonistName(c, t)).toBe(`<${c.givenKey}> <${c.familyKey}>`);
  });
});
