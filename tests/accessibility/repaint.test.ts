import { describe, expect, it } from 'vitest';
import { putCanvas } from '../../src/game/ui/repaint';

/** Just enough of a scene's texture manager. */
function fakeScene() {
  const list = new Map<string, unknown>();
  const removed: string[] = [];
  const painted: unknown[] = [];
  const textures = {
    exists: (k: string) => list.has(k),
    get: (k: string) => list.get(k),
    remove: (k: string) => (removed.push(k), list.delete(k)),
    addCanvas: (k: string, c: { width: number; height: number }) => {
      const context = { clearRect() {}, drawImage: (from: unknown) => painted.push(from) };
      const tex = { width: c.width, height: c.height, context, refreshed: 0, refresh() {} };
      tex.refresh = () => tex.refreshed++;
      list.set(k, tex);
      return tex;
    },
  };
  return { scene: { textures } as unknown as Phaser.Scene, removed, painted };
}
const canvas = (width: number, height: number) => ({ width, height }) as HTMLCanvasElement;

describe('painting a texture again in other colours', () => {
  it('keeps the texture that images on screen are showing', () => {
    const { scene, removed, painted } = fakeScene();
    const first = putCanvas(scene, 'k', canvas(8, 8));
    const again = canvas(8, 8);
    expect(putCanvas(scene, 'k', again)).toBe(first);
    expect(painted).toEqual([again]);
    expect((first as unknown as { refreshed: number }).refreshed).toBe(1);
    expect(removed).toEqual([]);
  });

  it('replaces one of another size', () => {
    const { scene, removed } = fakeScene();
    const first = putCanvas(scene, 'k', canvas(8, 8));
    expect(putCanvas(scene, 'k', canvas(4, 4))).not.toBe(first);
    expect(removed).toEqual(['k']);
  });
});
