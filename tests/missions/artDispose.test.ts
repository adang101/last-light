/** Mission battles bake the art of a new map each time: the provider they replace is disposed, once. */
import { describe, expect, it, vi } from 'vitest';
import { Art2D, getArt, setArt } from '../../src/game/art/provider';

describe('setArt', () => {
  it('disposes the provider it replaces, and never the one it installs', () => {
    const first = new Art2D();
    const dispose = vi.fn();
    const old = Object.assign(new Art2D(), { dispose });
    setArt(old);
    setArt(old); // the same one again: not disposed
    expect(dispose).not.toHaveBeenCalled();
    setArt(first);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(getArt()).toBe(first);
  });
});
