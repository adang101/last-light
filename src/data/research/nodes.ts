/**
 * The four research trees (bible: "Progression, research and endings" and "Research tree"): 51 nodes, counting both
 * sides of each exclusive choice. Costs and times come from the tier (`balance.ts`); a node's own data is its place in
 * the tree, its gates and what it does. Text: `research.node.<id>.name` and `.desc`.
 *
 * `live` says the node has an effect in M4a (a rule that reads it, tested in `tests/research/rules.test.ts`); every
 * other node is in the tree and takes effect in the slice named by `slice`, which builds its system.
 */
import type { RoomTypeId, ShuttleUpgradeId } from '../../shared/colony/types';

export type TreeId = 'doctrine' | 'life' | 'precursor' | 'signals';
export const TREE_IDS: readonly TreeId[] = ['doctrine', 'life', 'precursor', 'signals'];
export type NodeTier = 1 | 2 | 3;

/** The slice that gives a node its full effect ("M4a" for nodes whose system exists already). */
export type NodeSlice = 'M4a' | 'M4b' | 'M4c' | 'M4d' | 'M4e' | 'M4f' | 'M4g' | 'M5';

export interface ResearchNodeDef {
  id: string;
  tree: TreeId;
  tier: NodeTier;
  nameKey: string;
  descKey: string;
  /** The other side of an exclusive choice: finishing (or queueing) one closes the other (for good once it starts). */
  excludes?: string;
  /** Has an effect in M4a. */
  live: boolean;
  /** Where the rest of its effect is built. */
  slice: NodeSlice;
  /** The room whose tier 3 this node opens (a room the tree does not name needs any two finished tier 2 nodes). */
  opensRoomTier3?: RoomTypeId;
  /** The Precursor salvage it takes, where that is not its tier's. */
  salvage?: number;
  /** The act the node opens in, where that is not its tier's. */
  opensAct?: number;
  /** The shuttle upgrade this node unlocks at the Shuttle Bay. */
  unlocksUpgrade?: ShuttleUpgradeId;
  /** An extra gate on top of the tier's: the campaign chapter (an Act II chapter counts from 5), or a story unlock. */
  needs?: { chapter?: number; unlock?: string };
}

const node = (
  id: string,
  tree: TreeId,
  tier: NodeTier,
  slice: NodeSlice,
  more: Partial<
    Pick<
      ResearchNodeDef,
      'excludes' | 'live' | 'opensRoomTier3' | 'unlocksUpgrade' | 'needs' | 'opensAct' | 'salvage'
    >
  > = {},
): ResearchNodeDef => ({
  id,
  tree,
  tier,
  nameKey: `research.node.${id}.name`,
  descKey: `research.node.${id}.desc`,
  live: slice === 'M4a' || more.live === true,
  slice,
  ...more,
});

