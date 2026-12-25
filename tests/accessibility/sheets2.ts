import { BattleHud } from '../../src/game/battle/BattleHud';
import { HudButton } from '../../src/game/battle/HudButton';
import { AfterActionPanel } from '../../src/game/battle/AfterActionPanel';
import { LeaveAsk } from '../../src/game/battle/leaveAsk';
import { TargetReadout } from '../../src/game/battle/TargetReadout';
import { SquadsView } from '../../src/game/squads/SquadsView';
import { MissionUi } from '../../src/game/squads/MissionUi';
import { ResearchView } from '../../src/game/research/ResearchView';
import { CallsUi } from '../../src/game/calls/CallsUi';
import { StrikeUi } from '../../src/game/aegis/StrikeUi';
import { ConvoyStrip } from '../../src/game/story/ConvoyStrip';
import { ShuttleStrip } from '../../src/game/eden/EdenHud';
import { SlotPicker } from '../../src/game/scenes/SlotPicker';
import { getArchetype } from '../../src/data/calls';
import { withCall } from '../calls/helpers';
import { researchColony } from '../research/helpers';
import { warColony } from '../ground/helpers';
import { H, W, type Build } from './sheets';
import { Text, type FakeScene } from './fakePhaser';

const s = (scene: FakeScene) => scene as unknown as Phaser.Scene;
const long = 'A long line of plain words that has to wrap onto several lines on a small screen.';
const frame = { w: W, h: H, top: 190, bottom: 56, wide: false };
const nothing = () => {};
const hudCalls = new Proxy({}, { get: () => nothing }) as never;

const unit = {
  id: 'u1',
  team: 'player',
  callsign: 'Okonkwo-Vance',
  nameKey: 'class.marksman.name',
  hp: 8,
  maxHp: 9,
  shield: 3,
  maxShield: 4,
  armor: 1,
  ap: 1,
  ammo: 3,
  maxAmmo: 4,
  medkits: 1,
  status: 'active',
  overwatch: true,
  hunkered: true,
  panicked: false,
  grit: false,
  shieldBroken: 0,
  fleeing: false,
};

function hud(scene: FakeScene, over: object): BattleHud {
  const h = new BattleHud(s(scene), hudCalls);
  h.layout(W, H);
  h.update({
    turn: 12,
    phase: 'player',
    enemiesLeft: 4,
    unit: unit as never,
    unitIsSelected: true,
    options: [],
    activeAction: null,
    detail: null,
    hasPending: false,
    busy: false,
    speed: 'x1',
    zoom: 1,
    mapShown: true,
    logOpen: false,
    objective: 'Bonus 12t | Charge the pylon and hold it',
    ...over,
  });
  return h;
}

/** The camera buttons float on the board: a card over the board covers them. */
function hideCamera(scene: FakeScene): void {
  for (const o of scene.all) {
    const words = (o as unknown as { list?: { text?: string }[] }).list?.map((c) => c.text);
    if (words?.some((w) => w === 'Rotate' || w === 'Overview' || w === 'Hide map'))
      o.setVisible(false);
  }
}

/** The Squads tab open on a war colony. */
export function squadsView(scene: FakeScene): SquadsView {
  const { s: state } = warColony(3);
  const view = new SquadsView(s(scene), {
    state,
    nowMinute: () => state.minute,
    dispatch: () => null,
    note: nothing,
    frame: () => frame,
    openMission: nothing,
  } as never);
  view.show();
  view.layout();
  return view;
}

