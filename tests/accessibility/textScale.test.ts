import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { writeSetting, type TextSize } from '../../src/game/settings';
import { nextPage } from '../../src/game/ui/tapPage';
import { useLegibleFonts } from '../../src/game/ui/theme';
import { audit } from './audit';
import { fakeScene, Text } from './fakePhaser';
import { H, SHEETS, W } from './sheets';
import { BATTLE_SHEETS, squadsView } from './sheets2';
import { STORY_SHEETS } from './sheets3';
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
const ALL = { ...SHEETS, ...BATTLE_SHEETS, ...STORY_SHEETS, ...CODEX_SHEETS };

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

/** Files that draw words and are not laid out above, each with the reason. */
const ELSEWHERE: Record<string, string> = {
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
