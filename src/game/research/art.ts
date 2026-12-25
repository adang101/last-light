/**
 * The seam between research and officer trust (M4a; bible: "Progression, research and endings", "Research tree")
 * and their art: the four trees' emblems, one glyph per research node, the node state frames, the trust meter,
 * the trust level badges and the officers' briefing card frame. The UI only ever draws Phaser textures under the
 * keys below; a `ResearchArtSource` makes them. All of it is painted in Canvas 2D (./paint), so the same art serves
 * the 3D build and the placeholder build: there is one source, `researchArt` (./artSource), like the story's.
 *
 * Sizes are nominal (CSS px at zoom 1); textures are painted at `dpr` px per nominal px, so use
 * `setDisplaySize(w, h)`. No texture carries text: node names, queue numbers, officer names, the briefing line and
 * trust values are the UI's (they are localized), and every frame leaves room for them (the slots below).
 *
 * Icon set (decided for M4a): one glyph per node, all 51, in the war table's UI icon style (flat line art, off-white
 * ink over a dark under-stroke, steel solids), each with one accent in its tree's colour. Numbered marks (Ballistics
 * I and II, Body Armor I and II) carry pips, so no two nodes share a glyph and none is told by colour alone.
 */
import { NODE_IDS, TREE_IDS, type TreeId } from '../../data/research';
import type { Officer } from '../../data/campaign/trust';
import type { TrustLevel } from '../../shared/campaign/trust';
import type { NodeStatus } from '../../shared/research/rules';
import type { PortraitExpression, StoryCast } from '../story/art';
import { COLORS, PALETTE } from '../ui/theme';

// --- trees ----------------------------------------------------------------------------------------------------
/** Each tree's colour: its officer's (story CAST_COLOR), so a tree, its officer and their card agree. */
export const TREE_COLOR: Readonly<Record<TreeId, number>> = {
  doctrine: 0xd8b25a,
  life: 0x6fd39a,
  precursor: 0xe0823a,
  signals: 0x8fe3ff,
};

/**
 * A tree's emblem, 96 x 96: its department patch on a dark chamfered plate with a double rim in the tree colour.
 * Doctrine: a shield with three rank chevrons under a star. Life Sciences: a sprout rising from a cell, a helix
 * round it. Precursor Engineering: a pearl Aegis shard with a teal seam inside a cut gear ring. Signals and
 * Starcraft: the *Ember* side-on under broadcast arcs, the outer arcs cut short (the ship keeping quiet).
 */
export const TREE_EMBLEM = { w: 96, h: 96 } as const;
/** A tree's mark, 32 x 32: the emblem's figure alone (no plate), for tabs and headers at small sizes. */
export const TREE_MARK = { w: 32, h: 32 } as const;

// --- nodes ----------------------------------------------------------------------------------------------------
/** A node's glyph, 48 x 48, transparent, centred: draw it in a NODE_FRAME's ICON_SLOT. */
export const NODE_ICON = { w: 48, h: 48 } as const;

/**
 * A node's state frame, 64 x 64: a chamfered tile behind the glyph. The glyph sits in ICON_SLOT. The states are
 * exclusive (pick with `frameState`); `breakthrough` is not a state but an overlay of the same size, drawn over the
 * state frame of every Precursor Engineering node (each is a breakthrough: a Signature spike).
 *
 *  - locked:    dark, a dashed steel rim and a padlock badge (lower right). Dim the glyph (NODE_ICON_LOOK).
 *  - available: a solid off-white rim with corner ticks, a lifted plate.
 *  - queued:    an amber rim and an empty plate for the queue position (QUEUE_PLATE, upper right).
 *  - running:   a cyan rim with brackets and an empty progress track (PROGRESS_BAR): fill it with the progress.
 *  - done:      a lit plate, a green rim and a check badge (lower right).
 *  - excluded:  the other side of a choice made: a dark red-grey rim, a hatch and a cross badge. Dim the glyph.
 *  - breakthrough (overlay): a hex badge with a hot spike trace (upper left) and teal corner glints.
 */