export const BATTLE_SHEETS: Record<string, Build> = {
  'battle/BattleHud.ts': (scene) => {
    hud(scene, {});
  },
  'battle/BattleHud.ts#confirm': (scene) => {
    hud(scene, { hasPending: true, detail: long });
    // the hint is a card over the board, and so over the camera buttons on it
    hideCamera(scene);
  },
  'battle/BattleHud.ts#log': (scene) => {
    const h = hud(scene, {});
    // the log covers what is under it: only its own words are looked at
    const before = scene.all.filter((o) => o.visible);
    for (const o of before) o.setVisible(false);
    h.setLogOpen(true);
    for (const o of before) o.setVisible(true);
    h.setLog([long, long, long, long]);
    h.showResult(null);
    // what the log covers
    hideCamera(scene);
    for (const o of scene.all) {
      if (o instanceof HudButton && o.y > 120) o.setVisible(false);
      if (o instanceof Text && o.y > 220 && !o.text.startsWith('A long')) o.setVisible(false);
    }
  },
  'battle/BattleHud.ts#result': (scene) => {
    const h = hud(scene, {});
    // the result covers everything under it
    for (const o of scene.all) o.setVisible(false);
    h.showResult({ outcome: 'aborted', stats: `${long}\n${long}` });
  },
  'battle/AfterActionPanel.ts': (scene) => {
    new AfterActionPanel(s(scene), nothing).show(
      {
        title: 'Victory',
        tone: 'ok',
        subtitle: 'Recon at the Relay',
        rows: [1, 2, 3, 4, 5].map(() => ({
          head: 'Okonkwo-Vance  Marksman',
          detail: 'HP 8/9, wounded, 2 kills, 40 XP, promoted to Corporal',
          tone: 'ok' as const,
        })),
        summary: ['40 Alloys, 2 salvage'],
        note: 'The squad is home in 40 minutes.',
      } as never,
      W,
      H,
    );
    return { shows: ['Victory', 'Okonkwo', 'Read on'] };
  },
  'battle/leaveAsk.ts': (scene) => {
    new LeaveAsk(s(scene)).show({
      text: long,
      size: () => ({ w: W, h: H }),
      leave: nothing,
      keep: nothing,
    });
  },
  'battle/TargetReadout.ts': (scene) => {
    new TargetReadout(s(scene)).show('e1', {
      hit: 95,
      graze: 10,
      crit: 25,
      damageMin: 3,
      damageMax: 5,
    } as never);
  },
  'squads/SquadsView.ts': (scene) => {
    squadsView(scene);
    return { shows: ['Squad'] };
  },
  'squads/MissionUi.ts': (scene) => {
    const ui = new MissionUi(s(scene), {
      frame: () => frame,
      avoid: () => ({ sheet: null, overlay: false }),
      openMission: nothing,
      openEvent: nothing,
      openAlert: nothing,
      fight: nothing,
      closeOthers: nothing,
    } as never);
    ui.setLine({ missionId: 'm1', text: long, fight: true } as never);
    ui.place(8, 196, W - 16, true);
    ui.announce({ missionId: 'm1', toast: long, tone: 'good', rows: [] } as never, 0);
    return { shows: ['A long line', 'Open mission'] };
  },
  'research/ResearchView.ts': (scene) => {
    const state = researchColony(1);
    const view = new ResearchView(s(scene), {
      state,
      dispatch: () => null,
      note: nothing,
      frame: () => frame,
    });
    view.viewport = { x: 0, y: 190, w: W, h: H - 246 };
    view.show();
    view.layout();
    const scroll = view as unknown as { scroll: number; draw(): void };
    return {
      shows: ['Research', 'Queue'],
      // a page on, where the trees stand
      then: () => {
        scroll.scroll = 180;
        scroll.draw();
      },
    };
  },
  'calls/CallsUi.ts': (scene) => {
    const call = withCall('act2', 'listening_post', getArchetype('listening_post').twists[0]!).s;
    const ui = new CallsUi(s(scene), {
      state: () => call,
      minute: () => call.minute,
      area: () => ({ x: 0, y: 190, w: W, h: H - 246 }),
      open: nothing,
      closeOthers: nothing,
      changed: nothing,
    });
    ui.openList();
    return { shows: ['Close'] };
  },
  'aegis/StrikeUi.ts': (scene) => {
    const ui = new StrikeUi(s(scene), {} as never);
    ui.setLines([
      {
        attackId: 'a1',
        status: 'inbound',
        hex: '1,1',
        text: 'Aegis strike inbound at Relay, 2 hexes NE of Landfall Base. Lands in 23 min.',
        detail: 'Odds 65% fair. Garrison 4 against a force of 6.',
        tone: 'bad',
        actions: [
          { id: 'defend', labelKey: 'ui.colony.close', enabled: true },
          { id: 'auto', labelKey: 'ui.colony.more', enabled: true },
          { id: 'leave', labelKey: 'ui.colony.less', enabled: true },
        ],
        chip: 'Strike at Flats, lands in 4 h 25 min',
        tap: null,
      } as never,
    ]);
    ui.place(8, 196, W - 16, true);
    return { shows: ['Aegis strike inbound'] };
  },
  'story/ConvoyStrip.ts': (scene) => {
    new ConvoyStrip(s(scene), nothing).place(
      { title: 'The Long Convoy', line: long, tone: 'warn', frac: 0.5 } as never,
      8,
      196,
      W - 16,
    );
  },
  'eden/EdenHud.ts': (scene) => {
    const strip = new ShuttleStrip(s(scene), { order: nothing, bay: nothing });
    strip.setVisible(true);
    strip.update({
      countdown: 'Next run in 2 h 40 min',
      line: '',
      due: false,
      manifest: 'Manifest: 40 Alloys',
      cargo: 'Cargo 60 of 80',
      last: 'Last run: intercepted, 20 Alloys lost',
      status: 'Holding for the window',
      odds: 'Interception 20%',
      short: 'Short of Rations',
      orders: ['launch', 'hold', 'evade'].map((id) => ({
        id,
        label: 'Launch now',
        detail: 'Safer',
        active: false,
        enabled: true,
        icon: 'x',
      })),
    } as never);
    strip.place(8, 196, W - 16);
    return { shows: ['Next run', 'Cargo'] };
  },
  'scenes/SlotPicker.ts': (scene) => {
    new SlotPicker({
      scene: s(scene),
      sync: { list: () => new Promise(() => {}) } as never,
      signIn: () => new Promise(() => {}),
      onPlay: nothing,
      onChange: nothing,
    }).open();
    return { shows: ['COLONIES', 'Back'] };
  },
};
