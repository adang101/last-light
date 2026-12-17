import { describe, expect, it, vi } from 'vitest';
import { storyTextures } from '../../src/game/story/art';

vi.mock('../../src/game/art/draw', () => ({
  makeCanvas: () => ({ getContext: () => ({}) }),
}));
vi.mock('../../src/game/story/paint', () => ({ paintStoryKey: vi.fn() }));

describe('storyArt.load', () => {
  it('keeps textures that already exist instead of painting them again', async () => {
    const { storyArt } = await import('../../src/game/story/artSource');
    const have = new Set<string>(storyTextures().map((x) => x.key));
    const remove = vi.fn();
    const addCanvas = vi.fn((key: string) => have.add(key));
    const scene = { textures: { exists: (k: string) => have.has(k), remove, addCanvas } };
    await storyArt.load(scene as never, 2);
    expect(remove).not.toHaveBeenCalled();
    expect(addCanvas).not.toHaveBeenCalled();
    have.clear();
    await storyArt.load(scene as never, 2);
    expect(addCanvas).toHaveBeenCalledTimes(storyTextures().length);
  });
});
