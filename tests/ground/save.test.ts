import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COLONY_VERSION, GROUND_WAR_ROOMS } from '../../src/data/colony/balance';
import { deserializeColony, serializeColony } from '../../src/shared/colony/state';
import { migrateColony } from '../../src/shared/colony/migrate';
import { simulate } from '../../src/shared/colony/sim';
import { newGround } from '../../src/shared/ground/state';

const load = (name: string): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL(`../missions/fixtures/${name}.json`, import.meta.url), 'utf8'));
const DAY = 1440;

describe('save v10: the ground war', () => {
  it('is the version', () => {
    expect(COLONY_VERSION).toBeGreaterThanOrEqual(10);
  });

  it('brings a v9 Act II save in with an empty ground state and the three rooms open', () => {
    const raw = load('v9-act2');
    expect(raw.version).toBe(9);
    const s = migrateColony(raw);
    expect(s.version).toBe(COLONY_VERSION);
    expect(s.ground).toEqual(newGround());
    for (const g of GROUND_WAR_ROOMS) expect(s.vault.unlocks).toContain(g);
    // nothing the save had is lost, and it plays on, round-trips and migrates the same twice
    expect(s.colonists.map((c) => c.id)).toEqual(
      (raw.colonists as { id: string }[]).map((c) => c.id),
    );
    const later = simulate(s, s.minute + DAY).state;
    expect(deserializeColony(serializeColony(later))).toEqual(later);
    expect(migrateColony(raw)).toEqual(s);
    expect(migrateColony(JSON.stringify(raw))).toEqual(s);
  }, 60_000);

  it('leaves a v9 Act I save with its rooms closed', () => {
    const s = migrateColony(load('v9-act1-early'));
    expect(s.ground).toEqual(newGround());
    for (const g of GROUND_WAR_ROOMS) expect(s.vault.unlocks).not.toContain(g);
    expect(s.missions.every((m) => m.modifiers === undefined && m.event === undefined)).toBe(true);
  });

  it('a later v9 Act II save migrates too', () => {
    const s = migrateColony(load('v9-act2-later'));
    expect(s.version).toBe(COLONY_VERSION);
    expect(s.vault.unlocks).toContain('drop_bay');
  });
});
