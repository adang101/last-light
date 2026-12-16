import { describe, expect, it, vi } from 'vitest';
import type { EdenArtSource } from '../../src/game/eden/art';
import { loadEdenArt } from '../../src/game/eden/artSource';

/** The Eden art is registered once per game: a scene restart must not destroy the textures it still draws. */
describe('Eden art loads once per game', () => {
  it('skips a second load into the same texture manager, and loads into a new game', async () => {
    const load = vi.fn(async () => undefined);
    const source: EdenArtSource = { baked: true, load };
    const gameA = { textures: {} } as unknown as Phaser.Scene;
    const gameB = { textures: {} } as unknown as Phaser.Scene;
    expect(await loadEdenArt(gameA, 1, source)).toBe(source);
    expect(await loadEdenArt(gameA, 1, source)).toBe(source);
    expect(load).toHaveBeenCalledTimes(1);
    await loadEdenArt(gameB, 1, source);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
