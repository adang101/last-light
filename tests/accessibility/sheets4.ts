/** The bell's list and the Codex's pages (M4h), on the list they are shown on. */
import { PickList } from '../../src/game/colony/PickList';
import type { SheetPage } from '../../src/game/colony/ShipUi';
import { BellButton } from '../../src/game/ui/BellButton';
import { codexEntry, codexRoot, codexSection, type CodexHost } from '../../src/game/codex/pages';
import { ReadMarks } from '../../src/game/codex/read';
import { NoticeHistory } from '../../src/game/notices/history';
import { noticesPage, type NoticesHost } from '../../src/game/notices/pages';
import { TAB_H } from '../../src/game/colony/ColonyHud';
import { strike } from '../aegisview/helpers';
import { begun } from '../campaign/actTwoStates';
import { H, W, type Build } from './sheets';
import type { FakeScene } from './fakePhaser';

const s = (scene: FakeScene) => scene as unknown as Phaser.Scene;
const long = 'A long line of plain words that has to wrap onto several lines on a small screen.';

function show(scene: FakeScene, page: SheetPage): void {
  const list = new PickList(s(scene));
  list.open(page.options(), { w: W, h: H, top: 150, bottom: TAB_H, wide: false });
  if (page.notice) list.setNotice(page.notice);
}

const colony = () => {
  const state = begun(3);
  strike(state, state.eden.landing);
  state.met = ['mote', 'kel_vas', 'plough_core'];
  return state;
};

function codex(scene: FakeScene): CodexHost {
  const state = colony();
  return {
    scene: s(scene),
    state: () => state,
    context: { tipSeen: () => true },
    marks: new ReadMarks(0, null),
    open: () => {},
    openKindlings: () => {},
    replay: () => {},
  };
}

function notices(): NoticesHost {
  const state = colony();
  const history = new NoticeHistory(0, null);
  history.toast({ missionId: 'm', toast: long, tone: 'ok', rows: [] }, state.minute - 90);
  return {
    state: () => state,
    nowMs: () => state.minute * 60_000,
    history,
    go: () => {},
    reopen: () => {},
    open: () => {},
  };
}

export const CODEX_SHEETS: Record<string, Build> = {
  'ui/BellButton.ts': (scene) => {
    const bell = new BellButton(s(scene), 1, () => {});
    bell.setCount(12);
    bell.setPosition(100, 100);
  },
  'notices/pages.ts#waiting': (scene) => {
    show(scene, noticesPage(notices()));
    return { shows: ['Notices', 'Aegis strike'] };
  },
  'notices/pages.ts#recent': (scene) => {
    show(scene, noticesPage(notices(), 'recent'));
    return { shows: ['A long line', 'ago'] };
  },
  'codex/pages.ts#root': (scene) => {
    show(scene, codexRoot(codex(scene)));
    return { shows: ['Codex', 'Archive fragments'] };
  },
  'codex/pages.ts#units': (scene) => {
    show(scene, codexSection(codex(scene), 'units'));
    return { shows: ['Aegis files', 'found'] };
  },
  'codex/pages.ts#unit': (scene) => {
    show(scene, codexEntry(codex(scene), 'units', 'unit:plough_core'));
    return { shows: ['Health'] };
  },
  'codex/pages.ts#log': (scene) => {
    show(scene, codexEntry(codex(scene), 'logs', 'log:word'));
    return { shows: ['Kel-Vas sent one word'] };
  },
  'codex/pages.ts#card': (scene) => {
    show(scene, codexEntry(codex(scene), 'tutorials', 'card:chapter:1'));
    return { shows: ['Play it again'] };
  },
};
