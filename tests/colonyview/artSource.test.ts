import { describe, expect, it, vi } from 'vitest';
import type { ColonyArtSource } from '../../src/game/colony/art';
import { chooseColonyArt } from '../../src/game/colony/artSource';
import { pixelColonyArt } from '../../src/game/colony/pixelArt';
import { placeholderColonyArt } from '../../src/game/colony/placeholderArt';

const baked: ColonyArtSource = { baked: true, load: async () => undefined };

describe('colony art choice', () => {
  it('uses the pixel art by default, with or without WebGL (P6)', async () => {
    const loaders = [async () => ({ colony3dArt: baked })];
    expect(await chooseColonyArt({ webgl: true, search: '', loaders })).toBe(pixelColonyArt);
    expect(await chooseColonyArt({ webgl: false, search: '', loaders })).toBe(pixelColonyArt);
  });

  it('uses the legacy 3D art with ?art=3d when WebGL is there and the module loads', async () => {
    const art = await chooseColonyArt({
      webgl: true,
      search: '?art=3d',
      loaders: [async () => ({ colony3dArt: baked })],
    });
    expect(art).toBe(baked);
  });

  it('falls back to the placeholder with ?art=2d, and for ?art=3d without WebGL or with no or a broken module', async () => {
    const loaders = [async () => ({ colony3dArt: baked })];
    const search = '?art=3d';
    expect(await chooseColonyArt({ webgl: false, search, loaders })).toBe(placeholderColonyArt);
    expect(await chooseColonyArt({ webgl: true, search: '?art=2d', loaders })).toBe(
      placeholderColonyArt,
    );
    expect(await chooseColonyArt({ webgl: true, search, loaders: [] })).toBe(placeholderColonyArt);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const broken = [() => Promise.reject(new Error('boom'))];
    expect(await chooseColonyArt({ webgl: true, search, loaders: broken })).toBe(
      placeholderColonyArt,
    );
    warn.mockRestore();
  });
});
