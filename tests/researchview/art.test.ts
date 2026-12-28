import { describe, expect, it, vi } from 'vitest';
import { NODE_IDS, RESEARCH_NODES, TREE_IDS } from '../../src/data/research';
import { OFFICERS, TRUST_HIGH, TRUST_LOW } from '../../src/data/campaign/trust';
import { storyKeys, storyTextures } from '../../src/game/story/art';
import {
  BADGE_SLOT,
  BRIEFING_CARD,
  BRIEFING_EXPRESSION,
  BRIEFING_OFFICERS,
  ICON_SLOT,
  LINE_SLOT,
  NAME_SLOT,
  NODE_FRAME,
  NODE_ICON,
  NODE_SLOT,
  NODE_STATES,
  OFFICER_PORTRAIT,
  PORTRAIT_SLOT,
  PROGRESS_BAR,
  QUEUE_PLATE,
  TRUST_BADGES,
  TRUST_METER,
  TRUST_METER_SIZES,
  TRUST_SLOT,
  frameState,
  researchKeys,
  researchTextures,
} from '../../src/game/research/art';
import { GLYPHS } from '../../src/game/research/glyphs';
import { OFFICER_TREE, paintResearchKey } from '../../src/game/research/paint';
import { hashLog, recorder } from '../chibi/recorder';

