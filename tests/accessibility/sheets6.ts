/**
 * The ship battle (M4k): the controls, the words over the fight, the enemy's room names, the Ember's room names and
 * warnings, and the words that rise from a shot.
 */
import { vi } from 'vitest';
import { t } from '../../src/i18n';
import { createShipBattle, shipBattleSetup, shipBattleView } from '../../src/shared/shipbattle';
import { devColony } from '../../src/game/shipbattle/devShips';
import { Effects } from '../../src/game/shipbattle/effects';
import { EnemyView } from '../../src/game/shipbattle/enemyView';
import { Overlay } from '../../src/game/shipbattle/overlay';
import { Hud, type HudModel } from '../../src/game/shipbattle/hud';
import { battleLayout } from '../../src/game/shipbattle/layout';
import { textScale } from '../../src/game/ui/theme';
import { H, W, type Build } from './sheets';
import type { FakeScene } from './fakePhaser';

// pictures are pixel art, painted on a canvas this test has not got
vi.mock('../../src/game/shipbattle/battleArt', () => ({ ensureBattleTexture: () => false }));

const IDS = ['gun_port', 'gun_star', 'missiles', 'dawnbreaker', 'wing'] as const;
const SYSTEMS = ['flak', 'guns', 'engines', 'dawnbreaker'] as const;

function model(): HudModel {
  const bar = (name: string) => ({ name, value: '30 / 30', share: 0.5, note: 'Flak 1/2 · 33%' });
  return {
    ember: bar(t('shipbattle.ui.ember')),
    enemy: bar(t('shipbattle.enemy.aegis_harrier')),
    drive: bar(t('shipbattle.ui.drive')),
    paused: true,
    speed: 1,
    auto: false,
    weapons: IDS.map((id, i) => ({
      id,
      number: i + 1,
      name: id === 'wing' ? t('shipbattle.ui.wing', { craft: 16 }) : t(`shipbattle.weapon.${id}`),
      short: id === 'wing' ? '16' : t(`shipbattle.ui.short.${id}`, { ammo: 8 }),
      icon: 'guns',
      charge: 0.5,
      // the longest lines a narrow slot is given
      state:
        id === 'dawnbreaker'
          ? t('shipbattle.ui.weapon.no_power_short')
          : t('shipbattle.ui.weapon.needs_power', { n: 3 }),
      tone: 'bad',
      selected: i === 0,
    })),
    power: SYSTEMS.map((id) => ({
      id,
      name: t(`shipbattle.system.${id}`),
      icon: id,
      pips: 1,
      max: 3,
    })),
    powerFree: 2,
    powerTakers: ['guns', 'engines'],
    enemyWeapons: [],
    prompt: t('shipbattle.ui.prompt.aim', { weapon: t('shipbattle.weapon.gun_star') }),
    actions: [
      { key: 'hold', labelKey: 'shipbattle.ui.hold' },
      { key: 'cancel', labelKey: 'shipbattle.ui.cancel' },
    ],
  };
}

function hud(scene: FakeScene): Hud {
  const made = new Hud(
    scene as unknown as Phaser.Scene,
    battleLayout(W, H, textScale()),
    { press: () => {}, weapon: () => {}, pips: () => {}, system: () => {} },
    IDS.map((id) => ({ id })),
    SYSTEMS,
  );
  made.update(model());
  return made;
}

const view = () =>
  shipBattleView(createShipBattle(shipBattleSetup(devColony('normal'), 'aegis_harrier'), 1));

export const SHIPBATTLE_SHEETS: Record<string, Build> = {
  // the words over the fight: the loading line's stand-in, a lesson, a story line and both side arrows
  'shipbattle/overlay.ts#words': (scene) => {
    const s = scene as unknown as Phaser.Scene;
    const over = new Overlay(s, s.add.container(0, 0), W, () => {});
    over.hint(t('shipbattle.ui.prompt.failing'), W / 2, 60);
    over.line(t('shipbattle.ui.prompt.start_escape'), W / 2, H - 20);
    const room = (name: string) => ({ id: name, name, trouble: 'incoming' as const, urgency: 1 });
    over.point(
      [[room(t('room.hydroponics.name'))], [room(t('room.command_bunker.name'))], [], []],
      { x: 0, y: 260, w: W, h: 200 },
      262,
    );
    return { shows: ['break off', 'jump drive', 'incoming'] };
  },
  'shipbattle/enemyView.ts#rooms': (scene) => {
    const enemy = new EnemyView(
      scene as unknown as Phaser.Scene,
      view(),
      { x: 0, y: 130, w: W, h: 170 },
      () => {},
      () => {},
    );
    enemy.draw({ time: 0, dt: 16, aimed: [[1], [2], [], [], [3]], aiming: true, hover: null });
    return { shows: ['Screen', 'Guns', 'Core', 'Drive', 'Bays'] };
  },
  'shipbattle/effects.ts#words': (scene) => {
    const fx = new Effects(scene as unknown as Phaser.Scene);
    for (const [i, key] of ['flak', 'screen', 'point_defense', 'evasion'].entries())
      fx.word(t(`shipbattle.ui.stopped.${key}`), { x: W / 2 + i, y: 200 });
    return { shows: ['Flak', 'Miss'] };
  },
  'shipbattle/hud.ts#controls': (scene) => {
    hud(scene);
    return { shows: ['Ember', 'Jump drive', 'Cancel', 'Needs Power', 'Power: 2 free'] };
  },
};
