/** The buttons at the foot of a phone's screen: the action cluster and the story's chips never lie over each other. */
import { describe, expect, it, vi } from 'vitest';
import { ActionCluster } from '../../src/game/colony/ColonyControls';
import { ColonyScene } from '../../src/game/colony/ColonyScene';
import type { Rect } from '../../src/game/colony/layout';
import { writeSetting } from '../../src/game/settings';
import { StoryUi } from '../../src/game/story/StoryUi';
import type { ChipModel } from '../../src/game/story/storyModel';
import { createColony } from '../../src/shared/colony';
import type { ColonyState } from '../../src/shared/colony';
import { fakeScene } from '../accessibility/fakePhaser';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));

/** Act II with decks still to restore and the forward half shut: every button the cluster has. */
function ship(layersOpen: number, sectionsOpen: number): ColonyState {
  const s = createColony(3, 0);
  s.campaign.mode = 'story';
  s.campaign.act = 2;
  s.layersOpen = layersOpen;
  s.sectionsOpen = sectionsOpen;
  s.resources.alloys = 5000;
  return s;
}
const SHIPS = {
  'deck and section': ship(2, 0),
  'section only': ship(6, 0),
  'deck only': ship(2, 4),
};

const chip = (text: string): ChipModel => ({ text, tone: 'alert' });
const CHIPS: [ChipModel | null, ChipModel | null][] = [
  [chip('Shuttle grounded'), null],
  [chip('Goals 0/3'), null],
  [chip('Shuttle grounded'), chip('Event waiting')],
];

/** Upright and on its side, with the top bar's height as each has it. */
const SCREENS = [
  [360, 640, 190],
  [360, 740, 200],
  [390, 844, 200],
  [640, 360, 80],
  [740, 360, 80],
  [844, 390, 90],
] as const;

const over = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function lay(w: number, h: number, top: number, s: ColonyState, chips: (ChipModel | null)[]) {
  const scene = fakeScene(w, h) as unknown as Phaser.Scene;
  const viewport = { x: 0, y: top, w, h: h - top - 56 };
  const nothing = () => {};
  const cluster = new ActionCluster(scene, {
    onBuild: nothing,
    onCollectAll: nothing,
    onDig: nothing,
    onSection: nothing,
  });
  // the scene's own rule for which layout a screen takes (ColonyScene.panelMode)
  const side = w >= 820 && w > h;
  cluster.update(s);
  cluster.layout(viewport, !side, viewport.y);
  const story = new StoryUi(scene, {} as never, {} as never);
  const fake = {
    viewport,
    cluster,
    story,
    panelMode: () => (side ? 'side' : 'sheet'),
    bannerOffset: () => 0,
  };
  const frame = () =>
    (ColonyScene.prototype as unknown as { chipFrame(this: unknown): Rect }).chipFrame.call(fake);
  const set = (
    story as unknown as {
      setChips(w: ChipModel | null, e: ChipModel | null, frame: Rect): void;
    }
  ).setChips.bind(story);
  // two frames, as in the game: the second knows how wide the chips are
  set(chips[0]!, chips[1]!, frame());
  set(chips[0]!, chips[1]!, frame());
  const buttons = [cluster.build, cluster.collectAll, cluster.dig, cluster.section]
    .filter((b) => b.visible)
    .map((b) => ({ x: b.x - b.width / 2, y: b.y - b.height / 2, w: b.width, h: b.height }));
  return { buttons, chips: story.chipRects(), viewport };
}

describe('the foot of a phone screen', () => {
  for (const size of [1, 1.5] as const) {
    it(`lays no button over another, at text size ${size}`, () => {
      writeSetting('textSize', size);
      const bad: string[] = [];
      for (const [w, h, top] of SCREENS)
        for (const [name, s] of Object.entries(SHIPS))
          for (const pair of CHIPS) {
            const { buttons, chips, viewport } = lay(w, h, top, s, pair);
            const where = `${w}x${h} ${name} ${pair.map((c) => c?.text ?? '-').join('+')}`;
            const all = [...buttons, ...chips];
            all.forEach((a, i) =>
              all.slice(i + 1).forEach((b) => over(a, b) && bad.push(`${where}: overlap`)),
            );
            for (const c of chips)
              if (c.x < viewport.x || c.x + c.w > viewport.x + viewport.w || c.y < viewport.y)
                bad.push(`${where}: chip off the view`);
            // upright and at normal size there is room for every chip: none may be dropped
            if (size === 1 && h > w && chips.length !== pair.filter(Boolean).length)
              bad.push(`${where}: chip missing`);
          }
      writeSetting('textSize', 1);
      expect(bad).toEqual([]);
    });
  }
});
