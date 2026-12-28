/**
 * A ship battle of the opening, played over the sleeping colony: the battle screen with the director teaching it and,
 * at Steadfast, the harbour behind it, and at Eden the world. Reached only by a dynamic import, so the first download does not grow.
 */
import type Phaser from 'phaser';
import type { ColonyState } from '../../shared/colony';
import { openingBattleSetup, openingSeed, type ShipStep } from '../../shared/campaign/opening';
import type { LoggedOrder } from '../../shared/shipbattle';
import { iconKeys, battleKeys } from '../pixel/shipbattle';
import { fullName, roomName } from '../colony/colonyText';
import { prepareBattleArt } from '../shipbattle/battleArt';
import { prepareHull } from '../colony/HullView';
import { emberState } from '../shipbattle/geometry';
import { BATTLE_EVENTS, ShipBattleScene, type ShipBattleData } from '../shipbattle/ShipBattleScene';
import { edenBehind } from './edenBackdrop';
import { harbour, paintHarbour } from './harbour';
import { Director, escapeEnding, type Said } from './director';
import { dropStaleBattle } from './record';
import { lastPointerTouch } from '../ui/pointer';

export interface FightResult {
  seed: number;
  log: LoggedOrder[];
  /** Lines to say once back aboard. */
  after: Said[];
}

/** Paint the battle's pictures ahead of time, a slice at a time, while the player is busy in the slip. */
export async function warmBattleArt(scene: Phaser.Scene, s: ColonyState): Promise<void> {
  const { look } = emberState(openingBattleSetup(s, 'escape').rooms, true);
  let live = true;
  scene.events.once('shutdown', () => (live = false));
  await prepareBattleArt(
    scene,
    [...iconKeys(), ...battleKeys({ enemy: 'pale_cutter', flak: 2, screen: 2, layerHeight: 200 })],
    { slice: 4 },
  );
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  await prepareHull(scene, look, frame, () => live);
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
  const saveKey = `lastlight.opening.${battle}.${slot}.${s.seed}`;
  dropStaleBattle(localStorage, saveKey, setup);
  let director: Director | null = null;
  let tick: (() => void) | null = null;
  const painted = battle === 'escape' ? paintHarbour(host) : null;
  const names: Record<string, string> = {};
  const named: Record<string, string> = {};
  for (const c of s.colonists) {
    names[c.id] = fullName(c);
    if (c.named) named[c.id] = c.named;
  }
  const data: ShipBattleData = {
    setup,
    seed,
    saveKey,
    named,
    half: true,
    unhurt: battle === 'escape',
    ...(battle === 'escape'
      ? { backdrop: (scene, back) => (tick = harbour(scene, back, painted!)) }
      : battle === 'eden'
        ? { backdrop: edenBehind }
        : {}),
    onReady: (scene) => {
      const session = scene.session;
      director = new Director(
        battle,
        {
          teach: scene.teach,
          // whatever pointer was used last: a tablet may call itself a desktop
          get touch() {
            return lastPointerTouch();
          },
          auto: () => session.auto,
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
        director?.update(delta, session.paused);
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
