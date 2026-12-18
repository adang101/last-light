/**
 * The Squads tab's header (pure): the squads the Bridge lets the colony field, the three presets, and the leader rule.
 * Nothing here changes the colony: presets are written with `setPreset` and filled into a briefing by `presetSquad`.
 */
import { RANK_LEVEL } from '../../data/missions/balance';
import { PRESET_SLOTS } from '../../data/soldiers/balance';
import { t } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import { colonistName } from '../../shared/colony/colonists';
import {
  bridgeTier,
  hasLeader,
  isLeader,
  needsLeader,
  notReady,
  presetSquad,
  squadSlots,
} from '../../shared/soldiers';

export interface PresetView {
  slot: number;
  /** Saved members still on the roster (ids). */
  members: string[];
  names: string[];
  /** Members that could go now (aboard, rested). */
  ready: number;
  empty: boolean;
  /** Needs a leader (Act II on) and has none among those ready. */
  noLeader: boolean;
  /** Members that are not ready, with why (an error key). */
  held: { id: string; name: string; reasonKey: string }[];
}

export interface SquadsHeader {
  /** Squads allowed in the field at once, and how many are out. */
  slots: number;
  inField: number;
  bridgeTier: number;
  captainBonus: boolean;
  leaderRule: boolean;
  /** The roster has no Corporal or higher: no squad could be sent under the rule. */
  rosterNoLeader: boolean;
  presets: PresetView[];
}

export function squadsHeader(state: ColonyState, minute: number): SquadsHeader {
  const roster = state.colonists.filter((c) => c.soldier?.active);
  const slots = squadSlots(state);
  const tier = bridgeTier(state);
  const out = new Set<string>();
  for (const c of roster) if (c.soldier?.missionId) out.add(c.soldier.missionId);
  const rule = needsLeader(state);
  const presets: PresetView[] = [];
  for (let slot = 0; slot < PRESET_SLOTS; slot++) {
    const saved = state.military.presets[slot] ?? [];
    const members = saved.filter((id) => roster.some((c) => c.id === id));
    const going = presetSquad(state, slot);
    const held = members.flatMap((id) => {
      if (going.some((c) => c.id === id)) return [];
      const c = roster.find((x) => x.id === id);
      const rec = c?.soldier;
      if (!c || !rec) return [];
      const reasonKey = notReady(rec, minute) ?? 'colony.error.soldier_not_aboard';
      return [{ id, name: colonistName(c, t), reasonKey }];
    });
    presets.push({
      slot,
      members,
      names: members.map((id) =>
        colonistName(
          roster.find((c) => c.id === id)!,
          t,
        ),
      ),
      ready: going.length,
      empty: members.length === 0,
      noLeader:
        rule &&
        going.length > 0 &&
        !hasLeader(going.flatMap((c) => (c.soldier ? [c.soldier] : []))),
      held,
    });
  }
  return {
    slots,
    inField: out.size,
    bridgeTier: tier,
    captainBonus: roster.some((c) => c.soldier && RANK_LEVEL[c.soldier.rank] >= RANK_LEVEL.captain),
    leaderRule: rule,
    rosterNoLeader:
      rule && roster.length > 0 && !roster.some((c) => c.soldier && isLeader(c.soldier)),
    presets,
  };
}

/** The line over the presets: "Squads in the field 1/2 (Bridge tier 2, Captain +1)". */
export function slotsLine(h: SquadsHeader): string {
  return t(h.captainBonus ? 'ui.squads.slots_captain' : 'ui.squads.slots', {
    out: h.inField,
    max: h.slots,
    tier: h.bridgeTier,
  });
}

/** A preset button's label and its second line. */
export function presetLabel(p: PresetView): { key: string; vars: Record<string, number> } {
  return p.empty
    ? { key: 'ui.squads.preset_empty', vars: { n: p.slot + 1 } }
    : { key: 'ui.squads.preset', vars: { n: p.slot + 1, ready: p.ready, total: p.members.length } };
}