export const NODE_FRAME = { w: 64, h: 64 } as const;
export const ICON_SLOT = { x: 8, y: 8, w: 48, h: 48 } as const;
/** Where the queue position goes on a `queued` frame (one or two digits, centred). */
export const QUEUE_PLATE = { x: 44, y: 2, w: 18, h: 15 } as const;
/** The empty progress track of a `running` frame: fill `w * progress` from the left (cyan, PALETTE.squad). */
export const PROGRESS_BAR = { x: 9, y: 55, w: 46, h: 4 } as const;
export const NODE_STATES = [
  'locked',
  'available',
  'queued',
  'running',
  'done',
  'excluded',
] as const;
export type NodeFrameState = (typeof NODE_STATES)[number];
/** How to draw the glyph in each state (Phaser: `setAlpha(alpha).setTint(tint)`). */
export const NODE_ICON_LOOK: Readonly<Record<NodeFrameState, { alpha: number; tint: number }>> = {
  locked: { alpha: 0.5, tint: 0x9aa4ac },
  available: { alpha: 1, tint: 0xffffff },
  queued: { alpha: 1, tint: 0xffffff },
  running: { alpha: 1, tint: 0xffffff },
  done: { alpha: 1, tint: 0xffffff },
  excluded: { alpha: 0.35, tint: 0x8a8a8a },
};

/** The frame for a node's rules status (`nodeStatus`) and whether its lock is an exclusive choice made. */
export function frameState(status: NodeStatus, exclusive = false): NodeFrameState {
  if (status === 'active') return 'running';
  if (status === 'locked') return exclusive ? 'excluded' : 'locked';
  return status;
}

// --- officer trust ----------------------------------------------------------------------------------------------
/**
 * The trust meter in two sizes: `wide` for the briefing card's TRUST_SLOT, `strip` for the officers' trust strip.
 * `trustTrack(size)` is the empty trough with its three zones (Low 0-30 hatched red, Steady 30-70 steel, High 70-100
 * gold) and notches at 30 and 70; `trustFill(level, size)` is a full-width fill in that level's colour: crop it to
 * `bar.w * value / 100` (Phaser `setCrop(0, 0, bar.w * value / 100 * dpr..)`) and draw it at `bar` over the track;
 * `trustNeedle` (8 x 8) marks the value: centre it at (bar.x + bar.w * value / 100, bar.y - 3).
 */
export const TRUST_METER = {
  wide: { w: 180, h: 24, bar: { x: 6, y: 10, w: 168, h: 7 } },
  strip: { w: 96, h: 14, bar: { x: 3, y: 5, w: 90, h: 5 } },
} as const;
export type TrustMeterSize = keyof typeof TRUST_METER;
export const TRUST_METER_SIZES: readonly TrustMeterSize[] = ['wide', 'strip'];
export const TRUST_NEEDLE = { w: 8, h: 8 } as const;
/** The trust levels of the rules (`trustLevel`): `normal` is shown as Steady. */
export const TRUST_LEVELS: readonly TrustLevel[] = ['low', 'normal', 'high'];
/** Each level's colour (fill, badge); the badges differ in shape too (down chevrons, a level bar, up chevrons). */
export const TRUST_COLOR: Readonly<Record<TrustLevel, number>> = {
  get low(): number {
    return Number.parseInt(COLORS.dangerCss.slice(1), 16);
  },
  normal: 0xa8bccb,
  get high(): number {
    return PALETTE.hpGood;
  },
};
/**
 * A trust badge, 32 x 32: `low` (two chevrons down in a red disc), `normal` (Steady: a level bar in a steel disc),
 * `high` (two chevrons up and a star in a green disc), or `silent` (10 or less: a headset struck through, grey).
 */
export const TRUST_BADGE = { w: 32, h: 32 } as const;
export type TrustBadge = TrustLevel | 'silent';
export const TRUST_BADGES: readonly TrustBadge[] = ['low', 'normal', 'high', 'silent'];

// --- briefings --------------------------------------------------------------------------------------------------
/** The officers who brief (each has a tree); Hale has trust but no tree and no briefing. */
export const BRIEFING_OFFICERS: readonly Exclude<Officer, 'hale'>[] = [
  'okafor',
  'takeda',
  'moreau',
  'wren',
];
/** An officer's portrait in the story contract (storyKeys.portrait). */
export const OFFICER_PORTRAIT: Readonly<Record<Officer, StoryCast>> = {
  okafor: 'okafor_reyes',
  takeda: 'takeda',
  moreau: 'moreau',
  wren: 'wren',
  hale: 'hale',
};
/** The portrait expression for a trust badge: warm when trust is high, stern when low, grave when silent. */
export const BRIEFING_EXPRESSION: Readonly<Record<TrustBadge, PortraitExpression>> = {
  high: 'warm',
  normal: 'neutral',
  low: 'stern',
  silent: 'grave',
};

