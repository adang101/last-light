import { describe, expect, it } from 'vitest';
import { SCRIPTS } from '../../src/data/engagement/scripts';
import {
  CONTACT_STATES,
  contactState,
  prologueArt,
  prologueKeys as K,
  prologueTextures,
} from '../../src/game/pixel/prologue';
import { STEADFAST_SIZE, STEADFAST_STAGES } from '../../src/game/pixel/prologue/steadfast';
import { BRACE_SIZE } from '../../src/game/pixel/prologue/fx';
import {
  ENGAGEMENT_CARD_ICONS,
  ENGAGEMENT_ICONS,
  engagementIcon,
  engagementIconNominal,
} from '../../src/game/pixel/icons/engagementIcons';
import { pixelArtFor } from '../../src/game/pixel/icons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import { RANGE_DRONE_KINDS, RANGE_DRONE_RECOLOUR } from '../../src/game/pixel/rangeDrones';
import { bakeFrame } from '../../src/game/pixel/atlas';
import { crashSiteTheme, rangeTheme } from '../../src/game/pixel/boardThemes';
import {
  RANGE_PROP_KINDS,
  WRECK_PROP_KINDS,
  propPiece,
  runPiece,
} from '../../src/game/pixel/boardProps';
import { HAZARD, PALETTE, PEARL, TEAL, VIOLET } from '../../src/game/pixel/palette';
import { stencil, stencilWidth } from '../../src/game/pixel/ember/marks';
import { PixelBuffer } from '../../src/game/pixel/buffer';
import type { TileType } from '../../src/shared/battle';

const inPalette = (b: PixelBuffer): boolean => b.px.every((c) => c < PALETTE.length);

describe('P7 the prologue art', () => {
  it('bakes every key, in the palette, non-empty and deterministic', () => {
    const list = prologueTextures();
    expect(new Set(list.map((t) => t.key)).size).toBe(list.length);
    for (const t of list) {
      const b = t.make();
      expect(inPalette(b), t.key).toBe(true);
      // the wing with no craft left is the one empty frame
      if (!t.key.startsWith('prologue.strip.wing.0.')) expect(b.bounds(), t.key).not.toBeNull();
      expect(prologueArt(t.key) && pixelHash(prologueArt(t.key)!), t.key).toBe(pixelHash(b));
    }
    expect(prologueArt('prologue.nothing')).toBeNull();
  }, 60_000);

  it('draws Steadfast at its size for every stage, the fall changing each one', () => {
    const seen = new Set<number>();
    for (let s = 0; s < STEADFAST_STAGES; s++) {
      const b = prologueArt(K.steadfast(s))!;
      expect([b.w, b.h]).toEqual([STEADFAST_SIZE.w, STEADFAST_SIZE.h]);
      seen.add(pixelHash(b));
    }
    expect(seen.size).toBe(STEADFAST_STAGES);
  }, 60_000);

  it('has a look for every contact of every script, at every hull', () => {
    for (const script of Object.values(SCRIPTS))
      for (const c of script.contacts) {
        expect(CONTACT_STATES[c.id], c.id).toBeDefined();
        for (let hull = c.hull; hull >= 0; hull--) {
          const st = contactState(c.id, hull, c.hull, { feeding: true, vigil: 'charging' });
          expect(prologueArt(K.contact(c.id, st)), `${c.id} ${st}`).not.toBeNull();
        }
      }
  }, 60_000);

  it('keeps strip sprites small enough for a 320 x 72 strip and the brace round the Ember', () => {
    for (const t of prologueTextures()) {
      if (!t.key.startsWith('prologue.strip.') || t.key === K.band) continue;
      const b = t.make();
      expect(b.w, t.key).toBeLessThanOrEqual(170);
      expect(b.h, t.key).toBeLessThanOrEqual(80);
    }
    const brace = prologueArt(K.brace(0))!;
    expect([brace.w, brace.h]).toEqual([BRACE_SIZE.w, BRACE_SIZE.h]);
  }, 60_000);

  it('draws the engagement icons at their size, distinct, under colony keys', () => {
    const hashes = new Set<number>();
    for (const id of ENGAGEMENT_ICONS) {
      const b = engagementIcon(id);
      expect(inPalette(b)).toBe(true);
      expect(b.w * 2).toBe(engagementIconNominal(id));
      if (ENGAGEMENT_CARD_ICONS.includes(id as never)) expect(b.w).toBe(16);
      expect(b.w).toBe(b.h);
      hashes.add(pixelHash(b));
      expect(pixelHash(pixelArtFor(`colony.icon.engagement.${id}`)!)).toBe(pixelHash(b));
    }
    expect(hashes.size).toBe(ENGAGEMENT_ICONS.length);
  });

  it('tells N from D in the stencil', () => {
    const draw = (s: string): number => {
      const b = new PixelBuffer(stencilWidth(s, 1), 5);
      stencil(b, s, 0, 0, 1);
      return pixelHash(b);
    };
    expect(draw('N')).not.toBe(draw('D'));
    expect(draw('N')).not.toBe(draw('M'));
    expect(stencilWidth('N', 1)).toBe(4);
  });
});

describe('P7 range drones and the board themes', () => {
  it('remaps the Mote and Picket to hazard yellow with no Aegis colour left', () => {
    const aegis = new Set<number>([...PEARL, ...VIOLET, ...TEAL]);
    for (const kind of RANGE_DRONE_KINDS) {
      const b = bakeFrame(kind, 'idle', 1);
      for (let i = 0; i < b.px.length; i++) {
        const m = RANGE_DRONE_RECOLOUR.get(b.px[i] as number);
        if (m !== undefined) b.px[i] = m;
      }
      expect(
        [...b.colours()].some((c) => aegis.has(c)),
        kind,
      ).toBe(false);
      expect(
        [...b.colours()].some((c) => (HAZARD as readonly number[]).includes(c)),
        kind,
      ).toBe(true);
    }
  }, 60_000);

  it('paints every crash-site and range piece at every rotation', () => {
    for (const k of [...WRECK_PROP_KINDS, ...RANGE_PROP_KINDS])
      for (let r = 0; r < 4; r++) {
        const p = propPiece(k, r);
        expect(inPalette(p.buf), k).toBe(true);
        expect(p.buf.bounds(), k).not.toBeNull();
      }
    for (const v of [0, 1, 2]) expect(runPiece('wreck_hull', 10, v).buf.bounds()).not.toBeNull();
  }, 60_000);

  it('dresses the crash site round the cockpit and the range everywhere', () => {
    const rows = ['........', '.FFFF...', '..h.....', '........'];
    const tiles: TileType[][] = rows.map((r) =>
      [...r].map((c) => (c === 'F' ? 'full' : c === 'h' ? 'half' : 'open')),
    );
    const t = crashSiteTheme(tiles, { x: 5, y: 1 });
    for (let x = 1; x <= 4; x++) expect(t.piece!('full', x, 1, 0)?.frame).toMatch(/^r:wreck_hull:/);
    expect(t.piece!('half', 2, 2, 0)?.frame).toMatch(/^p:wreck_/);
    expect(t.surface!(2, 1)).toBe('scorch');
    expect(t.piece!('full', 7, 3, 0)).toBeNull();
    const r = rangeTheme();
    expect(r.surface!(0, 2)).toBe('range_lane');
    expect(r.piece!('half', 0, 0, 0)?.frame).toMatch(/^p:range_barrier:/);
  });
});
