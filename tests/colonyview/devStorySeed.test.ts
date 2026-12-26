/** `?story=act2&storySeed=N`: the browser check plays the same colony every time, and only a dev build listens. */
import { describe, expect, it } from 'vitest';
import { devColonyStart } from '../../src/game/colony/devStory';

const NOW = Date.UTC(2030, 0, 15, 12, 0);

describe('the fixed seed of the Act II start', () => {
  it('builds the same colony whatever new seed is offered', async () => {
    const start = devColonyStart('?story=act2&storySeed=1', true)!;
    const a = await start(111, NOW);
    expect(a.seed).toBe(1);
    expect(await start(222, NOW)).toEqual(a);
  }, 60_000);

  it('leaves the new seed in charge without one', async () => {
    const start = devColonyStart('?story=act2', true)!;
    expect((await start(2, NOW)).seed).toBe(2);
  }, 60_000);

  it('is nothing at all in a build players get', () => {
    expect(devColonyStart('?story=act2&storySeed=1', false)).toBeUndefined();
  });
});
