/** The story, the prologue and the title and ending screens. */
import { createColony } from '../../src/shared/colony';
import { OpeningUi } from '../../src/game/opening/OpeningUi';
import { StoryUi } from '../../src/game/story/StoryUi';
import { EndingScene } from '../../src/game/story/EndingScene';
import { TitleScene } from '../../src/game/scenes/TitleScene';
import { playPrologue } from '../campaign/prologuePlayer';
import { H, W, type Build } from './sheets';
import type { FakeScene } from './fakePhaser';

const s = (scene: FakeScene) => scene as unknown as Phaser.Scene;
const nothing = () => {};
const long = 'A long line of plain words that has to wrap onto several lines on a small screen.';
type Private = Record<string, (...args: unknown[]) => unknown>;

const openingHost = (state: unknown) => ({
  state,
  slot: 0,
  flown: () => false,
  dispatch: () => null,
  top: () => 190,
  roomRect: () => null,
  buildRect: () => null,
  focusRoom: nothing,
  showRooms: nothing,
  card: () => false,
  cardOpen: () => false,
  startHangar: nothing,
  changed: nothing,
  busy: () => false,
  sheetOpen: () => false,
});

/** A step's goal over the ship (its pages are StoryUi's cards, walked below). */
function openingAt(scene: FakeScene, step: string): void {
  const state = playPrologue(createColony(21, 0), 0, {
    until: (c) => c.campaign.opening?.step === step,
  }).state;
  const ui = new OpeningUi(s(scene), openingHost(state) as never);
  // past the step's page, to what stands over the ship
  (ui as unknown as { key: string }).key = step === 'slip' ? 'slip:0' : step;
  (ui as unknown as { draw(): void }).draw();
}

const storyHost = {
  state: createColony(1, 0),
  minute: () => 0,
  frame: () => null,
  place: () => ({ mode: 'sheet', screenW: W, screenH: H, top: 190, bottom: 56 }),
  closeOthers: nothing,
  busy: () => false,
  sheetOpen: () => false,
  changed: nothing,
};

function storyCard(scene: FakeScene, kind: 'chapter' | 'portrait'): void {
  const ui = new StoryUi(
    s(scene),
    storyHost as never,
    { seen: () => true, mark: nothing } as never,
  );
  (ui as unknown as Private).drawCard!({
    id: 'c',
    art: 'card',
    kind,
    speaker: 'wren',
    act: 1,
    kicker: 'Chapter 4',
    title: 'The Long Way Down to the Relay',
    // as long as the longest of the story's cards, in one paragraph
    lines: [Array.from({ length: 6 }, () => long).join(' ')],
    goals: ['Build a Comms Array', 'Reach the Relay'],
    buttonKey: 'ui.story.back',
  });
}

export const STORY_SHEETS: Record<string, Build> = {
  'opening/OpeningUi.ts#slip': (scene) => openingAt(scene, 'slip'),
  'opening/OpeningUi.ts#lances': (scene) => openingAt(scene, 'lances'),
  'story/StoryUi.ts#chapter': (scene) => storyCard(scene, 'chapter'),
  'story/StoryUi.ts#portrait': (scene) => storyCard(scene, 'portrait'),
  'story/EndingScene.ts': (scene) => {
    const ending = new EndingScene();
    Object.assign(ending, scene, { data0: { from: 'Title', act: 1, canBegin: true } });
    (ending as unknown as Private).useArt = nothing;
    (ending as unknown as Private).build!.call(ending);
  },
};

STORY_SHEETS['scenes/TitleScene.ts'] = (scene) => {
  const title = new TitleScene();
  Object.assign(title, scene);
  title.create();
};
STORY_SHEETS['scenes/TitleScene.ts#settings'] = (scene) => {
  const title = new TitleScene();
  Object.assign(title, scene);
  title.create({ settingsAt: 0 });
  // the sheet covers the title under it
  for (const o of scene.all) if (o.depth < 100) o.setVisible(false);
};
