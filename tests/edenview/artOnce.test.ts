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

  it('shares a load that is still under way', async () => {
    let end = (): void => undefined;
    const load = vi.fn(() => new Promise<void>((r) => (end = r)));
    const source: EdenArtSource = { baked: false, load };
    const game = { textures: {} } as unknown as Phaser.Scene;
    const both = Promise.all([loadEdenArt(game, 1, source), loadEdenArt(game, 1, source)]);
    end();
    expect(await both).toEqual([source, source]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('gives art that is only painted the time it takes', async () => {
    const source: EdenArtSource = {
      baked: false,
      load: () => new Promise((r) => setTimeout(r, 30)),
    };
    const game = { textures: {} } as unknown as Phaser.Scene;
    expect(await loadEdenArt(game, 1, source, 1)).toBe(source);
  });
});
