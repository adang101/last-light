import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { writeSetting, type TextSize } from '../../src/game/settings';
import { nextPage } from '../../src/game/ui/tapPage';
import { useLegibleFonts } from '../../src/game/ui/theme';
import { audit } from './audit';
import { fakeScene, Text, type Obj } from './fakePhaser';
import { H, SHEETS, W } from './sheets';
import type { FakeScene } from './fakePhaser';
import { BattleHud } from '../../src/game/battle/BattleHud';
import { HudButton } from '../../src/game/battle/HudButton';
import { DetailPanel, TAB_H } from '../../src/game/colony/ColonyHud';
import { briefingFirst, briefingModel, defaultDraft } from '../../src/game/squads/briefingModel';
import { orderOptions } from '../../src/game/eden/shuttleStrip';
import { stepOnline, warColony } from '../ground/helpers';
import { nextEvent } from '../ground/forcing';
import { applyAction } from '../../src/shared/colony/actions';
import { eventShowAt } from '../../src/shared/ground/midMission';
import { eventCardActions, eventCardRows } from '../../src/game/ground/groundModel';
import { t } from '../../src/i18n';
import { sheetFracFor } from '../../src/game/squads/MissionUi';
import { launch, target } from '../missions/helpers';
import { BATTLE_SHEETS, squadsView } from './sheets2';
import { STORY_SHEETS } from './sheets3';
import { STORE_SHEETS } from './sheets5';
import { SHIPBATTLE_SHEETS } from './sheets6';
import { CODEX_SHEETS } from './sheets4';

vi.mock('phaser', () => import('./fakePhaser'));

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => stored.set(k, v),
  removeItem: (k: string) => stored.delete(k),
});
vi.stubGlobal('location', { search: '' });
// painting canvases are accepted and left blank
const ink: object = new Proxy(() => ink, { get: () => ink, apply: () => ink });
vi.stubGlobal('document', {
  createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ink }),
});
vi.stubGlobal(
  'ImageData',
  class {
    data: Uint8ClampedArray;
    constructor(a: unknown, b: number) {
      this.data = a instanceof Uint8ClampedArray ? a : new Uint8ClampedArray((a as number) * b * 4);
    }
  },
);
// the title's painted backdrop is not drawn here
vi.mock('../../src/game/ui/backdrop', () => ({
  backdropDpr: () => 1,
  setBackdropCanvas: () => {},
  clearBackdrop: () => {},
}));

const FONTS = ['standard', 'legible'] as const;
const ALL = {
  ...SHEETS,
  ...SHIPBATTLE_SHEETS,
  ...BATTLE_SHEETS,
  ...STORY_SHEETS,
  ...CODEX_SHEETS,
  ...STORE_SHEETS,
};

describe('text at 150% on a 360 by 640 screen', () => {
  for (const [sheet, build] of Object.entries(ALL)) {
    it.each(FONTS)(`${sheet} fits with the %s font`, (font) => {
      writeSetting('textSize', 1.5);
      useLegibleFonts(font === 'legible');
      const scene = fakeScene(W, H);
      const built = build(scene);
      expect(audit(scene, W, H)).toEqual([]);
      // a screen with nothing drawn would pass the checks above: what must be read is named
      const read = scene.all.filter((o): o is Text => o instanceof Text && o.shown);
      for (const words of built?.shows ?? [])
        expect(read.map((o) => o.text).join('\n')).toContain(words);
      built?.then?.();
      expect(audit(scene, W, H)).toEqual([]);
    });
  }
});