export const RESEARCH_NODES: readonly ResearchNodeDef[] = [
  // Doctrine (Tactical, Okafor-Reyes)
  node('fireteam_doctrine', 'doctrine', 1, 'M4b'),
  node('ballistics_i', 'doctrine', 1, 'M4b', { live: true, unlocksUpgrade: 'tail_turret' }),
  node('body_armor_i', 'doctrine', 1, 'M4b'),
  node('combat_medicine', 'doctrine', 1, 'M4b'),
  node('ballistics_ii', 'doctrine', 2, 'M4b'),
  node('body_armor_ii', 'doctrine', 2, 'M4b'),
  node('officer_school', 'doctrine', 2, 'M4b'),
  // The Drop Bay and the Cinders come after chapter 7 (Cinderfall).
  node('oast_program', 'doctrine', 2, 'M4e', { needs: { chapter: 7 } }),
  node('shock_doctrine', 'doctrine', 2, 'M4b', { excludes: 'attrition_doctrine' }),
  node('attrition_doctrine', 'doctrine', 2, 'M4b', { excludes: 'shock_doctrine' }),
  node('combined_arms', 'doctrine', 3, 'M4e'),
  node('powered_armor', 'doctrine', 3, 'M5'),
  node('hot_drop', 'doctrine', 3, 'M5'),

  // Life Sciences (Takeda)
  node('hydroponics_ii', 'life', 1, 'M4a'),
  node('field_hospital', 'life', 1, 'M4a'),
  node('deck_restoration', 'life', 1, 'M4a'),
  node('morale_programs', 'life', 1, 'M4a'),
  node('settler_charter', 'life', 2, 'M4f', { live: true, unlocksUpgrade: 'second_shuttle' }),
  node('family_units', 'life', 2, 'M4f'),
  node('fortress_settlements', 'life', 2, 'M4a', { excludes: 'open_frontier' }),
  node('open_frontier', 'life', 2, 'M4a', { excludes: 'fortress_settlements' }),
  node('ash_restoration', 'life', 2, 'M4f', { live: true }),
  node('eden_biome_study', 'life', 3, 'M5'),
  node('gene_bank', 'life', 3, 'M5'),
  node('mass_landing', 'life', 3, 'M5'),

  // Precursor Engineering (Moreau): every node is a breakthrough. Its tier 2 needs the Precursor Vault aboard.
  node('shield_theory', 'precursor', 1, 'M4b'),
  node('arc_caster', 'precursor', 1, 'M4b'),
  node('pulse_sensors', 'precursor', 1, 'M4b'),
  node('node_hacking', 'precursor', 1, 'M4a'),
  node('precursor_alloys', 'precursor', 2, 'M4b', { needs: { unlock: 'precursor_vault' } }),
  node('beam_lance', 'precursor', 2, 'M4b', { needs: { unlock: 'precursor_vault' } }),
  node('grav_tools', 'precursor', 2, 'M4b', { needs: { unlock: 'precursor_vault' } }),
  node('drone_hijack', 'precursor', 2, 'M4e', {
    excludes: 'drone_purge',
    live: true,
    unlocksUpgrade: 'escort_drone',
    needs: { unlock: 'precursor_vault' },
  }),
  node('drone_purge', 'precursor', 2, 'M4e', {
    excludes: 'drone_hijack',
    needs: { unlock: 'precursor_vault' },
  }),
  node('uplink_override', 'precursor', 2, 'M4g', { needs: { unlock: 'precursor_vault' } }),
  node('shield_harness', 'precursor', 3, 'M5'),
  node('spark_program', 'precursor', 3, 'M5'),
  node('precursor_studies', 'precursor', 3, 'M5'),
  // K8: tier 3's price, but it opens in Act II, with the Precursor Vault aboard like the tree's tier 2.
  node('kindling_refit', 'precursor', 3, 'M5', {
    live: true,
    opensAct: 2,
    // the crew only study Precursor joints to mend a human hull
    salvage: 50,
    needs: { unlock: 'precursor_vault' },
  }),

  // Signals and Starcraft (Wren)
  node('emission_discipline', 'signals', 1, 'M4d', {
    live: true,
    unlocksUpgrade: 'baffled_hull',
    opensRoomTier3: 'dampener_core',
  }),
  node('damage_control', 'signals', 1, 'M4a'),
  node('shield_capacitors', 'signals', 1, 'M4a', { opensRoomTier3: 'shield_array' }),
  node('sensor_suite', 'signals', 1, 'M4a', { opensRoomTier3: 'sensor_suite' }),
  node('stealth_plating', 'signals', 1, 'M4d'),
  node('point_defense_ii', 'signals', 2, 'M4c'),
  node('rail_capacitors', 'signals', 2, 'M4e'),
  node('strike_doctrine', 'signals', 2, 'M5'),
  node('gunship_refit', 'signals', 2, 'M4e', { excludes: 'ghost_refit' }),
  node('ghost_refit', 'signals', 2, 'M5', { excludes: 'gunship_refit' }),
  node('dampener_pylons_ii', 'signals', 2, 'M4d', { live: true }),
  node('long_orbit', 'signals', 3, 'M5'),
  node('reactor_overhaul', 'signals', 3, 'M5'),
];

export const NODE_IDS: readonly string[] = RESEARCH_NODES.map((n) => n.id);

export function getNode(id: string): ResearchNodeDef | undefined {
  return RESEARCH_NODES.find((n) => n.id === id);
}

export const nodesOfTree = (tree: TreeId): ResearchNodeDef[] =>
  RESEARCH_NODES.filter((n) => n.tree === tree);

/** Where the tree's nodes are listed in a briefing: lower tiers first, then in the order of the table. */
export const TREE_ORDER: Readonly<Record<TreeId, readonly string[]>> = {
  doctrine: nodesOfTree('doctrine').map((n) => n.id),
  life: nodesOfTree('life').map((n) => n.id),
  precursor: nodesOfTree('precursor').map((n) => n.id),
  signals: nodesOfTree('signals').map((n) => n.id),
};
