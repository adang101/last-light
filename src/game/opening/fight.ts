/**
 * A ship battle of the opening, played over the sleeping colony: the battle screen with the director teaching it and,
 * at Steadfast, the harbour behind it. Reached only by a dynamic import, so the first download does not grow.
 */
import type Phaser from 'phaser';
import type { ColonyState } from '../../shared/colony';
import { openingBattleSetup, openingSeed, type ShipStep } from '../../shared/campaign/opening';
import type { LoggedOrder } from '../../shared/shipbattle';
import { iconKeys, battleKeys, shipbattleKeys, TUG } from '../pixel/shipbattle';
import { fullName, roomName } from '../colony/colonyText';
import { viewSize } from '../ui/display';
import { ensureBattleTexture, prepareBattleArt } from '../shipbattle/battleArt';
import { emberGeometry } from '../shipbattle/geometry';
import { BATTLE_EVENTS, ShipBattleScene, type ShipBattleData } from '../shipbattle/ShipBattleScene';
import { Director, escapeEnding, type Said } from './director';

export interface FightResult {
  seed: number;
  log: LoggedOrder[];
  /** Lines to say once back aboard. */
  after: Said[];
}

/** Paint the battle's pictures ahead of time, a slice at a time, while the player is busy in the slip. */
export async function warmBattleArt(scene: Phaser.Scene, s: ColonyState): Promise<void> {
  const geo = emberGeometry(openingBattleSetup(s, 'escape').rooms);
  await prepareBattleArt(
    scene,
    [
      ...iconKeys(),
      ...battleKeys({ enemy: 'pale_cutter', cells: geo.cells, layers: geo.layers, half: true, flak: 2, screen: 2, layerHeight: 200 }), // prettier-ignore
    ],
    { slice: 4, hull: { cells: geo.cells, layers: geo.layers, half: true } },
  );
}

/** The slip and Steadfast below it, falling astern as the drive spools. */
function harbour(scene: ShipBattleScene, back: Phaser.GameObjects.Container): () => void {
  const { w, h } = viewSize(scene);
  const image = (key: string) => {
    if (!ensureBattleTexture(scene, key)) return null;
    const o = scene.add.image(0, 0, key);
    back.add(o);
    return o;
  };
  const world = image(shipbattleKeys.steadfast(0, 5));
  world?.setOrigin(0.5, 1).setPosition(w / 2, h).setScale(Math.max(1, w / world.width)).setAlpha(0.55); // prettier-ignore
  const towers = [image(shipbattleKeys.tower(true)), image(shipbattleKeys.tower(false))];
  towers.forEach((o, i) =>
    o
      ?.setOrigin(i, 0)
      .setPosition(i * w, 0)
      .setAlpha(0.6),
  );
  const tug = image(shipbattleKeys.tug(0));
  tug?.setOrigin(TUG.ax / TUG.w, TUG.ay / TUG.h);
  return () => {
    const p = scene.session.state.jump / 18500;
    // the dock slides astern; the tug pushes until 70%
    towers.forEach((o, i) => o?.setX(i * w + (i === 0 ? -1 : 1) * p * w * 0.4));
    const at = scene.tugPoint();
    tug
      ?.setVisible(p >= 0.1 && p < 0.7)
      .setPosition(at.x, at.y)
      .setScale(at.zoom);
  };
}

export function fightOpeningBattle(
  host: Phaser.Scene,
  s: ColonyState,
  slot: number,
  battle: ShipStep,
  onDone: (r: FightResult) => void,
): void {
  const setup = openingBattleSetup(s, battle);
  const seed = openingSeed(s, battle);
  let director: Director | null = null;
  let tick: (() => void) | null = null;
  const names: Record<string, string> = {};
  const named: Record<string, string> = {};
  for (const c of s.colonists) {
    names[c.id] = fullName(c);
    if (c.named) named[c.id] = c.named;
  }
  const data: ShipBattleData = {
    setup,
    seed,
    saveKey: `lastlight.opening.${battle}.${slot}.${s.seed}`,
    named,
    half: true,
    ...(battle === 'escape' ? { backdrop: (scene, back) => (tick = harbour(scene, back)) } : {}),
    onReady: (scene) => {
      const session = scene.session;
      director = new Director(
        battle,
        {
          teach: scene.teach,
          touch: !scene.sys.game.device.os.desktop,
          roomName: (id) => {
            const r = setup.rooms.find((x) => x.id === id);
            return r ? roomName(r) : '';
          },
          personName: (id) => names[id] ?? id,
          slow: (speed) => (session.speed = speed),
        },
        scene.shownView(),
      );
      scene.events.on(BATTLE_EVENTS, (events: never, view: never) =>
        director?.events(events, view),
      );
      const update = (_: number, delta: number) => {
        director?.update(delta);
        tick?.();
        // a paused game does not talk on, but what was already being said is finished
        if (session.paused) scene.teach.update(delta);
      };
      scene.events.on('update', update);
      scene.events.once('shutdown', () => scene.events.off('update', update));
    },
    onDone: (handover) => {
      const state = scene.session.state;
      const after = [...(director?.unsaid() ?? [])];
      if (battle === 'escape') {
        after.length = 0;
        after.push(escapeEnding(state.result === 'won', state.hull, setup.hull));
      }
      host.scene.stop('ShipBattle');
      host.scene.wake();
      onDone({ seed: handover.seed, log: handover.log, after });
    },
  };
  if (!host.game.scene.getScene('ShipBattle')) {
    host.game.scene.add('ShipBattle', ShipBattleScene, false);
  }
  host.scene.launch('ShipBattle', data);
  const scene = host.game.scene.getScene('ShipBattle') as ShipBattleScene;
  host.scene.sleep();
}
