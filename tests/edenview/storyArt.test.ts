import { describe, expect, it } from 'vitest';
import { STORY_SITES, edenKeys, edenTextures } from '../../src/game/eden/art';
import { drawEdenSpec, placeholderEdenSpecs } from '../../src/game/eden/placeholderArt';
import { EDEN_ART_VERSION, edenJobs } from '../../src/game/art3d/eden/bake';

function recordingContext() {
  let calls = 0;
  const target: Record<string, unknown> = {};
  const grad = () => ({ addColorStop: () => undefined });
  const ctx = new Proxy(target, {
    get(t, prop: string) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return grad;
      if (prop in t) return t[prop];
      return () => {
        calls++;
      };
    },
    set(t, prop: string, value) {
      t[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls: () => calls };
}

describe('Eden art contract: Act I story pieces (M3e)', () => {
  const story = [...STORY_SITES.map((id) => edenKeys.storySite(id)), edenKeys.storyBeacon];

  it('adds the story sites and the story beacon as MODEL textures under a new version', () => {
    expect(EDEN_ART_VERSION).toBeGreaterThanOrEqual(4);
    const frame = new Map(edenTextures().map((t) => [t.key, t.frame]));
    for (const k of story) expect(frame.get(k), k).toBe('model');
    expect(edenKeys.storySite('escape_pod')).not.toBe(edenKeys.site('canyon'));
    expect(edenKeys.storyBeacon).not.toBe(edenKeys.battleBeacon);
  });

  it('renders the sites in 3D and paints the beacon flat', () => {
    const jobs = new Map(edenJobs().map((j) => [j.key, j]));
    for (const id of STORY_SITES) expect(jobs.get(edenKeys.storySite(id))!.gpu, id).toBe(true);
    expect(jobs.get(edenKeys.storyBeacon)!.gpu).toBe(false);
  });

  it('the placeholder draws every story piece', () => {
    const specs = new Map(placeholderEdenSpecs().map((s) => [s.key, s]));
    for (const k of story) {
      const { ctx, calls } = recordingContext();
      drawEdenSpec(ctx, 2, specs.get(k)!);
      expect(calls(), k).toBeGreaterThan(0);
    }
  });
});