/**
 * A briefing card frame, 344 x 196, one per briefing officer: a dark slate panel trimmed in the officer's colour,
 * a recessed portrait well, the tree's emblem as a faint watermark, and recessed slots. Compose it in the UI:
 *  - PORTRAIT_SLOT: `storyKeys.portrait(OFFICER_PORTRAIT[o], BRIEFING_EXPRESSION[badge])` at its native 128 x 144.
 *  - BADGE_SLOT (under the portrait): `trustBadge(badge)` at its left (24 x 24 is fine) and the level's word.
 *  - NAME_SLOT: the officer's name and rank (FONT_DISPLAY, the officer's colour).
 *  - LINE_SLOT: the briefing line, wrapped.
 *  - NODE_SLOT: the recommended node: its frame and glyph at the left (NODE_FRAME, 52 x 52 fits) and its name.
 *  - TRUST_SLOT: `trustTrack('wide')`, the fill and the needle.
 */
export const BRIEFING_CARD = { w: 344, h: 196 } as const;
export const PORTRAIT_SLOT = { x: 12, y: 12, w: 128, h: 144 } as const;
export const BADGE_SLOT = { x: 12, y: 162, w: 128, h: 24 } as const;
export const NAME_SLOT = { x: 152, y: 12, w: 180, h: 22 } as const;
export const LINE_SLOT = { x: 152, y: 38, w: 180, h: 62 } as const;
export const NODE_SLOT = { x: 152, y: 104, w: 180, h: 56 } as const;
export const TRUST_SLOT = { x: 152, y: 164, w: 180, h: 24 } as const;

// --- keys -------------------------------------------------------------------------------------------------------
export const researchKeys = {
  /** TREE_EMBLEM. A tree's emblem on its plate. */
  emblem: (tree: TreeId) => `research.emblem.${tree}`,
  /** TREE_MARK. A tree's figure alone, small. */
  mark: (tree: TreeId) => `research.mark.${tree}`,
  /** NODE_ICON. A node's glyph (`research.node.<id>`; the id is the data's, e.g. `ballistics_i`). */
  node: (id: string) => `research.node.${id}`,
  /** NODE_FRAME. A node state frame. */
  frame: (state: NodeFrameState) => `research.frame.${state}`,
  /** NODE_FRAME. The breakthrough overlay (every Precursor Engineering node). */
  breakthrough: 'research.frame.breakthrough',
  /** TRUST_METER[size]. The empty meter. */
  trustTrack: (size: TrustMeterSize) => `research.trust.track.${size}`,
  /** TRUST_METER[size].bar. A level's full fill strip (crop it to the value). */
  trustFill: (level: TrustLevel, size: TrustMeterSize) => `research.trust.fill.${level}.${size}`,
  /** TRUST_NEEDLE. The value marker over a meter. */
  trustNeedle: 'research.trust.needle',
  /** TRUST_BADGE. A trust level badge (or `silent`). */
  trustBadge: (badge: TrustBadge) => `research.trust.badge.${badge}`,
  /** BRIEFING_CARD. A briefing officer's card frame. */
  briefing: (officer: Exclude<Officer, 'hale'>) => `research.briefing.${officer}`,
} as const;

export interface ResearchTexture {
  key: string;
  w: number;
  h: number;
}

/** Every texture of the contract with its nominal size (one glyph per node of the data, in table order). */
export function researchTextures(): ResearchTexture[] {
  const out: ResearchTexture[] = [];
  for (const t of TREE_IDS) out.push({ key: researchKeys.emblem(t), ...TREE_EMBLEM });
  for (const t of TREE_IDS) out.push({ key: researchKeys.mark(t), ...TREE_MARK });
  for (const id of NODE_IDS) out.push({ key: researchKeys.node(id), ...NODE_ICON });
  for (const s of NODE_STATES) out.push({ key: researchKeys.frame(s), ...NODE_FRAME });
  out.push({ key: researchKeys.breakthrough, ...NODE_FRAME });
  for (const size of TRUST_METER_SIZES) {
    const m = TRUST_METER[size];
    out.push({ key: researchKeys.trustTrack(size), w: m.w, h: m.h });
    for (const l of TRUST_LEVELS)
      out.push({ key: researchKeys.trustFill(l, size), w: m.bar.w, h: m.bar.h });
  }
  out.push({ key: researchKeys.trustNeedle, ...TRUST_NEEDLE });
  for (const b of TRUST_BADGES) out.push({ key: researchKeys.trustBadge(b), ...TRUST_BADGE });
  for (const o of BRIEFING_OFFICERS) out.push({ key: researchKeys.briefing(o), ...BRIEFING_CARD });
  return out;
}

export interface ResearchArtSource {
  /** Registers every texture of `researchTextures()` on the scene's texture manager (at a device pixel ratio). */
  load(scene: Phaser.Scene, dpr: number): Promise<void>;
}
