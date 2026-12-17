import { describe, expect, it } from 'vitest';
import { SALVAGE_CAP } from '../../src/data/colony/balance';
import { simulate } from '../../src/shared/colony/sim';
import { digSiteFinds } from '../../src/shared/research';
import { founded, hexOf, openRing, settle, setTerrain } from '../eden/helpers';

/** A founded base with 6 people and a crewed Dig Site on a held ring hex (the other hexes left as they are). */
function digSiteBase() {
  const { s, id } = founded(5, 0);
  settle(s, id, 6);
  s.resources.salvage = 0;
  const hex = openRing(s)[0]!;
  setTerrain(s, hex, 'flats');
  hexOf(s, hex).improvement = 'dig_site';
  if (!s.eden.settlements[0]!.held.includes(hex)) s.eden.settlements[0]!.held.push(hex);
  return { s, id, hex };
}

describe('salvage sources', () => {
  it('a crewed Dig Site finds 5 salvage in about one hour in five, seeded by the hex and the hour', () => {
    const { s, hex } = digSiteBase();
    const hours = 60;
    const r = simulate(s, hours * 60);
    const found = r.events.filter((e) => e.type === 'salvage_found' && e.source === 'dig_site');
    const expected = Array.from({ length: hours }, (_, h) => (h + 1) * 60).filter((m) =>
      digSiteFinds(s.seed, hex, m),
    ).length;
    expect(found).toHaveLength(expected);
    expect(r.state.resources.salvage).toBe(Math.min(SALVAGE_CAP, expected * 5));
    expect(expected).toBeGreaterThan(3);
    expect(expected).toBeLessThan(25);
  });

  it('a held vault gives 10 salvage every hour', () => {
    const { s, hex } = digSiteBase();
    hexOf(s, hex).improvement = undefined;
    delete hexOf(s, hex).improvement;
    hexOf(s, hex).feature = 'vault';
    const r = simulate(s, 5 * 60);
    expect(r.state.resources.salvage).toBe(50);
  });

  it('one jump equals any split, and the cap holds', () => {
    const { s } = digSiteBase();
    let split = s;
    for (let m = 1; m <= 40 * 60; m++) split = simulate(split, m).state;
    const jump = simulate(s, 40 * 60).state;
    expect(split.resources.salvage).toBe(jump.resources.salvage);
    expect(jump.resources.salvage).toBeLessThanOrEqual(SALVAGE_CAP);
  });
});

describe('the Tail turret', () => {
  it('brings 5 salvage down on every intercepted run, and nothing on a clear one', () => {
    const { s, id } = founded(2, 0);
    s.aegis.act = 5;
    s.aegis.tier = 5;
    settle(s, id, 2);
    s.eden.shuttle.upgrades = ['tail_turret'];
    s.resources.salvage = 0;
    const r = simulate(s, 60 * 1440);
    const hits = r.events.filter((e) => e.type === 'shuttle_intercepted').length;
    const runs = r.events.filter((e) => e.type === 'shuttle_run').length;
    expect(runs).toBeGreaterThan(20);
    expect(hits).toBeGreaterThan(0);
    expect(hits).toBeLessThan(runs);
    const turret = r.events.filter((e) => e.type === 'salvage_found' && e.source === 'turret');
    expect(turret.length).toBe(hits);
    expect(r.state.resources.salvage).toBe(Math.min(SALVAGE_CAP, hits * 5));
  });
});
