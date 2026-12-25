/**
 * The battle HUD's ability bar (pure): up to six slots for the selected soldier's active abilities, each with its frame
 * state, cooldown dial, per-battle pips and why it is off, and the targeting an ability asks for. Tiles an ability can
 * be aimed at come from the engine's own check, so the screen never offers what the rules would refuse.
 */
import { getAbility } from '../../data/abilities';
import type { AbilityDef } from '../../data/abilities';
import { availableAbilities, canPerform } from '../../shared/battle';
import type { AbilityOption, BattleState, Pos } from '../../shared/battle';
import { ABILITY_ICON_LOOK, abilityFrameState, soldierKeys } from '../soldiers/art';
import type { AbilityFrameState } from '../soldiers/art';

/** Slots the bar holds. */
export const BAR_MAX = 6;

/** How an ability is aimed: `unit` (an enemy or ally from `targets`), `tile`, or `none` (self, the squad: just confirm). */
export type Aim = 'unit' | 'tile' | 'none';

export const aimOf = (def: Pick<AbilityDef, 'target'>): Aim =>
  def.target === 'enemy' || def.target === 'ally' || def.target === 'cone'
    ? 'unit'
    : def.target === 'tile'
      ? 'tile'
      : 'none';

export interface BarSlot {
  abilityId: string;
  ap: number;
  available: boolean;
  /** Why it cannot be used (a string key), or null. */
  reasonKey: string | null;
  /** Unit ids it can be aimed at. */
  targets: string[];
  cooldown: number;
  usesLeft: number | null;
  /** Per-battle uses in all (the pips), or null when the ability is not limited that way. */
  uses: number | null;
  frame: AbilityFrameState;
  frameKey: string;
  iconKey: string;
  iconAlpha: number;
  iconTint: number;
  aim: Aim;
  selected: boolean;
}

function slotOf(o: AbilityOption, selectedId: string | null): BarSlot | null {
  const def = getAbility(o.abilityId);
  if (!def) return null;
  const selected = selectedId === o.abilityId;
  const frame = abilityFrameState({
    kind: 'active',
    cooldown: o.cooldown,
    ...(o.usesLeft !== null ? { usesLeft: o.usesLeft } : {}),
    selected,
  });
  // an ability that is ready but cannot be used now (no AP, nothing to aim at) reads as dimmed, like a cooldown
  const look = ABILITY_ICON_LOOK[o.available || frame !== 'ready' ? frame : 'cooldown'];
  return {
    abilityId: o.abilityId,
    ap: o.ap,
    available: o.available,
    reasonKey: o.reasonKey,
    targets: o.targets,
    cooldown: o.cooldown,
    usesLeft: o.usesLeft,
    uses: def.perBattle ?? null,
    frame,
    frameKey: soldierKeys.abilityFrame(frame),
    iconKey: soldierKeys.ability(o.abilityId),
    iconAlpha: look.alpha,
    iconTint: look.tint,
    aim: aimOf(def),
    selected,
  };
}

/** The bar for a soldier: their active abilities in learning order, at most six. */
export function abilityBarModel(
  state: BattleState,
  unitId: string | null,
  selectedId: string | null,
): BarSlot[] {
  if (!unitId) return [];
  return availableAbilities(state, unitId)
    .flatMap((o) => {
      const s = slotOf(o, selectedId);
      return s ? [s] : [];
    })
    .slice(0, BAR_MAX);
}

/** Which of the six slots the 1..6 keys with Shift press (index or -1). */
export const slotForKey = (code: string): number => {
  const m = /^(?:Digit|Numpad)([1-6])$/.exec(code);
  return m ? Number(m[1]) - 1 : -1;
};

/** The disabled reason as the toast says it (the engine's key, or a plain "not ready"). */
export const reasonOf = (slot: BarSlot): string => slot.reasonKey ?? 'battle.error.no_targets';

/** Every tile the engine would take this ability at (tile-aimed abilities), within a radius of the caster. */
export function abilityTiles(state: BattleState, unitId: string, abilityId: string): Pos[] {
  const unit = state.units.find((u) => u.id === unitId);
  if (!unit) return [];
  const R = 12;
  const out: Pos[] = [];
  for (
    let y = Math.max(0, unit.pos.y - R);
    y <= Math.min(state.grid.height - 1, unit.pos.y + R);
    y++
  ) {
    for (
      let x = Math.max(0, unit.pos.x - R);
      x <= Math.min(state.grid.width - 1, unit.pos.x + R);
      x++
    ) {
      if (canPerform(state, { type: 'ability', unitId, abilityId, to: { x, y } }).ok) {
        out.push({ x, y });
      }
    }
  }
  return out;
}

/** The bar's slot width in CSS px (the ability frame's) and the space between two slots where there is room. */
export const BAR_SLOT = 56;
export const SLOT_GAP = 6;

/** Where a full bar stands across a screen `w` px wide: centred, its slots drawn closer where they would not all fit. */
export function barFit(w: number): { x: number; gap: number } {
  const spare = (w - 8 - BAR_MAX * BAR_SLOT) / (BAR_MAX - 1);
  const gap = Math.max(0, Math.min(SLOT_GAP, Math.floor(spare)));
  return { x: Math.round((w - BAR_MAX * BAR_SLOT - (BAR_MAX - 1) * gap) / 2), gap };
}
