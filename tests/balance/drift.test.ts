/**
 * Fast guards against the balance drifting unseen (M4h). The full measure is `npm run balance:act2`; these hold what a
 * few seconds can hold: the maps the numbers were measured on, a small pooled sample of calls fought by hand, and no
 * row of the committed report out of its band but the known one.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import { ARCHETYPES } from '../../src/data/calls';
import { seedFromString } from '../../src/shared/rng';
import { contact, fightCall } from '../calls/fight';
import { STAGE_GEAR, stageOf } from '../calls/helpers';
import { won } from '../calls/winnable';
import { CALL_HAND, margin } from './bands';

const fingerprint = (i: number): string => {
  const a = ARCHETYPES[i]!;
  const b = buildMissionBattle(contact(a.id, a.twists[0]!), {});
  const units = b.units.map((u) => `${u.defId}@${u.pos.x},${u.pos.y}`);
  return seedFromString(JSON.stringify([b.grid.tiles, units])).toString(16);
};

/** One call of each kind, on the map it was measured on. */
const MAPS: Readonly<Record<string, string>> = {
  pod_beacon: 'ba9fd308',
  supply_column: '528d43d6',
  downed_drone: '1e2baeef',
  precursor_cache: 'b6195b86',
  listening_post: '5e088eee',
  cut_off_crew: '6aa32aa8',
  garrison_relief: '5c8e756d',
  courier_hunt: '7d92e8e',
  storm_salvage: '2e200998',
  quiet_ground: 'fb047491',
};

describe('the maps the balance was measured on', () => {
  it('are still the maps the game builds', () => {
    const now = Object.fromEntries(ARCHETYPES.map((a, i) => [a.id, fingerprint(i)]));
    // Meant to change them? Re-run `npm run balance:act2`, commit its report, then copy the new figures here.
    expect(now).toEqual(MAPS);
  }, 60_000);
});

/** Fights of each kind, over its first twists. */
const EACH = 4;
const wins = new Map<number, number>();
const winsOf = (i: number): number => {
  let n = wins.get(i);
  if (n === undefined) {
    const a = ARCHETYPES[i]!;
    const stage = stageOf(a.id);
    n = 0;
    for (let k = 0; k < EACH; k++) {
      const twist = a.twists[k % a.twists.length]!;
      const spec = contact(a.id, twist, stage, STAGE_GEAR[stage], 1 + (k + 1) * 37);
      if (won(fightCall(spec, (k + 1) * 101).state)) n++;
    }
    wins.set(i, n);
  }
  return n;
};

describe('calls by hand stay in their band, taken together', () => {
  it.each([0, 2, 4, 6, 8])(
    'fights kinds %i and the next',
    (i) => {
      expect(winsOf(i) + winsOf(i + 1)).toBeGreaterThan(0);
    },
    60_000,
  );

  it('wins between the bounds over forty fights', () => {
    const total = ARCHETYPES.reduce((n, _, i) => n + winsOf(i), 0);
    const fights = ARCHETYPES.length * EACH;
    const percent = Math.round((100 * total) / fights);
    console.info(`Calls drift sample: ${total} of ${fights} (${percent}%)`);
    expect(percent).toBeGreaterThanOrEqual(CALL_HAND.least - margin(CALL_HAND.least, fights));
    expect(percent).toBeLessThanOrEqual(CALL_HAND.most + margin(CALL_HAND.most, fights));
  }, 300_000);
});

describe('the committed balance report', () => {
  it('has no row out of its band but the three known: Act I gather and defense too easy, Act II gather too hard', () => {
    const report = readFileSync(new URL('../../docs/balance-report.md', import.meta.url), 'utf8');
    const out = report
      .split('\n')
      .filter((l) => l.startsWith('|') && l.includes('**out**'))
      .map((l) => l.split('|')[1]!.trim());
    expect(report).toContain('## Calls, by hand and on Auto');
    expect(out).toEqual(['act1 gather', 'act1 defense', 'act2 gather']);
  });
});
