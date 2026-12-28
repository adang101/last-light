/**
 * The seam between the soldiers' screens (M4b: the soldier sheet's class tree and rank-up pick, the loadout and the
 * shared armory, the battle HUD's ability bar) and their art: one glyph per ability, the ability slot frames, rank
 * insignia, branch badges, class marks, one icon per gear item and mark, empty gear slots and mark pips. The UI only
 * draws Phaser textures under the keys below. All of it is painted in Canvas 2D (./paint, ./glyphs), so the same art
 * serves the 3D build and the placeholder build: one source, `soldierArt` (./artSource), like the research art.
 *
 * Sizes are nominal (CSS px at zoom 1); textures are painted at `dpr` px per nominal px, so use
 * `setDisplaySize(w, h)`. No texture carries text: names, cooldown numbers, counts and costs are the UI's.
 *
 * Icon style: the war table's UI icons (flat line art, off-white ink over a dark under-stroke, steel solids), each
 * with one accent in its class colour (`CLASS_COLOR`; command abilities in `COMMAND_COLOR`). Aura abilities sit in a
 * dashed ring, passive ones on a small notch, so the kind reads without colour; no two glyphs share a figure.
 */
import { ABILITIES, ABILITY_IDS } from '../../data/abilities';
import { CLASSES, RANKS } from '../../data/classes';
import { GEAR, type GearKind } from '../../data/gear/items';
import type { ClassId } from '../../shared/types';
import { PALETTE } from '../ui/theme';

// --- colours ----------------------------------------------------------------------------------------------------
/** Each class's accent (the theme's; the Scout's own steel blue here so its icons differ from the Rifleman's). */
export const CLASS_COLOR: Readonly<Record<ClassId, number>> = {
  rifleman: PALETTE.classAccent.rifleman,
  marksman: PALETTE.classAccent.marksman,
  heavy: PALETTE.classAccent.heavy,
  engineer: PALETTE.classAccent.engineer,
  medic: PALETTE.classAccent.medic,
  scout: 0x9ab8ff,
};
/** The Lieutenant's command abilities: amber gold. */
export const COMMAND_COLOR = 0xffc24a;

// --- abilities --------------------------------------------------------------------------------------------------
/** An ability's glyph, 48 x 48, transparent, centred: draw it in an ABILITY_FRAME's ICON_SLOT (or alone, e.g. 32 px). */
export const ABILITY_ICON = { w: 48, h: 48 } as const;
/**
 * An ability slot frame, 56 x 56 (the battle HUD's bar holds up to 6; 56 px is above the 44 px tap minimum). The
 * glyph goes in ABILITY_ICON_SLOT. States (pick with `abilityFrameState`):
 *  - ready:    a lifted plate, an off-white rim with corner ticks (an active ability that can be used now).
 *  - selected: the amber rim and brackets (the ability being targeted).
 *  - cooldown: a dark plate, a steel rim and an empty dial plate for the turns left (COOLDOWN_PLATE; the number is
 *              the UI's). Dim the glyph (ABILITY_ICON_LOOK).
 *  - spent:    used up for this battle (per-battle uses gone): a hatch and a cross badge. Dim the glyph.
 *  - passive:  always on: a flat plate with a notched rim, no tap affordance.
 *  - aura:     always on, buffs allies nearby: a flat plate with a dashed ring rim.
 *  - locked:   not learned yet (soldier sheet): a dashed rim and a padlock badge. Dim the glyph.
 * USES_PIPS: where the UI may draw per-battle uses left (small pips, bottom edge) on a ready frame.
 */
export const ABILITY_FRAME = { w: 56, h: 56 } as const;
export const ABILITY_ICON_SLOT = { x: 4, y: 4, w: 48, h: 48 } as const;
export const COOLDOWN_PLATE = { x: 34, y: 34, w: 20, h: 20 } as const;
export const USES_PIPS = { x: 6, y: 49, w: 44, h: 5 } as const;
export const ABILITY_FRAME_STATES = [
  'ready',
  'selected',
  'cooldown',
  'spent',
  'passive',
  'aura',
  'locked',
] as const;
export type AbilityFrameState = (typeof ABILITY_FRAME_STATES)[number];
/** How to draw the glyph in each state (Phaser: `setAlpha(alpha).setTint(tint)`). */
export const ABILITY_ICON_LOOK: Readonly<
  Record<AbilityFrameState, { alpha: number; tint: number }>
> = {
  ready: { alpha: 1, tint: 0xffffff },
  selected: { alpha: 1, tint: 0xffffff },
  cooldown: { alpha: 0.45, tint: 0x9aa4ac },
  spent: { alpha: 0.35, tint: 0x8a8a8a },
  passive: { alpha: 0.95, tint: 0xffffff },
  aura: { alpha: 0.95, tint: 0xffffff },
  locked: { alpha: 0.45, tint: 0x9aa4ac },
};

/** The frame for an ability: its kind (passive, aura) or, for an active one, cooldown / uses / selection. */
export function abilityFrameState(o: {
  kind: 'active' | 'passive' | 'aura';
  learned?: boolean;
  cooldown?: number;
  usesLeft?: number;
  selected?: boolean;
}): AbilityFrameState {
  if (o.learned === false) return 'locked';
  if (o.kind !== 'active') return o.kind;
  if (o.usesLeft !== undefined && o.usesLeft <= 0) return 'spent';
  if ((o.cooldown ?? 0) > 0) return 'cooldown';
  return o.selected ? 'selected' : 'ready';
}

