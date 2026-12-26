import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => {
  class Obj {}
  const any = new Proxy({}, { get: () => Obj });
  return {
    default: { GameObjects: any, Scene: Obj, Math: any, Input: any, TintModes: {}, BlendModes: {} },
  };
});
vi.mock('../../src/game/art/draw', () => ({
  makeCanvas: () => ({ getContext: () => ({}) }),
  hash2: () => 0,
}));
vi.mock('../../src/game/story/paint', () => ({ paintStoryKey: vi.fn() }));
vi.mock('../../src/game/pixel/icons/textures', () => {
  type Has = { textures: { exists(k: string): boolean; addCanvas(k: string): void } };
  return {
    loadPixelKey: () => false,
    addPixelTexture: (scene: Has, key: string) => scene.textures.addCanvas(key),
    ensurePixelTexture: (scene: Has, key: string) => {
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key);
      return true;
    },
  };
});

import { actTwoStoryTextures, storyKeys, storyTextures } from '../../src/game/story/art';
import { ensureStoryArt, loadStoryArt, releaseStoryArt } from '../../src/game/story/artSource';
import { EndingScene } from '../../src/game/story/EndingScene';
import { StoryUi } from '../../src/game/story/StoryUi';
import {
  beginActTwoStart,
  latestEnding,
  storyMemory,
  ENDING_ACT_TWO_ID,
} from '../../src/game/story/storyMemory';

/** The second review of M4g: story pictures are given back when put away, and no ending is skipped or lost. */
const textures = () => {
  const have = new Set<string>();
  return {
    have,
    scene: {
      textures: {
        exists: (k: string) => have.has(k),
        addCanvas: (k: string) => have.add(k),
        remove: (k: string) => have.delete(k),
      },
    },
  };
};

const cards = [
  storyKeys.chapter(1),
  storyKeys.chapter('boss'),
  storyKeys.ending,
  storyKeys.actTwoCard('plough'),
  storyKeys.actTwoEnding('tbc'),
];

describe('story art memory', () => {
  it('loads no card or full screen up front, and makes each again after a release', async () => {
    const { have, scene } = textures();
    await loadStoryArt(scene as never, 3);
    for (const key of cards) expect(have.has(key), key).toBe(false);
    expect(have.has(storyKeys.nightFlare)).toBe(true);
    expect(have.has(storyKeys.portrait('wren', 'neutral'))).toBe(true);
    for (const key of cards) {
      expect(ensureStoryArt(scene as never, key, 3), key).toBe(true);
      releaseStoryArt(scene as never, key);
      expect(have.has(key), key).toBe(false);
      expect(ensureStoryArt(scene as never, key, 3), key).toBe(true);
    }
    // portraits and the like are small and shared: never released
    releaseStoryArt(scene as never, storyKeys.nightFlare);
    expect(have.has(storyKeys.nightFlare)).toBe(true);
    expect(storyTextures().length + actTwoStoryTextures().length).toBeGreaterThan(have.size);
  });

  it("releases an ending's page as it turns", () => {
    const { have, scene } = textures();
    const first = storyKeys.actTwoEnding('cliffhanger');
    have.add(first);
    const ending = {
      ...scene,
      art: first,
      page: 0,
      tweens: { killAll() {} },
      children: { removeAll() {} },
      build() {},
      dropArt: (EndingScene.prototype as unknown as { dropArt(): void }).dropArt,
    };
    (EndingScene.prototype as unknown as { turnPage(): void }).turnPage.call(ending);
    expect(have.has(first)).toBe(false);
  });

  it("releases a card's picture when it is put away", () => {
    const { have, scene } = textures();
    const key = storyKeys.actTwoCard('sweep');
    have.add(key);
    const proto = StoryUi.prototype as unknown as {
      dismissCard(): void;
      dropCardArt(): void;
    };
    const ui = {
      scene,
      card: { id: 'x' },
      cardArt: key,
      memory: { mark() {} },
      host: { changed() {}, state: {} },
      clearCard() {},
      dropCardArt: proto.dropCardArt,
    };
    proto.dismissCard.call(ui);
    expect(have.has(key)).toBe(false);
  });
});

const store = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};

describe('the endings', () => {
  it("offers the latest finished act's on the title", () => {
    const s = store();
    expect(latestEnding(s)).toBeNull();
    storyMemory(0, s).mark('ending');
    expect(latestEnding(s)).toBe(1);
    storyMemory(0, s).mark(ENDING_ACT_TWO_ID);
    expect(latestEnding(s)).toBe(2);
  });

  it('plays an unread Act I ending before beginning Act II', () => {
    const s = store();
    expect(beginActTwoStart(1, s)).toMatchObject({
      scene: 'Ending',
      data: { act: 1, canBegin: true, slot: 1 },
    });
    expect(beginActTwoStart(1, s)).toMatchObject({
      scene: 'Colony',
      data: { beginActTwo: true, slot: 1 },
    });
  });
});
