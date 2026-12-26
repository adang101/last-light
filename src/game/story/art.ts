/**
 * The seam between Act I's story screens and their art (M3e; bible: "The story", "Act I: Landfall"): the
 * officers' and Wren's portraits, the chapter title cards, the Act I ending (the dying Sentinel's pulse) and
 * the Hold the Landfall night look. The UI only ever draws Phaser textures under the keys below; a
 * `StoryArtSource` makes them. The cards and the ending are pixel art (src/game/pixel/story/actOneCards.ts), made when
 * first shown; there is one source, `storyArt` (./artSource).
 *
 * Sizes are nominal (CSS px at zoom 1); textures are painted at `dpr` pixels per nominal pixel, so use
 * `setDisplaySize(w, h)`. No texture carries text: titles, names and the word on the ending screen are the
 * UI's (they are localized), and every frame leaves room for them (see the bands below).
 */
import type { LightMood } from '../../shared/battle/types';

// --- portraits --------------------------------------------------------------------------------------------
/**
 * A head-and-shoulders bust on its own backdrop (a dark comms panel in the speaker's colour with faint scan
 * lines), 128 x 144, the face about a third from the top. Square-cornered: mask or frame it in the UI.
 */
export const PORTRAIT = { w: 128, h: 144 } as const;

/** The recurring cast with a portrait (bible: "The story"). Wren is the ship's AI and has no face. */
export const STORY_CAST = ['wren', 'hale', 'okafor_reyes', 'takeda', 'moreau'] as const;
export type StoryCast = (typeof STORY_CAST)[number];

/**
 * Expressions, the same four for everyone: `neutral`; `stern` (set jaw, narrowed eyes; Wren: an amber
 * alert); `warm` (a smile; Wren: open, bright rings); `grave` (sad or shaken; Wren: dim, broken rings).
 */
export const PORTRAIT_EXPRESSIONS = ['neutral', 'stern', 'warm', 'grave'] as const;
export type PortraitExpression = (typeof PORTRAIT_EXPRESSIONS)[number];

/** Each speaker's colour (name plate, panel trim, the portrait backdrop's tint). */
export const CAST_COLOR: Readonly<Record<StoryCast, number>> = {
  wren: 0x8fe3ff,
  hale: 0x5aa0ff,
  okafor_reyes: 0xd8b25a,
  takeda: 0x6fd39a,
  moreau: 0xe0823a,
};

// --- chapter cards ----------------------------------------------------------------------------------------
/**
 * A chapter title card: a portrait-format illustration, 360 x 480. The scene fills the top; the bottom
 * TITLE_BAND fades to near-black for the UI's title ("Chapter 2", "Eyes Out") and the one-line goal.
 */
export const CHAPTER_CARD = { w: 360, h: 480 } as const;
/** Where the card leaves room for its text (nominal px from the card's top-left). */
export const TITLE_BAND = { x: 24, y: 340, w: 312, h: 120 } as const;
/**
 * The cards of Act I: 1..4 the chapters (First Light, Eyes Out, Scrap and Steel, The Canyon Mouth), 5 the finale
 * (Hold the Landfall), `boss` its last fight (Kel-Vas at the canyon mouth). The opening has its own pictures
 * (src/game/pixel/shipbattle/cards.ts).
 */
export const CHAPTER_CARDS = [1, 2, 3, 4, 5, 'boss'] as const;
export type ChapterCard = (typeof CHAPTER_CARDS)[number];

// --- the ending -------------------------------------------------------------------------------------------
/**
 * The Act I ending, full screen, 390 x 844 (./endingLayout.ts places it): night at the canyon mouth, Kel-Vas fallen
 * among its Sentinels, its core still lit, the squad's lamps at the far end, a quiet sky. Leave the centre of the sky (ENDING_TEXT) for the one word.
 */