/** The recorder with gradients that accept colour stops. */
function ctx2d() {
  const r = recorder();
  const grad = () => ({ addColorStop: () => undefined });
  const ctx = new Proxy(r.ctx as unknown as Record<string, unknown>, {
    get(t, prop: string) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return grad;
      return (t as Record<string, unknown>)[prop];
    },
    set(t, prop: string, v) {
      (t as Record<string, unknown>)[prop] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, log: r.log };
}

type Rect = { x: number; y: number; w: number; h: number };
const inside = (r: Rect, w: number, h: number) =>
  r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h;
const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('research art contract (M4a)', () => {
  it('lists every emblem, node glyph, frame, trust piece and briefing card once', () => {
    const keys = researchTextures().map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(NODE_IDS).toHaveLength(52); // K8 added Kindling Refit
    for (const id of NODE_IDS) expect(keys).toContain(researchKeys.node(id));
    for (const t of TREE_IDS) {
      expect(keys).toContain(researchKeys.emblem(t));
      expect(keys).toContain(researchKeys.mark(t));
    }
    for (const s of NODE_STATES) expect(keys).toContain(researchKeys.frame(s));
    expect(keys).toContain(researchKeys.breakthrough);
    for (const b of TRUST_BADGES) expect(keys).toContain(researchKeys.trustBadge(b));
    for (const o of BRIEFING_OFFICERS) expect(keys).toContain(researchKeys.briefing(o));
    // no clash with any other art contract's keys
    for (const k of keys) expect(k.startsWith('research.')).toBe(true);
  });

  it('has one glyph per node, in the node tree, and no stray glyphs', () => {
    const glyphs = Object.entries(GLYPHS).flatMap(([tree, m]) =>
      Object.keys(m).map((id) => `${tree}:${id}`),
    );
    expect(glyphs.sort()).toEqual(RESEARCH_NODES.map((n) => `${n.tree}:${n.id}`).sort());
  });

  it('paints every texture, deterministically, and every glyph differs', () => {
    const hashes = new Map<string, number>();
    for (const t of researchTextures()) {
      const a = ctx2d();
      expect(paintResearchKey(a.ctx, 2, t.key), t.key).toBe(true);
      expect(a.log.length, t.key).toBeGreaterThan(3);
      const b = ctx2d();
      paintResearchKey(b.ctx, 2, t.key);
      expect(hashLog(b.log), t.key).toBe(hashLog(a.log));
      hashes.set(t.key, hashLog(a.log));
    }
    const glyphHashes = NODE_IDS.map((id) => hashes.get(researchKeys.node(id)));
    expect(new Set(glyphHashes).size).toBe(NODE_IDS.length);
    const frames = NODE_STATES.map((s) => hashes.get(researchKeys.frame(s)));
    expect(new Set(frames).size).toBe(NODE_STATES.length);
    expect(paintResearchKey(ctx2d().ctx, 1, 'research.nope')).toBe(false);
    expect(paintResearchKey(ctx2d().ctx, 1, 'research.node.nope')).toBe(false);
    expect(paintResearchKey(ctx2d().ctx, 1, 'colony.room.lab.1.1')).toBe(false);
  });

  it('keeps the node slots inside the frame', () => {
    for (const r of [ICON_SLOT, QUEUE_PLATE, PROGRESS_BAR])
      expect(inside(r, NODE_FRAME.w, NODE_FRAME.h)).toBe(true);
    expect(ICON_SLOT.w).toBe(NODE_ICON.w);
    expect(ICON_SLOT.h).toBe(NODE_ICON.h);
  });

  it('maps each rules status to a frame', () => {
    expect(frameState('done')).toBe('done');
    expect(frameState('active')).toBe('running');
    expect(frameState('queued')).toBe('queued');
    expect(frameState('available')).toBe('available');
    expect(frameState('locked')).toBe('locked');
    expect(frameState('locked', true)).toBe('excluded');
  });

  it('lays the briefing card out with room for the portrait and the UI text', () => {
    const slots = [PORTRAIT_SLOT, BADGE_SLOT, NAME_SLOT, LINE_SLOT, NODE_SLOT, TRUST_SLOT];
    for (const r of slots) expect(inside(r, BRIEFING_CARD.w, BRIEFING_CARD.h)).toBe(true);
    for (let i = 0; i < slots.length; i++)
      for (let j = i + 1; j < slots.length; j++) expect(overlap(slots[i]!, slots[j]!)).toBe(false);
    const portrait = storyTextures().find((t) => t.key === storyKeys.portrait('wren', 'neutral'))!;
    expect([portrait.w, portrait.h]).toEqual([PORTRAIT_SLOT.w, PORTRAIT_SLOT.h]);
    expect(TRUST_METER.wide.w).toBeLessThanOrEqual(TRUST_SLOT.w);
    expect(TRUST_METER.wide.h).toBeLessThanOrEqual(TRUST_SLOT.h);
    for (const size of TRUST_METER_SIZES)
      expect(inside(TRUST_METER[size].bar, TRUST_METER[size].w, TRUST_METER[size].h)).toBe(true);
    expect([TRUST_LOW, TRUST_HIGH]).toEqual([30, 70]);
  });

  it('gives every briefing officer a tree, a portrait and an expression per badge', () => {
    expect([...BRIEFING_OFFICERS, 'hale'].sort()).toEqual([...OFFICERS].sort());
    expect(new Set(BRIEFING_OFFICERS.map((o) => OFFICER_TREE[o])).size).toBe(4);
    const keys = new Set(storyTextures().map((t) => t.key));
    for (const o of BRIEFING_OFFICERS)
      for (const b of TRUST_BADGES)
        expect(keys.has(storyKeys.portrait(OFFICER_PORTRAIT[o], BRIEFING_EXPRESSION[b]))).toBe(
          true,
        );
  });
});

describe('researchArt.load', () => {
  it('paints each texture once and keeps those that exist', async () => {
    vi.resetModules();
    vi.doMock('../../src/game/art/draw', () => ({
      makeCanvas: () => ({ getContext: () => ({}) }),
    }));
    vi.doMock('../../src/game/research/paint', () => ({ paintResearchKey: vi.fn() }));
    const { researchArt } = await import('../../src/game/research/artSource');
    const have = new Set<string>();
    const addCanvas = vi.fn((key: string) => have.add(key));
    const scene = { textures: { exists: (k: string) => have.has(k), addCanvas } };
    await researchArt.load(scene as never, 2);
    expect(addCanvas).toHaveBeenCalledTimes(researchTextures().length);
    await researchArt.load(scene as never, 2);
    expect(addCanvas).toHaveBeenCalledTimes(researchTextures().length);
    vi.doUnmock('../../src/game/art/draw');
    vi.doUnmock('../../src/game/research/paint');
  });
});
