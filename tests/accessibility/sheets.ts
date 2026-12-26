/** One way to open every screen that draws words, on a small screen with a full load of them (textScale.test.ts). */
import { t } from '../../src/i18n';
import type { FakeScene } from './fakePhaser';
import { PickList } from '../../src/game/colony/PickList';
import { DetailPanel, TabBar, TopBar, EventLine, TAB_H } from '../../src/game/colony/ColonyHud';
import { BuildMenu } from '../../src/game/colony/BuildMenu';
import { TipCard } from '../../src/game/colony/TipCard';
import { HoverCard } from '../../src/game/colony/feel/HoverCard';
import { KeysCard } from '../../src/game/colony/feel/KeysCard';
import { roomHover } from '../../src/game/colony/feel/hoverModel';
import { ActionCluster, ModeBanner } from '../../src/game/colony/ColonyControls';
import { ColonistMore } from '../../src/game/colony/ColonistMore';
import { ReportPanel } from '../../src/game/colony/ReportPanel';
import { topBarModel } from '../../src/game/colony/colonyText';
import { demoReport } from '../../src/game/colony/demoReport';
import { lookupFrom, reportModel } from '../../src/game/colony/reportText';
import { runningColony } from '../colony/helpers';

export const W = 360;
export const H = 640;

export interface Built {
  /** Words that must be on screen. */
  shows?: string[];
  /** Run before the audit, for a second state worth checking (scrolled to the end, opened). */
  then?: () => void;
}
export type Build = (scene: FakeScene) => Built | void;

const s = (scene: FakeScene) => scene as unknown as Phaser.Scene;
const long = 'A long line of plain words that has to wrap onto several lines on a small screen.';
const vp = { x: 0, y: 150, w: W, h: H - 150 - TAB_H };

export const SHEETS: Record<string, Build> = {
  'colony/PickList.ts': (scene) => {
    const list = new PickList(s(scene));
    list.open(
      {
        title: 'Assign a worker to the Hydroponics Bay',
        rows: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
          id: `r${i}`,
          label: 'Specialist Okonkwo-Vance of the Second Watch',
          detail: long,
          tag: 'Trait x2',
          onPick: () => {},
        })),
        tabs: ['a', 'b', 'c'].map((id) => ({ id, labelKey: 'ui.colony.close' })),
        action: { labelKey: 'ui.colony.close', onClick: () => {} },
      },
      { w: W, h: H, top: 150, bottom: TAB_H, wide: false },
    );
    list.setNotice(long);
    return { shows: ['Specialist Okonkwo-Vance', 'A long line', 'Trait x2'] };
  },
  'colony/ColonyHud.ts#top': (scene) => {
    const state = runningColony(3);
    const bar = new TopBar(s(scene), () => {});
    bar.update({ ...topBarModel(state), hungry: true });
    bar.setOffline(true);
    bar.layout(W, H);
    return { shows: ['Rations', 'Hungry', 'More', 'Offline'] };
  },
  'colony/ColonyHud.ts#tabs': (scene) => {
    new TabBar(s(scene)).layout(W, H);
  },
  'colony/ColonyHud.ts#panel': (scene) => {
    const panel = new DetailPanel(s(scene), () => {});
    panel.setActions(
      [1, 2, 3, 4].map((i) => ({
        id: `a${i}`,
        labelKey: 'ui.settings.palette',
        enabled: i > 2,
        reasonKey: 'ui.settings.motion_detail',
        onClick: () => {},
      })),
      false,
    );
    panel.show(
      [
        { kind: 'title', text: 'Hydroponics Bay, tier 2' },
        { kind: 'sub', text: long },
        { kind: 'head', text: 'Workers' },
        { kind: 'kv', text: 'Output an hour', value: '120 Rations' },
        { kind: 'bar', text: '', frac: 0.5 },
        { kind: 'warn', text: long },
        { kind: 'dim', text: long },
        { kind: 'text', text: long },
      ],
      { mode: 'sheet', screenW: W, screenH: H, top: 150, bottom: TAB_H },
    );
    return { shows: ['Hydroponics Bay', 'Workers'] };
  },
  'colony/ColonyHud.ts#events': (scene) => {
    const line = new EventLine(s(scene));
    line.show(long, 0);
    line.place(8, 160, W - 16, 1);
  },
  'colony/BuildMenu.ts': (scene) => {
    const menu = new BuildMenu(
      s(scene),
      () => {},
      () => {},
    );
    menu.show(runningColony(3), { mode: 'sheet', screenW: W, screenH: H, top: 150, bottom: TAB_H });
    return { shows: ['Build', 'Alloys'] };
  },
  'colony/TipCard.ts': (scene) => {
    const card = new TipCard(
      s(scene),
      () => {},
      () => {},
    );
    card.show('ui.settings.motion_detail', vp);
  },
  'colony/feel/KeysCard.ts': (scene) => {
    new KeysCard(s(scene)).open();
    return { shows: ['Keys', 'Move the view', 'Close'] };
  },
  'colony/feel/HoverCard.ts': (scene) => {
    const state = runningColony(3);
    const room = state.rooms.find((r) => r.type === 'hydroponics')!;
    new HoverCard(s(scene)).show(roomHover(state, room.id)!, W - 4, H - 4, {
      x: 0,
      y: 0,
      w: W,
      h: H,
    });
    return { shows: ['Crew'] };
  },
  'colony/ColonyControls.ts#cluster': (scene) => {
    const cluster = new ActionCluster(s(scene), {
      onBuild: () => {},
      onCollectAll: () => {},
      onDig: () => {},
      onSection: () => {},
    });
    cluster.setVisible(true);
    cluster.update(runningColony(3));
    cluster.layout(vp, false);
    return { shows: ['Collect all'] };
  },
  'colony/ColonyControls.ts#banner': (scene) => {
    new ModeBanner(s(scene), () => {}).show('ui.settings.motion_detail', undefined, vp);
  },
  'colony/ColonistMore.ts': (scene) => {
    new ColonistMore(s(scene), () => {}).place({ x: 180, y: 300 });
  },
  'colony/ReportPanel.ts': (scene) => {
    const state = runningColony(3);
    const report = new ReportPanel(s(scene));
    report.open(reportModel(demoReport(state), lookupFrom(state)), {
      w: W,
      h: H,
      top: 150,
      bottom: TAB_H,
      wide: false,
    });
    void t;
    return { shows: ['Made'] };
  },
};