// M4k: from 820 px up the story card is two columns, the picture large on one side and the words beside it
describe('the wide story card', () => {
  for (const [w, h] of [
    [1440, 900],
    [820, 640],
  ] as const) {
    for (const kind of ['chapter', 'portrait'] as const) {
      it.each([1, 1.5] as const)(`${kind} at ${w} by ${h}, text %s`, (size) => {
        writeSetting('textSize', size);
        useLegibleFonts(false);
        const scene = fakeScene(w, h);
        ALL[`story/StoryUi.ts#${kind}`]!(scene);
        expect(audit(scene, w, h)).toEqual([]);
        const all = scene.all.filter((o) => o.shown);
        // the images are the fake's plain objects: the biggest is the card's picture
        const art = all
          .filter((o) => o.constructor.name === 'Obj')
          .map((o) => o.bounds())
          .sort((a, b) => b.w * b.h - a.w * a.h)[0]!;
        expect(art.h).toBeGreaterThan(h * 0.4);
        const words = all.filter((o): o is Text => o instanceof Text && o.text !== '');
        const inText = words.filter((o) => !o.parentContainer);
        expect(inText.length).toBeGreaterThan(3);
        for (const o of inText) expect(o.bounds().x).toBeGreaterThanOrEqual(art.x + art.w);
      });
    }
  }
});

/** Files that draw words and are not laid out above, each with the reason. */
const ELSEWHERE: Record<string, string> = {
  'shipbattle/ShipBattleScene.ts':
    'centred wrapped lines over the fight (hint, story, arrows), checked in the browser check',
  'shipbattle/emberView.ts': 'room names and warnings on the pixel art, scaled with the camera',
  'shipbattle/enemyView.ts': 'room names on the pixel art, placed so that they do not collide',
  'shipbattle/effects.ts': 'short words rising from a shot, gone in a second',
  'ui/Button.ts': 'the button itself: laid out in every sheet above',
  'ui/TapScroll.ts': 'one button, placed by the list it pages',
  'battle/HudButton.ts': 'the button itself: laid out in the battle HUD',
  'battle/AbilityBarView.ts': 'numbers on the pixel art slots, at their designed size',
  'battle/UnitSprite.ts': 'labels over the figures on the pixel art',
  'battle/IsoRenderer.ts': 'words floating over the board',
  'battle/Minimap.ts': 'letters on the minimap picture',
  'battle/BattleScene.ts': 'a marker label on the board',
  'battle/missionFlow.ts': 'one centred line on a plain cover',
  'colony/IncidentFx.ts': 'plates on the cutaway art',
  'colony/feel/CarryView.ts': 'one short label inside each lit room, sized from its own words',
  'colony/ColonyScene.ts': 'single centred lines, room labels on the art, and one Zoom button',
  'eden/EdenView.ts': 'two buttons on the war table art (checked in the browser)',
  'eden/RegionLayer.ts': 'region tags on the war table, sized from their own words',
  'scenes/BootScene.ts': 'one centred loading line',
};

