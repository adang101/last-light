import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { tables } from '../../src/i18n';
import { EndTurnControl, HOLD_MS } from '../../src/game/battle/endTurnControl';
import { nextPage } from '../../src/game/ui/tapPage';
import { cycleZoom } from '../../src/game/eden/mapView';
import { settingsRows } from '../../src/game/ui/settingsModel';
import { CODEX_SECTIONS } from '../../src/game/codex/model';
import { TIPS } from '../../src/game/colony/tips';
import { readSetting, writeSetting } from '../../src/game/settings';

const root = join(__dirname, '../../src/game');
const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => f.endsWith('.ts'));
const source = (f: string): string => readFileSync(join(root, f), 'utf8');
const en: Record<string, string> = tables.en;
const keys = Object.keys(en);

afterEach(() => writeSetting('relaxedTimers', 'standard'));

describe('every action has a label key', () => {
  it('has a string for every key an action is labelled with', () => {
    const missing: string[] = [];
    for (const f of files) {
      for (const [line] of source(f).matchAll(/(labelKey|nameKey)\s*[:=][^\n]*/g)) {
        for (const [, key] of line.matchAll(/'([a-z0-9_]+(?:\.[A-Za-z0-9_]+)+)'/g)) {
          if (!(key! in en)) missing.push(`${f}: ${key}`);
        }
        for (const [, prefix] of line.matchAll(/`([a-z0-9_]+\.[A-Za-z0-9_.]*)\$\{/g)) {
          if (!keys.some((k) => k.startsWith(prefix!))) missing.push(`${f}: ${prefix}*`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('labels every battle ability and every settings row', () => {
    const order = /ABILITY_ORDER[^=]*=\s*\[([^\]]*)\]/.exec(source('battle/BattleHud.ts'))![1]!;
    const abilities = [...order.matchAll(/'(\w+)'/g)].map((m) => m[1]!);
    expect(abilities.length).toBeGreaterThan(5);
    for (const type of [...abilities, 'interact']) expect(en[`battle.action.${type}`]).toBeTruthy();
    const rows = settingsRows({ signal: true });
    const always = ['textSize', 'font', 'palette', 'contrast', 'motion', 'speed', 'timers'];
    expect(rows.map((r) => r.id)).toEqual([...always, 'overlay']);
    for (const r of rows)
      expect([r.label, r.detail, r.value].every((s) => s && !s.includes('ui.'))).toBe(true);
    expect(settingsRows().map((r) => r.id)).toEqual(always);
  });

  it('stores each look option at a tap, and says its scene must start again', () => {
    const cases = [
      ['textSize', 'textSize', 1.25],
      ['font', 'legibleFont', true],
      ['palette', 'palette', 'deuteranopia'],
      ['contrast', 'highContrast', true],
    ] as const;
    for (const [id, key, value] of cases) {
      const before = readSetting(key);
      const row = settingsRows().find((r) => r.id === id)!;
      expect(row.restart).toBe(true);
      row.next();
      expect(readSetting(key)).toBe(value);
      writeSetting(key, before);
    }
  });

  it('changes a setting at a tap', () => {
    const value = () => settingsRows().find((r) => r.id === 'timers')!.value;
    const seen = [value()];
    for (let i = 0; i < 3; i++) {
      settingsRows()
        .find((r) => r.id === 'timers')!
        .next();
      seen.push(value());
    }
    expect(seen).toEqual(['Normal', 'Doubled', 'Off', 'Normal']);
  });
});

describe('the bell and the Codex', () => {
  it('have words for every tab, section and tutorial, and a name for the bell', () => {
    const bell = /nameKey = '([^']+)'/.exec(source('ui/BellButton.ts'))![1]!;
    const wanted = [
      bell,
      'ui.notices.tab.waiting',
      'ui.notices.tab.recent',
      'ui.codex.title',
      'ui.codex.replay',
      ...CODEX_SECTIONS.map((id) => `ui.codex.section.${id}`),
      ...TIPS.map((tip) => `codex.tip.${tip.id}`),
    ];
    expect(wanted.filter((key) => !en[key]?.trim())).toEqual([]);
  });
});

describe('every hold has a tap alternative', () => {
  it('ends the turn on two taps, with no window between them', () => {
    const c = new EndTurnControl();
    const tap = (at: number) => {
      c.press(at);
      c.release();
      return c.tap();
    };
    expect(tap(0)).toBe(false);
    expect(c.armed).toBe(true);
    expect(c.tick(3_600_000).end).toBe(false);
    expect(tap(3_600_000)).toBe(true);
    expect(c.armed).toBe(false);
  });

  it('still ends it on a hold, whose release is no tap', () => {
    const c = new EndTurnControl();
    c.press(0);
    expect(c.tick(HOLD_MS - 1).end).toBe(false);
    expect(c.tick(HOLD_MS).end).toBe(true);
    c.release();
    expect(c.tap()).toBe(false);
    expect(c.armed).toBe(false);
  });

  it('forgets an armed Confirm when something else is done', () => {
    const c = new EndTurnControl();
    c.tap();
    c.disarm();
    expect(c.tap()).toBe(false);
  });

  it('gives every hold button a click as well', () => {
    let seen = 0;
    for (const f of files.filter((x) => x !== 'battle/HudButton.ts')) {
      for (const [block] of source(f).matchAll(/new HudButton\([\s\S]*?\}\);/g)) {
        if (!block.includes('onHoldStart')) continue;
        seen++;
        expect(block, f).toContain('onClick:');
      }
    }
    expect(seen).toBe(1);
  });

  it('asks for Leave on a sheet, not inside a few seconds', () => {
    const ui = source('aegis/StrikeUi.ts');
    expect(ui).toContain("if (id === 'leave') this.host.confirmLeave(line);");
    expect(ui).not.toMatch(/delayedCall|CONFIRM_MS/);
    expect(source('colony/ShipUi.ts')).toContain('openLeave(');
  });
});

/**
 * Every place that follows a moving finger, and its tap path. A new one fails here until it has one.
 */
const DRAGS: Readonly<Record<string, string>> = {
  'colony/feel/ShipInput.ts':
    'carry: ⋯ or the sheet, then tap a room. pan: the arrows, or WASD. sweep: tap each tray',
  'shipbattle/hud.ts': "Power: tap a system's picture to add a pip, or tap a pip; Z X C V",
  'colony/scrollDrag.ts': 'the page button (TapScroll)',
  'colony/PickList.ts': 'the page button (TapScroll)',
  'colony/ReportPanel.ts': 'the page button (TapScroll)',
  'research/ResearchView.ts': 'the page button (TapScroll)',
  'squads/SquadsView.ts': 'the page button (TapScroll)',
  'battle/BattleHud.ts': 'the log: the page button (TapScroll)',
  'battle/BattleScene.ts':
    'camera: tap the minimap, Next unit, the zoom button. no hold or long-press',
  'battle/Minimap.ts': 'a tap on the minimap moves the camera too',
  'eden/EdenView.ts': 'camera: the Zoom button zooms; panning has no full tap path',
  'scenes/TitleScene.ts': 'parallax only: nothing to do',
  'calls/CallsUi.ts': 'the page button (TapScroll)',
};

describe('every long-press and drag has a tap path', () => {
  it('zooms the cutaway and the war table at a tap, in every act', () => {
    const scene = source('colony/ColonyScene.ts');
    expect(scene).toContain("labelKey: 'ui.access.zoom'");
    expect(scene).toContain('this.eden?.cycleZoom()');
    const limits = { min: 0.5, max: 1.5 };
    const seen = [limits.min];
    for (let i = 0; i < 3; i++) seen.push(cycleZoom(seen[i]!, 0.5, limits));
    expect(seen).toEqual([0.5, 1, 1.5, 0.5]);
    expect(cycleZoom(0.8, 0, limits)).toBeCloseTo(Math.sqrt(0.75));
  });

  it('knows each place that follows a finger', () => {
    const found = files.filter((f) => source(f).includes("'pointermove'")).sort();
    expect(found).toEqual(Object.keys(DRAGS).sort());
  });

  it('gives each scrolling list the page button', () => {
    for (const [f, path] of Object.entries(DRAGS)) {
      if (path.includes('TapScroll') && f !== 'colony/scrollDrag.ts')
        expect({ f, has: source(f).includes('new TapScroll(') }).toEqual({ f, has: true });
    }
    for (const f of files) {
      for (const [made] of source(f).matchAll(/new ScrollDrag\([\s\S]*?\n\s*\);/g))
        expect({ f, paged: made.includes('area:') }).toEqual({ f, paged: true });
    }
  });

  it('pages down and comes back to the start', () => {
    expect(nextPage(0, 500, 200)).toBe(200);
    expect(nextPage(400, 500, 200)).toBe(500);
    expect(nextPage(500, 500, 200)).toBe(0);
  });

  it('has a ⋯ for the colonist a long-press would pick up', () => {
    expect(en['ui.access.more']).toBe('⋯');
    expect(source('colony/ColonyScene.ts')).toContain('new ColonistMore(');
    // nothing is held still any more (M4k): a drag that starts on a person carries at once
    const presses = files.filter((f) => /CARRY_MS|longpress|longPress\(/.test(source(f)));
    expect(presses).toEqual([]);
  });
});
