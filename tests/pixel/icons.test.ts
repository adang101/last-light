import { describe, expect, it } from 'vitest';
import { ABILITY_IDS } from '../../src/data/abilities';
import { RESEARCH_NODES } from '../../src/data/research';
import { battleFxTextures, STATUS_IDS, fxKeys } from '../../src/game/battle/fxArt';
import { colonyKeys, INCIDENT_ICONS, stockTextures } from '../../src/game/colony/art';
import {
  pixelArtFor,
  pixelFactor,
  pixelIconsWanted,
  soldierPortraitKey,
} from '../../src/game/pixel/icons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import {
  CAST,
  EXPRESSIONS,
  castPortrait,
  soldierPortrait,
} from '../../src/game/pixel/icons/portraits';
import { OUTLINE, PALETTE, TRANSPARENT } from '../../src/game/pixel/palette';
import { researchKeys, researchTextures } from '../../src/game/research/art';
import { soldierKeys, soldierTextures, gearMarks } from '../../src/game/soldiers/art';
import { storyKeys, storyTextures } from '../../src/game/story/art';
import { RESOURCE_IDS } from '../../src/shared/colony/types';

/** Every key of the contracts that is pixel art in P3, with its native size. */
function pixelKeys(): { key: string; w: number; h: number }[] {
  const out: { key: string; w: number; h: number }[] = [];
  for (const t of storyTextures())
    if (t.key.startsWith('story.portrait.')) out.push({ key: t.key, w: 64, h: 72 });
  for (const t of researchTextures()) {
    if (/^research\.(node|mark)\./.test(t.key)) out.push({ key: t.key, w: 16, h: 16 });
    if (t.key.startsWith('research.emblem.')) out.push({ key: t.key, w: 24, h: 24 });
    if (t.key.startsWith('research.trust.badge.')) out.push({ key: t.key, w: 16, h: 16 });
  }
  for (const t of soldierTextures()) {
    if (t.key.startsWith('soldier.abilityFrame.')) continue;
    out.push({
      key: t.key,
      ...(t.key.startsWith('soldier.mark.') ? { w: 10, h: 6 } : { w: 16, h: 16 }),
    });
  }
  for (const t of battleFxTextures())
    if (t.key.startsWith('battlefx.status.')) out.push({ key: t.key, w: 9, h: 9 });
  for (const t of stockTextures())
    out.push({ key: t.key, w: t.size === 'bar' ? 14 : 8, h: t.size === 'bar' ? 14 : 8 });
  for (const r of RESOURCE_IDS) out.push({ key: colonyKeys.tray(r), w: 18, h: 18 });
  for (const k of INCIDENT_ICONS) out.push({ key: colonyKeys.incident(k), w: 16, h: 16 });
  return out;
}

describe('P3 pixel portraits and icons', () => {
  it('cover every portrait and icon key of the contracts, at their native sizes, fast', () => {
    const t0 = performance.now();
    const keys = pixelKeys();
    for (const k of keys) {
      const b = pixelArtFor(k.key);
      expect(b, k.key).not.toBeNull();
      expect([b!.w, b!.h], k.key).toEqual([k.w, k.h]);
    }
    // 20 portraits, 51 nodes, 39 abilities, 56 gear marks and the rest
    expect(keys.length).toBe(249); // M4k: the guest and courier marks; the Mule and the Bulldog came with M4e
    // generated at load, not baked: the whole set stays well under the budget (300 ms in the browser)
    expect(performance.now() - t0).toBeLessThan(1500);
  });

  it('leave UI chrome (frames, meters, cards) and the chapter illustrations painted', () => {
    expect(pixelArtFor(researchKeys.frame('done'))).toBeNull();
    expect(pixelArtFor(researchKeys.briefing('okafor'))).toBeNull();
    expect(pixelArtFor(soldierKeys.abilityFrame('ready'))).toBeNull();
    expect(pixelArtFor(storyKeys.chapter(1))).toBeNull();
    expect(pixelArtFor(fxKeys.dome)).toBeNull();
  });

  it('keep icons distinguishable: no two abilities, nodes, gear marks or cast expressions share pixels', () => {
    const distinct = (keys: string[]) => {
      const hashes = keys.map((k) => pixelHash(pixelArtFor(k)!));
      expect(new Set(hashes).size, keys[0]).toBe(keys.length);
    };
    distinct(ABILITY_IDS.map((id) => soldierKeys.ability(id)));
    distinct(RESEARCH_NODES.map((n) => researchKeys.node(n.id)));
    distinct(gearMarks().map((g) => soldierKeys.gear(g.id, g.mark)));
    distinct(STATUS_IDS.map((id) => fxKeys.status(id)));
    for (const who of CAST) distinct(EXPRESSIONS.map((e) => storyKeys.portrait(who, e)));
  });

  it('draw icons with a 1 px outline and a limited palette', () => {
    for (const id of ABILITY_IDS) {
      const b = pixelArtFor(soldierKeys.ability(id))!;
      expect(b.colours().size, id).toBeLessThanOrEqual(14);
      // every opaque pixel on the silhouette's edge (next to transparency) is the outline or a kind mark
      let edge = 0;
      let outlined = 0;
      for (let y = 1; y < b.h - 1; y++)
        for (let x = 1; x < b.w - 1; x++) {
          const c = b.get(x, y);
          if (c === TRANSPARENT) continue;
          const open = [
            b.get(x - 1, y),
            b.get(x + 1, y),
            b.get(x, y - 1),
            b.get(x, y + 1),
          ].includes(TRANSPARENT);
          if (!open) continue;
          edge++;
          if (c === OUTLINE) outlined++;
        }
      expect(outlined / edge, id).toBeGreaterThan(0.9);
    }
    for (const who of CAST)
      expect(castPortrait(who, 'neutral').colours().size, who).toBeLessThanOrEqual(40);
  });

  it('give each soldier a stable bust of their own, in the class kit, helmet off or on', () => {
    const a = soldierPortrait('c-17', 'medic');
    expect(pixelHash(a)).toBe(pixelHash(soldierPortrait('c-17', 'medic')));
    const faces = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => pixelHash(soldierPortrait(id, 'scout'))),
    );
    expect(faces.size).toBe(8);
    expect(pixelHash(soldierPortrait('c-17', 'heavy'))).not.toBe(pixelHash(a));
    expect(pixelHash(soldierPortrait('c-17', 'medic', true))).not.toBe(pixelHash(a));
    const b = pixelArtFor(soldierPortraitKey('col.3', 'engineer', true))!;
    expect(pixelHash(b)).toBe(pixelHash(soldierPortrait('col.3', 'engineer', true)));
  });

  it('upscale by whole numbers to about the painted size, and keep the legacy look on ?art=3d', () => {
    expect(pixelFactor(16, 48, 2)).toBe(6);
    expect(pixelFactor(64, 128, 2)).toBe(4);
    expect(pixelFactor(9, 28, 1)).toBe(3);
    expect(pixelFactor(16, 48, 2.625)).toBe(9);
    expect(pixelIconsWanted('')).toBe(true);
    expect(pixelIconsWanted('?art=3d')).toBe(false);
    expect(pixelIconsWanted('?icons=painted')).toBe(false);
  });

  it('fit the master palette in an indexed PNG', () => {
    expect(PALETTE.length).toBeLessThanOrEqual(256);
  });
});
