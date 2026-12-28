/** Faults found playing the opening: what a screen says and where its words stand. */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import en from '../../src/i18n/locales/en.json';
import { t } from '../../src/i18n';
import { AfterActionPanel } from '../../src/game/battle/AfterActionPanel';
import { hangarAfterModel } from '../../src/game/battle/afterAction';
import { buildMenuItems } from '../../src/game/colony/buildPlan';
import { ShipUi } from '../../src/game/colony/ShipUi';
import { ShuttleStrip } from '../../src/game/eden/EdenHud';
import { ResearchView } from '../../src/game/research/ResearchView';
import { createColony } from '../../src/shared/colony/state';
import { fakeScene, Text } from '../accessibility/fakePhaser';
import { playPrologue } from '../campaign/prologuePlayer';
import { runningColony } from '../colony/helpers';
import type { ColonyState } from '../../src/shared/colony';

vi.mock('phaser', () => import('../accessibility/fakePhaser'));

const words = en as Record<string, string>;
const nothing = () => {};
const slip = (stage: number): ColonyState =>
  playPrologue(createColony(7, 0), 0, {
    until: (s) => s.campaign.opening?.step === 'slip' && s.campaign.opening.stage === stage,
  }).state;
const texts = (scene: ReturnType<typeof fakeScene>) =>
  scene.all.filter((o) => o instanceof Text).map((o) => (o as Text).text);

describe('wording', () => {
  it('names Space and the wheel only to a mouse', () => {
    for (const key of ['shipbattle.ui.prompt.start', 'shipbattle.ui.prompt.start_escape']) {
      expect(words[key]).not.toMatch(/Space/);
      expect(words[`${key}_mouse`]).toMatch(/Space/);
    }
    expect(words['colony.tip.welcome']).not.toMatch(/wheel/);
    expect(words['colony.tip.welcome_mouse']).not.toMatch(/pinch/);
  });

  it('asks the pointer, not the device, how to word the opening', () => {
    const files = ['src/game/opening', 'src/game/shipbattle'].flatMap((d) =>
      readdirSync(d).map((f) => `${d}/${f}`),
    );
    for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/os\.desktop/);
  });

  it('says the lances are already on all three rooms', () => {
    const page = words['ui.opening.page.lances.body']!;
    expect(page).toContain('It is only finding the range.');
    expect(page).not.toContain('before it fires');
  });
});

describe('the build menu in the opening', () => {
  it('says what a room waits for, not that there is no spot', () => {
    for (const [stage, reactor] of [
      [0, 'ui.colony.build.after_crew'],
      [1, undefined],
    ] as const) {
      for (const item of buildMenuItems(slip(stage))) {
        if (item.type === 'reactor') expect(item.reasonKey).toBe(reactor);
        else expect(item.reasonKey).toBe('ui.colony.build.after_reactor');
      }
    }
  });
});

describe("the hangar's debrief", () => {
  it('has a button back to the Ember', () => {
    const scene = fakeScene(360, 640);
    new AfterActionPanel(scene as unknown as Phaser.Scene, nothing).show(
      hangarAfterModel({ end: 'won', turns: 3, enemiesDown: 4, enemies: 4, soldiers: [] }),
      360,
      640,
    );
    expect(texts(scene)).toContain(t('ui.opening.ui.back'));
    expect(texts(scene)).not.toContain(t('battle.after.return'));
  });
});

describe('the research tab before chapter 3', () => {
  it('says so once', () => {
    const state = runningColony(1);
    state.campaign.mode = 'story';
    state.campaign.unlocks = [];
    const scene = fakeScene(360, 640);
    const view = new ResearchView(scene as unknown as Phaser.Scene, {
      state,
      dispatch: () => null,
      note: nothing,
      frame: () => ({ w: 360, h: 640, top: 190, bottom: 56, wide: false }),
    });
    view.viewport = { x: 0, y: 190, w: 360, h: 394 };
    view.show();
    view.layout();
    const said = scene.all.filter(
      (o) => o instanceof Text && (o as Text).text === t('research.lock.closed') && o.visible,
    );
    expect(said).toHaveLength(1);
  });
});

describe('the tab bar over the Ship sheet', () => {
  it('knows the sheet is the Ship’s, and that others are not', () => {
    const state = runningColony(1);
    const scene = fakeScene(390, 844);
    const ui = new ShipUi(
      scene as unknown as Phaser.Scene,
      { state, setMode: nothing, select: nothing, dispatch: () => null } as never,
      () => ({ w: 390, h: 844, top: 190, bottom: 56, wide: false }),
      nothing,
    );
    expect(ui.onShip).toBe(false);
    ui.openStatus();
    expect(ui.onShip).toBe(true);
    ui.close();
    expect(ui.onShip).toBe(false);
    ui.openMemorial();
    expect(ui.onShip).toBe(false);
  });
});

describe("the shuttle's order buttons on a phone", () => {
  it('keep their words inside them', () => {
    for (const wide of [390, 360]) {
      const scene = fakeScene(wide, 800);
      const strip = new ShuttleStrip(scene as unknown as Phaser.Scene, {
        order: nothing,
        bay: nothing,
      });
      strip.setVisible(true);
      strip.update({
        countdown: 'Shuttle in 1h 47m',
        line: '',
        due: false,
        manifest: 'Down 0, up 0',
        cargo: 'Cargo up: none yet',
        last: null,
        status: '',
        odds: 'Interception chance 5% (good)',
        short: '',
        brief: null,
        grounded: false,
        orders: ['standard', 'burn', 'chaff'].map((id) => ({
          id,
          name: t(`ui.eden.order.${id}`),
          detail: t('ui.eden.order.detail', { odds: '2% (good)', cost: 30 }),
          selected: false,
          enabled: true,
          icon: 'x',
        })),
      } as never);
      strip.place(0, 196, wide);
      const buttons = (
        strip as unknown as { buttons: { box: { x: number; width: number }; detail: Text }[] }
      ).buttons.slice(0, 3);
      for (const b of buttons) {
        expect(b.detail.x + b.detail.width).toBeLessThanOrEqual(b.box.x + b.box.width);
      }
    }
  });
});
