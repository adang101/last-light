import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { PALETTES, writeSetting, type PaletteId } from '../../src/game/settings';
import {
  composite,
  contrast,
  deltaE,
  distance,
  simulate,
  type Vision,
} from '../../src/game/ui/colourVision';
import {
  FILL_RATIO,
  TEXT_RATIO,
  chrome,
  panelScheme,
  semantics,
  type PanelVariant,
  type Semantics,
} from '../../src/game/ui/palettes';
import { hatchStripes } from '../../src/game/ui/hatch';
import { COLORS, FONT_MONO, PALETTE, THEME, useLegibleFonts } from '../../src/game/ui/theme';
import { AEGIS_INK, edenKeys, edenTextures } from '../../src/game/eden/art';
import { MISSION_TINT } from '../../src/game/eden/mapPlan';
import { pieceArt } from '../../src/game/pixel/eden/pieces';
import { SWAPPED_KEYS, edenSwap } from '../../src/game/pixel/eden/swap';
import { rgba } from '../../src/game/pixel/palette';
import { tables } from '../../src/i18n';

const VARIANTS = PALETTES.filter((p): p is Vision => p !== 'off');
const CONTRASTS = [false, true];
const PANELS: PanelVariant[] = ['panel', 'bar', 'button', 'active', 'primary', 'alert', 'danger'];

/** The colours that must not be taken for one another, and how far apart (CIEDE2000) they must look. */
const GROUPS: Record<string, { min: number; of: (s: Semantics) => number[] }> = {
  bands: { min: 20, of: (s) => [s.good, s.mid, s.bad] },
  health: { min: 20, of: (s) => [s.good, s.hpMid, s.hpLow] },
  sides: { min: 20, of: (s) => [s.squad, s.vael, s.attention, s.heal] },
  tiers: { min: 18, of: (s) => [...s.tiers] },
  table: { min: 20, of: (s) => [s.held, s.zone, s.signature, s.contested] },
  lanes: { min: 20, of: (s) => [s.squad, s.strike] },
  intel: { min: 20, of: (s) => [s.intelPartial, s.intelFull] },
  words: { min: 20, of: (s) => [s.goodCss, s.midCss, s.badCss] },
};

/** The closest pair of a group, as `vision` sees it. */
function closest(colours: readonly number[], vision: Vision | null): number {
  let least = Infinity;
  colours.forEach((a, i) => {
    for (const b of colours.slice(i + 1)) least = Math.min(least, distance(a, b, vision));
  });
  return least;
}

/** Every surface UI text sits on: the plain ones, and each panel's fill over the brightest thing that can be behind. */
function surfaces(s: Semantics, high: boolean): number[] {
  const c = chrome(high);
  const out = [c.background, c.panel, c.panelActive];
  for (const v of PANELS) {
    if (v === 'primary') continue;
    const m = /rgba\((\d+),(\d+),(\d+),([\d.]+)\)/.exec(panelScheme(v, s, high).fill)!;
    const fill = (Number(m[1]) << 16) | (Number(m[2]) << 8) | Number(m[3]);
    out.push(composite(fill, Number(m[4]), BRIGHTEST));
  }
  return out;
}
/** Pale regolith in daylight: the brightest ground a HUD panel lies over. */
const BRIGHTEST = 0xbb8a5e;

afterEach(() => {
  writeSetting('palette', 'off');
  writeSetting('highContrast', false);
  useLegibleFonts(false);
});