describe('every screen that draws words is checked', () => {
  const root = join(__dirname, '../../src/game');
  const drawing = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.ts') && !f.startsWith('art'))
    .filter((f) => /\.text\(|new (Button|HudButton)\(/.test(readFileSync(join(root, f), 'utf8')));
  const laidOut = new Set(Object.keys(ALL).map((k) => k.split('#')[0]));

  it('lays each one out, or says why not', () => {
    expect(drawing.filter((f) => !laidOut.has(f) && !(f in ELSEWHERE))).toEqual([]);
    expect(Object.keys(ELSEWHERE).filter((f) => !drawing.includes(f))).toEqual([]);
  });

  it('takes every font size through textPx or fontPx', () => {
    const raw: string[] = [];
    // labels on the pixel art keep their designed size; the hard light's label stands on the board
    const onArt = [
      'colony/IncidentFx.ts',
      'battle/UnitSprite.ts',
      'battle/AbilityBarView.ts',
      'battle/IsoRenderer.ts',
    ];
    for (const f of drawing.filter((f) => !onArt.includes(f))) {
      const source = readFileSync(join(root, f), 'utf8');
      // a size written out: `fontSize: '12px'`, or setFontSize with a number
      for (const [match] of source.matchAll(/fontSize: ['`][^,\n]*|setFontSize\(\s*['`\d][^)]*\)/g))
        raw.push(`${f}: ${match}`);
    }
    expect(raw).toEqual([]);
  });
});

/** What the roster's page button moves (private to the view). */
interface Paged {
  scroll: number;
  pageStep(): number;
  entries: { name: string }[];
  maxScroll(): number;
  rowSig: string;
  refresh(): void;
}

describe('paging the roster', () => {
  it.each([1, 1.5])('steps over no soldier at text size %s', (size) => {
    writeSetting('textSize', size as TextSize);
    useLegibleFonts(false);
    const scene = fakeScene(W, H);
    const view = squadsView(scene) as unknown as Paged;
    const seen = new Set<string>();
    for (let i = 0; i < 16; i++) {
      for (const o of scene.all) if (o instanceof Text && o.shown) seen.add(o.text);
      view.scroll = nextPage(view.scroll, view.maxScroll(), view.pageStep());
      view.rowSig = '';
      view.refresh();
    }
    expect(view.entries.length).toBeGreaterThan(5);
    // (an empty slot has no name)
    const names = view.entries.flatMap((e) => (e.name ? [e.name] : []));
    expect(names.filter((n) => !seen.has(n))).toEqual([]);
  });
});

/** Real battles keep at least 45% of a phone's height for the board (M4h part 3). */
describe('the battle board', () => {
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
  const sizes = [0.8, 1, 1.25, 1.5] as const;
  const screens = [
    [360, 640],
    [390, 844],
  ] as const;

  function battle(
    w: number,
    h: number,
    landmark: string | null = null,
    interact = true,
  ): { scene: FakeScene; hud: BattleHud } {
    const scene = fakeScene(w, h);
    const calls = new Proxy({}, { get: () => () => {} }) as never;
    const hud = new BattleHud(scene as unknown as Phaser.Scene, calls);
    hud.setInteractEnabled(interact);
    hud.setBarEnabled(true);
    hud.layout(w, h);
    hud.update({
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
      landmark,
    });
    return { scene, hud };
  }

  for (const [w, h] of screens) {
    for (const size of sizes) {
      it.each(FONTS)(`is 45% of ${w}x${h} at ${size} with the %s font`, (font) => {
        writeSetting('textSize', size);
        useLegibleFonts(font === 'legible');
        const { hud } = battle(w, h);
        const area = hud.boardArea;
        // less whatever stands across it (wider than one camera button): that height is not board
        const across = [...hud.avoidRects(), ...hud.cameraRects()]
          .filter((r) => r.w > 80 && r.y < area.y + area.h && r.y + r.h > area.y)
          .reduce((sum, r) => sum + r.h, 0);
        expect((area.h - across) / h).toBeGreaterThanOrEqual(0.45);
      });
    }
  }

  it('keeps a landmark’s line behind Notes when folded', () => {
    writeSetting('textSize', 1.5);
    useLegibleFonts(false);
    const { hud } = battle(
      360,
      640,
      'The Plough is 14 tiles north-east. Two legs of four are down.',
    );
    expect(hud.landmarkRect()).toBeNull();
    hud['toggleFold']('notes');
    expect(hud.landmarkRect()).not.toBeNull();
  });

  it('gives a landmark’s line a strip that leaves the board clear', () => {
    writeSetting('textSize', 1);
    useLegibleFonts(false);
    const { hud } = battle(
      390,
      844,
      'The Plough is 14 tiles north-east. Two legs of four are down.',
    );
    expect(hud.folded).toBe(false);
    const line = hud.landmarkRect()!;
    expect(line.y + line.h).toBeLessThanOrEqual(hud.boardArea.y);
    for (const r of hud.cameraRects()) expect(r.y).toBeGreaterThanOrEqual(line.y + line.h);
    expect(hud.boardArea.h / 844).toBeGreaterThanOrEqual(0.45);
  });

  it('keeps the standing controls on 390x844 at 100%', () => {
    writeSetting('textSize', 1);
    useLegibleFonts(false);
    expect(battle(390, 844).hud.folded).toBe(false);
  });

  it('opens the actions in a tray and shuts it on a choice', () => {
    writeSetting('textSize', 1.5);
    useLegibleFonts(false);
    const { scene, hud } = battle(360, 640);
    const button = (label: string) =>
      (scene.all as unknown[]).find(
        (o) =>
          o instanceof HudButton &&
          (o as unknown as Obj).shown &&
          (o as unknown as { list: unknown[] }).list.some(
            (c) => c instanceof Text && c.text === label,
          ),
      );
    expect(button('Dash')).toBeUndefined();
    hud['toggleFold']('actions');
    expect(button('Dash')).toBeDefined();
    expect(hud.avoidRects().length).toBe(1);
    expect(hud.closeTrays()).toBe(true);
    expect(button('Dash')).toBeUndefined();
  });
});

describe('large text on a phone', () => {
  it.each(FONTS)(
    'has Launch and the squad’s button on the briefing’s first screen (%s font)',
    (font) => {
      writeSetting('textSize', 1.5);
      useLegibleFonts(font === 'legible');
      const { s: state } = warColony(3);
      const hex = target(state, 2, 0, 'flats');
      const draft = defaultDraft(state, 'gather', state.minute);
      const brief = briefingModel(state, 'gather', hex, draft, state.minute)!;
      const sheet = briefingFirst(brief.sheet);
      const scene = fakeScene(W, H);
      const panel = new DetailPanel(scene as unknown as Phaser.Scene, () => {});
      panel.setActions(
        sheet.actions.map((a) => ({ ...a, onClick: () => {} })),
        false,
      );
      // under the tallest header (about 190 px at 150%)
      const top = 190;
      panel.show(sheet.rows, {
        mode: 'sheet',
        screenW: W,
        screenH: H,
        top,
        bottom: TAB_H,
        sheetFrac: sheet.sheetFrac,
        actionsFirst: true,
      });
      const shown = scene.all.filter((o): o is Text => o instanceof Text && o.shown);
      const launch = shown.find((o) => o.text === 'Launch');
      expect(launch).toBeDefined();
      expect(launch!.bounds().y + launch!.bounds().h).toBeLessThan(H - TAB_H);
      const words = shown.map((o) => o.text).join('\n');
      expect(words).toMatch(/Odds|odds/);
      expect(words).toContain(`Squad: ${draft.soldierIds.length} chosen`);
    },
  );

  it('shows a soldier on the Squads tab’s first screen', () => {
    writeSetting('textSize', 1.5);
    useLegibleFonts(false);
    const scene = fakeScene(W, H);
    const view = squadsView(scene) as unknown as { entries: { name: string }[] };
    const words = scene.all
      .filter((o): o is Text => o instanceof Text && o.shown)
      .map((o) => o.text);
    expect(words).toContain(view.entries[0]!.name);
  });

  it('words a shuttle order’s odds with their band', () => {
    const { s: state } = warColony(3);
    for (const o of orderOptions(state, state.minute, true)) {
      if (o.enabled) expect(o.detail).toMatch(/% \((good|fair|poor)\)/);
    }
  });
});

describe('a mid-mission decision card at large text', () => {
  it.each(FONTS)('has its first choice on the first screen (%s font)', (font) => {
    writeSetting('textSize', 1.5);
    useLegibleFonts(font === 'legible');
    const { s, ids } = warColony();
    const hex = target(s, 2, 0, 'flats');
    nextEvent(s, 'gather', hex, true);
    const sent = applyAction(s, launch('gather', hex, ids, 'auto'), s.minute);
    if (!sent.ok) throw new Error(sent.error);
    const state = stepOnline(sent.state, eventShowAt(sent.state, sent.state.missions[0]!)!).state;
    const m = state.missions[0]!;
    const actions = eventCardActions(
      state,
      m,
      state.minute,
      () => {},
      () => {},
    );
    const scene = fakeScene(W, H);
    const panel = new DetailPanel(scene as unknown as Phaser.Scene, () => {});
    panel.setActions(actions, false);
    // as MissionUi places it: the screen under the tallest header
    panel.show(eventCardRows(state, m, state.minute * 60_000), {
      mode: 'sheet',
      screenW: W,
      screenH: H,
      top: 190,
      bottom: TAB_H,
      sheetFrac: sheetFracFor('event'),
    });
    const shown = scene.all.filter((o): o is Text => o instanceof Text && o.shown);
    const first = t(actions[0]!.labelKey, actions[0]!.vars);
    expect(shown.map((o) => o.text)).toContain(first);
  });
});
