import { describe, expect, it, vi } from 'vitest';
import type { ColonyArtSource } from '../../src/game/colony/art';
import { chooseColonyArt } from '../../src/game/colony/artSource';
import { placeholderColonyArt } from '../../src/game/colony/placeholderArt';

const baked: ColonyArtSource = { baked: true, load: async () => undefined };

describe('colony art choice', () => {
  it('uses the 3D art when WebGL is there and the module loads', async () => {
    const art = await chooseColonyArt({
      webgl: true,
      search: '',
      loaders: [async () => ({ colony3dArt: baked })],
    });
    expect(art).toBe(baked);
  });

  it('falls back to the placeholder without WebGL, with ?art=2d, with no module or a broken one', async () => {
    const loaders = [async () => ({ colony3dArt: baked })];
    expect(await chooseColonyArt({ webgl: false, search: '', loaders })).toBe(placeholderColonyArt);
    expect(await chooseColonyArt({ webgl: true, search: '?art=2d', loaders })).toBe(
      placeholderColonyArt,
    );
    expect(await chooseColonyArt({ webgl: true, search: '', loaders: [] })).toBe(
      placeholderColonyArt,
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const broken = [() => Promise.reject(new Error('boom'))];
    expect(await chooseColonyArt({ webgl: true, search: '', loaders: broken })).toBe(
      placeholderColonyArt,
    );
    warn.mockRestore();
  });
});
