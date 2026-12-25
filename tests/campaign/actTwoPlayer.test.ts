/**
 * The Act II scripted player's own rules: it builds with the builder the Build button would pick, whatever ran before
 * it, and counts beds as the game does, so it does not fill the decks with Quarters for people who live on Eden.
 */
import { describe, expect, it } from 'vitest';
import { bedCount } from '../../src/shared/colony/core';
import { createColony } from '../../src/shared/colony/state';
import { Rng } from '../../src/shared/rng';
import { newLog } from '../colony/idlePlayer';
import { AS_THE_APP_DOES, builderRules, newPlayerSession } from '../colony/newPlayer';
import { actOneEnd, runActTwo } from './actTwoPlayer';

describe('the Act II player', () => {
  it('plays a seed the same way whatever rule an earlier test left behind', () => {
    const from = actOneEnd(4);
    const play = (strict: boolean) => {
      builderRules.strict = strict;
      try {
        return runActTwo(4, { from: structuredClone(from), maxSessions: 10 });
      } finally {
        builderRules.strict = false;
      }
    };
    const loose = play(false);
    const strict = play(true);
    expect(strict.state).toEqual(loose.state);
    expect(strict.log.failures).toEqual(loose.log.failures);
  }, 60_000);

  it('builds no Quarters for settlers: only the people living aboard need the ship’s beds', () => {
    const s = createColony(3, 0);
    const beds = bedCount(s.rooms);
    // As many aboard as the ship sleeps, and everybody else settled on Eden.
    s.colonists.forEach((c, i) => {
      if (i >= beds) Object.assign(c, { roomId: null, settlementId: 'base' });
    });
    expect(s.colonists.length).toBeGreaterThan(beds);
    s.resources.alloys = 5000;
    const built = (rules: Parameters<typeof newPlayerSession>[4]) =>
      Array.from({ length: 8 }, (_, seed) => {
        const log = newLog();
        newPlayerSession(structuredClone(s), 0, log, new Rng(seed), rules);
        return log.built.map((b) => b.type);
      }).flat();
    expect(built(AS_THE_APP_DOES)).not.toContain('quarters');
    expect(built({})).toContain('quarters'); // the older gates' player counts everyone
  });
});