export const ENDING = { w: 390, h: 844 } as const;
export const ENDING_TEXT = { x: 40, y: 170, w: 310, h: 140 } as const;
/** Where the core is on the ending art: the pulse's rings (`pulsePixels`, ./endingLayout.ts) spread from here. */
export const ENDING_CORE = { x: 196, y: 640 } as const;

// --- Hold the Landfall: the night look ----------------------------------------------------------------------
/** Full-screen night grade overlay, 390 x 844: stretch to cover the battle or war-table camera. */
export const NIGHT_GRADE = { w: 390, h: 844 } as const;
/** A flare's light pool, 160 x 160 (additive, centred on the flare's ground point). */
export const NIGHT_FLARE = { w: 160, h: 160 } as const;
/** A base searchlight beam, 96 x 320, its source at the bottom centre (48, 312). Additive; sweep its angle. */
export const NIGHT_BEAM = { w: 96, h: 320, origin: { x: 48, y: 312 } } as const;

/**
 * Hold the Landfall's night look, as data the scenes apply. Battle: bake the map in `battleMood` (the
 * foundry's night rig), then lay `story.night.grade` over the board at `gradeAlpha` with a MULTIPLY-like
 * look (Phaser: normal blend, it is mostly transparent), and drop flares on the board with
 * `story.night.flare` tinted `flareTint`. War table: tint every Eden texture `tableTint` and lay the grade
 * at `tableGradeAlpha`; the Landfall Base's lights stay untinted (draw them on top) so the base glows.
 */
export const LANDFALL_NIGHT = {
  battleMood: 'night' as LightMood,
  gradeAlpha: 0.85,
  flareTint: 0xffb46a,
  beamTint: 0xdfeaff,
  tableTint: 0x7a8cc0,
  tableGradeAlpha: 0.6,
} as const;

// --- Act II (M4g) -----------------------------------------------------------------------------------------
/**
 * Act II's pictures, pixel art only (src/game/pixel/story/actTwoCards.ts) and made when first shown
 * (`ensureStoryArt`): the cards are CHAPTER_CARD with the same TITLE_BAND. `opening` begins the act, `chapter5` to
 * `chapter9` begin its chapters (9 is the finale, the convoy), `plough` its last phase; `sweep`, `wreck` (the
 * probe's choice), `drop` (Hale's first drop) and `boarding` (the first one) are for the moments themselves.
 */
export const ACT_TWO_CARDS = [
  'opening',
  'chapter5',
  'chapter6',
  'chapter7',
  'chapter8',
  'chapter9',
  'plough',
  'sweep',
  'wreck',
  'drop',
  'boarding',
] as const;
export type ActTwoCard = (typeof ACT_TWO_CARDS)[number];
/**
 * Act II's two full screens, ENDING-sized: `cliffhanger` (the sweep over Harrow, every construct still) then `tbc`
 * (the Long Dark). The sky at ENDING_TEXT is quiet in both.
 */
export const ACT_TWO_ENDINGS = ['cliffhanger', 'tbc'] as const;
export type ActTwoEnding = (typeof ACT_TWO_ENDINGS)[number];

// --- keys -------------------------------------------------------------------------------------------------
export const storyKeys = {
  /** PORTRAIT. A speaker's bust with an expression. */
  portrait: (who: StoryCast, expr: PortraitExpression) => `story.portrait.${who}.${expr}`,
  /** PORTRAIT. The same speaker as Act II dresses them (Hale in her Cinder armor); made when first shown. */
  portraitActTwo: (who: StoryCast, expr: PortraitExpression) =>
    `story.act2.portrait.${who}.${expr}`,
  /** CHAPTER_CARD. An Act II card; made when first shown. */
  actTwoCard: (id: ActTwoCard) => `story.act2.card.${id}`,
  /** ENDING. An Act II full screen; made when first shown. */
  actTwoEnding: (id: ActTwoEnding) => `story.act2.ending.${id}`,
  /** CHAPTER_CARD. The picture of an Act I card; made when first shown. */
  chapter: (n: ChapterCard) => `story.chapter.${n}`,
  /** ENDING. The Act I ending art; made when first shown. */
  ending: 'story.ending',
  /** NIGHT_GRADE. Hold the Landfall's night grade: deep blue vignette, a cold sky glow from the top. */
  nightGrade: 'story.night.grade',
  /** NIGHT_FLARE. A flare's warm light pool. */
  nightFlare: 'story.night.flare',
  /** NIGHT_BEAM. A searchlight beam from the base. */
  nightBeam: 'story.night.beam',
} as const;