// --- ranks, branches, classes -----------------------------------------------------------------------------------
/**
 * Rank insignia, 40 x 40, our own designs on a dark chamfered shield: Recruit a single bar, Private one chevron,
 * Corporal two, Sergeant three over an arc, Lieutenant one gold bar, Captain two gold bars, Major a gold star in a
 * wreath arc. Steel for the enlisted ranks, gold for officers (they differ in count and shape, not only colour).
 */
export const RANK_INSIGNIA = { w: 40, h: 40 } as const;
export const RANK_IDS: readonly string[] = RANKS.map((r) => r.id);
/** A branch badge, 56 x 56: a hex plate rimmed in its class colour with the branch's figure. */
export const BRANCH_BADGE = { w: 56, h: 56 } as const;
export const BRANCH_IDS: readonly string[] = CLASSES.flatMap((c) => c.branches.map((b) => b.id));
/** The class each branch belongs to. */
export const BRANCH_CLASS: Readonly<Record<string, ClassId>> = Object.fromEntries(
  CLASSES.flatMap((c) => c.branches.map((b) => [b.id, c.id])),
);
/** A class mark, 40 x 40: the class's figure (rifle, scope, heavy gun, wrench, cross, chevron visor) on its colour. */
export const CLASS_MARK = { w: 40, h: 40 } as const;
export const CLASS_IDS: readonly ClassId[] = CLASSES.map((c) => c.id);

// --- gear -------------------------------------------------------------------------------------------------------
/**
 * A gear item's icon, 48 x 48, transparent: one per item and mark (weapons and armor have marks I to III; the rest
 * have one). Mk II adds a stripe in the steel blue of Ballistics/Body Armor I, Mk III a pearl Precursor inlay with a
 * teal seam; every mark also carries 1 to 3 pips (lower left), so the mark never rests on colour alone.
 */
export const GEAR_ICON = { w: 48, h: 48 } as const;
/** An empty loadout slot, 48 x 48: a dashed outline of the kind (rifle, plate, grenade, pouch, scope, drone). */
export const GEAR_SLOT = { w: 48, h: 48 } as const;
export const GEAR_KINDS: readonly GearKind[] = [
  'weapon',
  'armor',
  'gadget',
  'utility',
  'attachment',
  'support',
  'craft',
];
/** Mark pips, 20 x 12: 1 to 3 upright bars (for list rows next to an item's name). */
export const MARK_PIPS = { w: 20, h: 12 } as const;
export const MARKS: readonly (1 | 2 | 3)[] = [1, 2, 3];

/** Every (gear id, mark) pair with an icon. */
export function gearMarks(): { id: string; mark: 1 | 2 | 3 }[] {
  const out: { id: string; mark: 1 | 2 | 3 }[] = [];
  for (const g of GEAR)
    for (let m = 1; m <= g.marks; m++) out.push({ id: g.id, mark: m as 1 | 2 | 3 });
  return out;
}

// --- keys -------------------------------------------------------------------------------------------------------
export const soldierKeys = {
  /** ABILITY_ICON. An ability's glyph (`soldier.ability.<id>`, the data's id). */
  ability: (id: string) => `soldier.ability.${id}`,
  /** ABILITY_FRAME. An ability slot frame. */
  abilityFrame: (state: AbilityFrameState) => `soldier.abilityFrame.${state}`,
  /** RANK_INSIGNIA. A rank's insignia (`recruit` .. `major`). */
  rank: (id: string) => `soldier.rank.${id}`,
  /** BRANCH_BADGE. A branch's badge. */
  branch: (id: string) => `soldier.branch.${id}`,
  /** CLASS_MARK. A class's mark. */
  classMark: (id: ClassId) => `soldier.class.${id}`,
  /** GEAR_ICON. A gear item at a mark (1 for items without marks). */
  gear: (id: string, mark: number = 1) => `soldier.gear.${id}.${mark}`,
  /** GEAR_SLOT. An empty loadout slot of a kind. */
  gearSlot: (kind: GearKind) => `soldier.gearSlot.${kind}`,
  /** MARK_PIPS. A mark's pips. */
  markPips: (mark: 1 | 2 | 3) => `soldier.mark.${mark}`,
} as const;

export interface SoldierTexture {
  key: string;
  w: number;
  h: number;
}

/** Every texture of the contract with its nominal size. */
export function soldierTextures(): SoldierTexture[] {
  const out: SoldierTexture[] = [];
  for (const id of ABILITY_IDS) out.push({ key: soldierKeys.ability(id), ...ABILITY_ICON });
  for (const s of ABILITY_FRAME_STATES)
    out.push({ key: soldierKeys.abilityFrame(s), ...ABILITY_FRAME });
  for (const r of RANK_IDS) out.push({ key: soldierKeys.rank(r), ...RANK_INSIGNIA });
  for (const b of BRANCH_IDS) out.push({ key: soldierKeys.branch(b), ...BRANCH_BADGE });
  for (const c of CLASS_IDS) out.push({ key: soldierKeys.classMark(c), ...CLASS_MARK });
  for (const { id, mark } of gearMarks())
    out.push({ key: soldierKeys.gear(id, mark), ...GEAR_ICON });
  for (const k of GEAR_KINDS) out.push({ key: soldierKeys.gearSlot(k), ...GEAR_SLOT });
  for (const m of MARKS) out.push({ key: soldierKeys.markPips(m), ...MARK_PIPS });
  return out;
}

/** The accent of an ability's glyph. */
export function abilityColor(id: string): number {
  const a = ABILITIES.find((x) => x.id === id);
  if (!a || a.classId === 'command') return COMMAND_COLOR;
  return CLASS_COLOR[a.classId];
}

export interface SoldierArtSource {
  /** Registers every texture of `soldierTextures()` on the scene's texture manager (at a device pixel ratio). */
  load(scene: Phaser.Scene, dpr: number): Promise<void>;
}