describe('the measuring tools', () => {
  it('matches the published CIEDE2000 pairs (Sharma, Wu and Dalal 2005)', () => {
    const pairs: [number, number, number, number, number, number, number][] = [
      [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
      [50, 2.49, -0.001, 50, -2.49, 0.0009, 7.1792],
      [50, 2.5, 0, 73, 25, -18, 27.1492],
      [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
      [2.0776, 0.0795, -1.135, 0.9033, -0.0636, -0.5514, 0.9082],
    ];
    for (const [l1, a1, b1, l2, a2, b2, want] of pairs)
      expect(deltaE([l1, a1, b1], [l2, a2, b2])).toBeCloseTo(want, 4);
  });

  it('leaves greys alone, and brings red and green together only where it should', () => {
    for (const v of VARIANTS)
      for (const grey of [0x000000, 0x808080, 0xffffff])
        expect(distance(simulate(grey, v), grey)).toBeLessThan(1);
    // the same brightness of red and green: far apart, and nearly one colour to two of the three
    const [red, green] = [0xb06a40, 0x868030];
    expect(distance(red, green)).toBeGreaterThan(20);
    expect(distance(red, green, 'deuteranopia')).toBeLessThan(8);
    expect(distance(red, green, 'tritanopia')).toBeGreaterThan(15);
    expect(contrast(0x000000, 0xffffff)).toBeCloseTo(21, 5);
  });
});

describe('colour-blind palettes', () => {
  for (const vision of VARIANTS)
    for (const high of CONTRASTS)
      it(`${vision}${high ? ' in high contrast' : ''}: every group stays distinct`, () => {
        const s = semantics(vision, high);
        const failures = Object.entries(GROUPS).flatMap(([name, g]) => {
          return [vision, null]
            .map((v) => ({ v, d: closest(g.of(s), v) }))
            .filter(({ v, d }) => d < (v ? g.min : 10))
            .map(({ v, d }) => `${name} for ${v ?? 'normal vision'}: ${d.toFixed(1)}`);
        });
        expect(failures).toEqual([]);
      });

  it('are needed: the standard colours fail these limits for each vision type', () => {
    const s = semantics('off', false);
    for (const v of VARIANTS)
      expect(
        Object.entries(GROUPS).some(([k, g]) => k !== 'intel' && closest(g.of(s), v) < g.min),
      ).toBe(true);
  });
});

describe('contrast', () => {
  for (const palette of PALETTES)
    for (const high of CONTRASTS)
      it(`${palette}${high ? ', high' : ''}: text and fills read on every surface`, () => {
        const s = semantics(palette, high);
        const c = chrome(high);
        const ratio = high ? TEXT_RATIO.high : TEXT_RATIO.normal;
        const text = {
          text: c.text,
          textDim: c.textDim,
          holo: c.holo,
          good: s.goodCss,
          mid: s.midCss,
          bad: s.badCss,
        };
        const low: string[] = [];
        for (const [name, colour] of Object.entries(text))
          for (const on of surfaces(s, high))
            if (contrast(colour, on) < ratio)
              low.push(`${name} on ${on.toString(16)}: ${contrast(colour, on).toFixed(2)}`);
        s.tiers.forEach((t, i) => {
          if (contrast(t, c.panel) < (high ? ratio : 3)) low.push(`tier ${i + 1}`);
        });
        if (contrast(c.textOnAccent, c.accent) < ratio) low.push('text on the primary button');
        const fills = [s.good, s.mid, s.bad, s.hpMid, s.hpLow, s.squad, s.vael, s.attention];
        for (const f of [...fills, s.heal])
          if (contrast(f, c.panel) < (high ? FILL_RATIO.high : FILL_RATIO.normal))
            low.push(`fill ${f.toString(16)}`);
        expect(low).toEqual([]);
      });

  it('high contrast has solid panels with brighter, thicker edges', () => {
    const s = semantics('off', true);
    for (const v of PANELS) {
      const on = panelScheme(v, s, true);
      expect(on.fill).toMatch(/,1\)$/);
      expect(on.line).toBeGreaterThan(panelScheme(v, semantics('off', false), false).line);
      if (v === 'primary') continue;
      const m = /rgba\((\d+),(\d+),(\d+),1\)/.exec(on.edge)!;
      const edge = (Number(m[1]) << 16) | (Number(m[2]) << 8) | Number(m[3]);
      expect(contrast(edge, chrome(true).panel)).toBeGreaterThan(4.5);
    }
  });
});

describe('the options reach the theme', () => {
  it('the strike and mission cards read in every combination', () => {
    const hex = (css: string) => Number.parseInt(css.slice(1), 16);
    for (const palette of PALETTES)
      for (const high of CONTRASTS) {
        writeSetting('palette', palette);
        writeSetting('highContrast', high);
        const need = high ? TEXT_RATIO.high : TEXT_RATIO.normal;
        for (const [card, words] of [
          [COLORS.dangerPanel, COLORS.dangerCss],
          [COLORS.alertPanel, COLORS.amberCss],
        ] as const) {
          const on = composite(card, high ? 1 : 0.94, BRIGHTEST);
          for (const w of [words, COLORS.textDim, COLORS.text])
            expect(contrast(hex(w), on), `${palette} ${high} ${w}`).toBeGreaterThanOrEqual(need);
        }
      }
  });

  it('changes the colours at once and gives them back', () => {
    const before = { ...COLORS };
    const rev = THEME.rev;
    writeSetting('palette', 'deuteranopia');
    const s = semantics('deuteranopia', false);
    expect(PALETTE.hpGood).toBe(s.good);
    expect(COLORS.danger).toBe(s.bad);
    expect(AEGIS_INK.tiers).toEqual(s.tiers);
    expect([MISSION_TINT.route, AEGIS_INK.strike]).toEqual([s.squad, s.strike]);
    expect(THEME.rev).toBeGreaterThan(rev);
    writeSetting('highContrast', true);
    expect(COLORS.text).toBe('#ffffff');
    writeSetting('palette', 'off');
    writeSetting('highContrast', false);
    expect(COLORS).toEqual(before);
  });

  it('switches the fonts by live binding', () => {
    const before = FONT_MONO;
    useLegibleFonts(true);
    expect(FONT_MONO).toMatch(/^"Legible Text", "IBM Plex Mono"/);
    useLegibleFonts(false);
    expect(FONT_MONO).toBe(before);
  });
});

describe('the war table', () => {
  const theme = (palette: PaletteId) => ({ palette, sem: semantics(palette, false) });
  const swapped = edenTextures()
    .map((t) => t.key)
    .filter((k) => SWAPPED_KEYS.test(k));

  it('keeps its own art while the option is off, and off the overlays always', () => {
    for (const k of swapped) expect(edenSwap(k, theme('off'))).toBeNull();
    for (const k of [edenKeys.feature('foundry'), edenKeys.road(0), edenKeys.battleBeacon])
      expect(edenSwap(k, theme('protanopia'))).toBeNull();
  });

  it('gives every overlay piece its colour from the variant', () => {
    expect(swapped.length).toBeGreaterThan(30);
    const missed: string[] = [];
    for (const p of VARIANTS)
      for (const k of swapped) {
        const swap = edenSwap(k, theme(p))!;
        const used = [...pieceArt(k)!.colours()].filter((i) => swap.has(i));
        if (!used.some((i) => swap.get(i)!.join() !== rgba(i).join())) missed.push(`${p} ${k}`);
        for (const i of used) if (swap.get(i)![3] !== rgba(i)[3]) missed.push(`${p} ${k} opacity`);
      }
    expect(missed).toEqual([]);
  });

  it('draws the ground overlays as far apart as the palette promises', () => {
    // the brightest opaque tone each piece really shows
    const shown = (key: string, p: Vision): number => {
      const swap = edenSwap(key, theme(p))!;
      const lit = [...pieceArt(key)!.colours()]
        .map((i) => swap.get(i))
        .filter((c) => c && c[3] === 255)
        .map((c) => (c![0] << 16) | (c![1] << 8) | c![2]);
      return lit.sort((a, b) => contrast(b, 0) - contrast(a, 0))[0]!;
    };
    for (const p of VARIANTS) {
      const seen = [edenKeys.border(0), edenKeys.zone(0), edenKeys.signalPulse(2, 0)];
      expect(
        closest(
          seen.map((k) => shown(k, p)),
          p,
        ),
      ).toBeGreaterThan(15);
    }
  });
});

describe('nothing by colour alone', () => {
  it('hatches the red band inside its bar', () => {
    for (const [w, h] of [
      [120, 8],
      [31, 8],
      [60, 3],
    ] as const) {
      const lines = hatchStripes(w, h);
      expect(lines.length).toBeGreaterThan(3);
      for (const l of lines) {
        expect(Math.min(l.x1, l.x2)).toBeGreaterThanOrEqual(0);
        expect(Math.max(l.x1, l.x2)).toBeLessThanOrEqual(w);
        expect(Math.min(l.y1, l.y2)).toBeGreaterThanOrEqual(-1e-9);
        expect(Math.max(l.y1, l.y2)).toBeLessThanOrEqual(h + 1e-9);
      }
    }
    expect(hatchStripes(0, 8)).toEqual([]);
  });

  it("draws a strike lane in another shape than a squad's route", () => {
    for (let d = 0; d < 6; d++) {
      const shape = (key: string): string =>
        pieceArt(key)!
          .px.map((c) => (c ? 1 : 0))
          .join('');
      expect(shape(edenKeys.strikeRoute(d))).not.toBe(shape(edenKeys.route(d)));
      // crosses: somewhere five px run down each diagonal, with nothing directly beside the middle
      const b = pieceArt(edenKeys.strikeRoute(d))!;
      const lit = (x: number, y: number): boolean => rgba(b.px[y * b.w + x]!)[0] > 120;
      let crosses = 0;
      for (let y = 2; y < b.h - 2; y++)
        for (let x = 2; x < b.w - 2; x++)
          if (
            [-2, -1, 0, 1, 2].every((k) => lit(x + k, y + k) && lit(x + k, y - k)) &&
            !lit(x + 1, y) &&
            !lit(x, y + 1)
          )
            crosses++;
      expect(crosses).toBeGreaterThan(1);
    }
  });
});

/** The code points a WOFF2 file maps to a glyph (its cmap, formats 4 and 12). */
function codePoints(font: Buffer): Set<number> {
  let at = 48;
  const base128 = (): number => {
    let n = 0;
    for (;;) {
      const b = font[at++]!;
      n = n * 128 + (b & 127);
      if (b < 128) return n;
    }
  };
  // the tables lie end to end in one Brotli stream, in the order of the directory
  let offset = 0;
  let cmapAt = -1;
  for (let i = 0; i < font.readUInt16BE(12); i++) {
    const flags = font[at++]!;
    const tag = flags & 63;
    if (tag === 63) at += 4;
    let length = base128();
    const version = flags >> 6;
    if (tag === 10 || tag === 11 ? version === 0 : version !== 0) length = base128();
    if (tag === 0) cmapAt = offset;
    offset += length;
  }
  const data = brotliDecompressSync(font.subarray(at, at + font.readUInt32BE(20)));
  const cmap = data.subarray(cmapAt);
  const out = new Set<number>();
  for (let t = 0; t < cmap.readUInt16BE(2); t++) {
    const sub = cmap.subarray(cmap.readUInt32BE(8 + t * 8));
    const format = sub.readUInt16BE(0);
    if (format === 4) {
      const x2 = sub.readUInt16BE(6);
      for (let i = 0; i < x2; i += 2) {
        const end = sub.readUInt16BE(14 + i);
        const start = sub.readUInt16BE(16 + x2 + i);
        for (let c = start; c <= end && c < 0xffff; c++) out.add(c);
      }
    } else if (format === 12) {
      for (let i = 0; i < sub.readUInt32BE(12); i++)
        for (let c = sub.readUInt32BE(16 + i * 12); c <= sub.readUInt32BE(20 + i * 12); c++)
          out.add(c);
    }
  }
  return out;
}

describe('the legible font', () => {
  const dir = join(__dirname, '../../src/game/ui/fonts');
  const read = (f: string): Buffer => readFileSync(join(dir, f));

  it('ships two latin files with their licence', () => {
    expect(read('atkinson-hyperlegible-next-LICENSE.txt').toString()).toContain(
      'SIL Open Font License, Version 1.1',
    );
    const css = read('legible.css').toString();
    const files = [...new Set([...css.matchAll(/url\('\.\/([^']+)'\)/g)].map((m) => m[1]!))];
    expect(files).toHaveLength(2);
    for (const f of files) {
      expect(read(f).subarray(0, 4).toString()).toBe('wOF2');
      expect(read(f).length).toBeLessThan(20_000);
    }
  });

  it("has every letter and mark of the game's strings, but the few symbols no UI font here has", () => {
    // these come from the system fonts behind it, as they do behind the standard ones
    const SYSTEM = [...'\u22ef\u25bc\u25b2\u2192\u2713'];
    const used = new Set(Object.values(tables.en).join(''));
    for (const w of [400, 700]) {
      const has = codePoints(read(`atkinson-hyperlegible-next-latin-${w}-normal.woff2`));
      expect(has.size).toBeGreaterThan(180);
      const missing = [...used].filter(
        (c) => c > ' ' && !has.has(c.codePointAt(0)!) && !SYSTEM.includes(c),
      );
      expect(missing).toEqual([]);
    }
  });
});