/** A speaker's picture as the act dresses them (Act I keeps its own). */
export const portraitKey = (
  who: StoryCast,
  expr: PortraitExpression = 'neutral',
  act: number = 1,
): string => (act >= 2 ? storyKeys.portraitActTwo(who, expr) : storyKeys.portrait(who, expr));

export interface StoryTexture {
  key: string;
  w: number;
  h: number;
}

/** The textures loaded up front, with their nominal sizes: the portraits and the night look. */
export function storyTextures(): StoryTexture[] {
  const out: StoryTexture[] = [];
  for (const who of STORY_CAST)
    for (const e of PORTRAIT_EXPRESSIONS)
      out.push({ key: storyKeys.portrait(who, e), ...PORTRAIT });
  out.push({ key: storyKeys.nightGrade, ...NIGHT_GRADE });
  out.push({ key: storyKeys.nightFlare, ...NIGHT_FLARE });
  out.push({ key: storyKeys.nightBeam, w: NIGHT_BEAM.w, h: NIGHT_BEAM.h });
  return out;
}

/** Act I's pictures (not loaded up front: `ensureStoryArt` in ./artSource makes one when a screen shows it). */
export function actOneStoryTextures(): StoryTexture[] {
  return [
    ...CHAPTER_CARDS.map((n) => ({ key: storyKeys.chapter(n), ...CHAPTER_CARD })),
    { key: storyKeys.ending, ...ENDING },
  ];
}

/** Act II's textures (not loaded up front: `ensureStoryArt` in ./artSource makes one when a screen shows it). */
export function actTwoStoryTextures(): StoryTexture[] {
  return [
    ...STORY_CAST.flatMap((who) =>
      PORTRAIT_EXPRESSIONS.map((e) => ({ key: storyKeys.portraitActTwo(who, e), ...PORTRAIT })),
    ),
    ...ACT_TWO_CARDS.map((id) => ({ key: storyKeys.actTwoCard(id), ...CHAPTER_CARD })),
    ...ACT_TWO_ENDINGS.map((id) => ({ key: storyKeys.actTwoEnding(id), ...ENDING })),
  ];
}

/**
 * A card or a full screen: megabytes each at a phone's pixel ratio, so made when it is shown and released when it is
 * put away (`releaseStoryArt` in ./artSource).
 */
export const isLargeStoryArt = (key: string): boolean => isPixelCard(key);

/** Is this card pixel art (shown at whole device px per art px)? */
export const isPixelCard = (key: string): boolean =>
  key.startsWith('story.chapter.') ||
  key === storyKeys.ending ||
  key.startsWith('story.act2.card.') ||
  key.startsWith('story.act2.ending.') ||
  key.startsWith('story.call.');
/** Nominal px per art px of the pixel cards and endings. */
export const CARD_ART_PX = 2;

/**
 * The scale to show a pixel card at: the largest that fits `k` with every art px a whole number of device px.
 */
export function pixelCardScale(k: number, dpr: number): number {
  const unit = CARD_ART_PX * dpr;
  return Math.max(1, Math.floor(k * unit + 1e-6)) / unit;
}

export interface StoryArtSource {
  /** Registers every texture of `storyTextures()` on the scene's texture manager (at a device pixel ratio). */
  load(scene: Phaser.Scene, dpr: number): Promise<void>;
}
