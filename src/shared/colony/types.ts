import type { Action } from '../battle/types';
import type { ForwardSectionId } from '../../data/colony/shipGrid';
import type { BattleSpec } from '../missions/battle';
import type { ClassId, RankId } from '../types';
import type { SpeedLedger, StoreState } from '../store/types';
import type { StoreAction } from '../store/actions';
import type { ArchetypeId, TwistId } from '../../data/calls';
import type { SoldierPicks } from '../../data/abilities';
import type { MidEventId } from '../../data/missions/events';
import type { ModifierId } from '../../data/missions/modifiers';

/**
 * Colony rules contract (bible: "M2 plan: colony prototype"). Pure data types shared by the game, the
 * tests and (later) the Supabase edge function. Time is counted in whole server minutes
 * (`Math.floor(serverMs / 60_000)`): the rules never read a clock themselves.
 */

/** Stockpiled resources. Power is not stock: it is a rate that must balance (see `PowerStatus`). */
export type ResourceId = 'rations' | 'alloys' | 'data' | 'cryo';
export const RESOURCE_IDS: readonly ResourceId[] = ['rations', 'alloys', 'data', 'cryo'];

/**
 * Everything the ship stocks: the four resources that settlements make and the shuttle carries, and Precursor
 * salvage (M4a), which only the ship holds (it comes from missions, Dig Sites, vaults and the shuttle's turret, and is
 * spent on research, tier 3 rooms and the shuttle's upgrades). Settlement stockpiles and shuttle cargo stay `ResourceId`.
 */
export type StockId = ResourceId | 'salvage';
export const STOCK_IDS: readonly StockId[] = [...RESOURCE_IDS, 'salvage'];
export type Stock = Record<ResourceId, number> & { salvage: number };

export type SkillId = 'engineering' | 'combat' | 'medicine' | 'agriculture' | 'command';
export const SKILL_IDS: readonly SkillId[] = [
  'engineering',
  'combat',
  'medicine',
  'agriculture',
  'command',
];

export type RoomTypeId =
  | 'command_bunker'
  | 'quarters'
  | 'mess_hall'
  | 'reactor'
  | 'hydroponics'
  | 'mine_shaft'
  | 'lab'
  | 'storage_depot'
  | 'medbay'
  | 'shield_array'
  | 'sensor_suite'
  | 'barracks'
  | 'training_range'
  | 'armory'
  | 'fabricator'
  | 'foundry'
  | 'point_defense'
  | 'chapel'
  | 'dampener_core'
  | 'comms_array'
  | 'drop_bay'
  | 'weapons_deck'
  | 'hangar'
  | 'rec_deck'
  | 'precursor_vault';

export type Tier = 1 | 2 | 3;

/** A per-tier number: index 0 is tier 1, index 1 is tier 2, index 2 is tier 3 (M4a, behind research). */
export type PerTier = readonly [number, number, number];

export interface RoomDef {
  id: RoomTypeId;
  nameKey: string;
  descKey: string;
  /** The skill its workers use; absent for rooms without workers. */
  skill?: SkillId;
  /** Workers per cell (bible: 2); 0 for Quarters and Storage Depot. */
  workersPerCell: number;
  /** A fixed number of crew places whatever the size (the Bridge: 2 Command posts); wins over `workersPerCell`. */
  crewSlots?: number;
  minCells: number;
  maxCells: number;
  /** Decks the room stands on; absent: 1. The Hangar is 2. */
  decks?: number;
  /** The cells its price, build time, power and repair are reckoned on, where not the columns it covers. */
  priced?: number;
  /** Tier 1 build cost in Alloys (tier 2 costs `UPGRADE_COST_MULT` times this, tier 3 `TIER3_COST_MULT` times). */
  cost: number;
  /** What it makes per cell per hour at full average staffing, by tier. */
  produces?: { resource: ResourceId | 'power'; perCellPerHour: PerTier };
  /** Beds per cell, by tier (Quarters). */
  bedsPerCell?: PerTier;
  /** Extra storage cap per cell for every stock resource but cryo, by tier (Storage Depot). */
  storagePerCell?: PerTier;
  /** Colony morale target bonus, by tier, while at least half staffed (Mess Hall). */
  moraleBonus?: PerTier;
  /** Draws `POWER_PER_CELL` per cell (Reactors and Storage Depots draw none). */
  drawsPower: boolean;
  /** Shutdown order on a power shortage: lower shuts first. Absent: never shut down. */
  shutdownOrder?: number;
  /** Placed at the start and cannot be built, moved, upgraded or demolished (Command Bunker). */
  fixed?: boolean;
  /** Cannot be built until `vault.unlocks` holds this id (the campaign opens it; M3e). Absent: open from the start. */
  gate?: string;
  /** Can only be built on the hull ring (the surface deck, layer 0): the Drop Bay (M4e). */
  hullRing?: boolean;
  /** Precursor salvage paid with the Alloys for the whole room (the Precursor Vault, M4f). */
  salvage?: number;
}

export interface TraitDef {
  id: string;
  nameKey: string;
  descKey: string;
  /** A worker with this trait counts double in this room type (for example Born Farmer: hydroponics). */
  doublesIn?: RoomTypeId;
}

export interface Colonist {
  id: string;
  /** Name parts as string keys (`colonist.given.*`, `colonist.family.*`): names are never hard-coded. */
  givenKey: string;
  familyKey: string;
  age: number;
  /** Trait ids, exactly 3, all different. */
  traits: readonly string[];
  /** 1 to 10 each. */
  skills: Readonly<Record<SkillId, number>>;
  /** 0 to 100. */
  morale: number;
  /** Room id the colonist works in or builds; null when idle. */
  roomId: string | null;
  /** Building or upgrading `roomId` rather than working in it. */
  building: boolean;
  /** Auto-assign skips locked colonists. */
  locked: boolean;
  /** The Eden settlement the colonist lives in; null while aboard the Ember (M3b1). */
  settlementId: string | null;
  /** Hurt in a shot-down shuttle (M3d): off the crew lists until this server minute. Absent: well. */
  injuredUntil?: number;
  /** Present once enlisted (M3c): the soldier's service record, kept when they stand down. */
  soldier?: SoldierRecord;
  /** A named, unique character of the story (M3e: `hale`). Absent for the ordinary crew. */
  named?: string;
  /** A Kindling officer brought home (M4j): which Kindling and post they held, and a pilot's flight rating (1 to 3). */
  kindling?: { id: string; role: KindlingRole; rating?: number };
  /** A settler on the road with the Long Convoy (M4g): away from the ship's work until it arrives. */
  convoy?: true;
  /** A guest out on a call (M4k): away from the ship's work until the squad is home. */
  onCall?: true;
  /** Speed-ups of the current injury or wound (M4i). */
  healSped?: SpeedLedger;
}

/** A colonist's soldier record (bible: "Military structure"). The colonist keeps their id, morale, traits and skills. */
export interface SoldierRecord {
  classId: ClassId;
  rank: RankId;
  xp: number;
  /** Kills on the service record (hand-played battles). */
  kills: number;
  weaponMark: number;
  armorMark: number;
  /** On the roster (false after standing down; rank and XP are kept for a later return). */
  active: boolean;
  /** The mission the soldier is out on; null when aboard. */
  missionId: string | null;
  /** Wounded until this server minute (0: never wounded). */
  woundedUntil: number;
  /**
   * The settlement the soldier is stationed at (M3d): part of its garrison, off the ship's crew and out of squads
   * until relieved. Absent or null: aboard.
   */
  stationedAt?: string | null;
  /** The minute a stationed soldier reaches their post and starts to count toward its garrison. Absent: there. */
  arrivesAt?: number;
  /** What the soldier picked: the Private ability, the Sergeant branch and the Lieutenant's command ability (M4b). */
  picks?: SoldierPicks;
  /** Tired from the last mission until this minute: not ready for a squad (M4b). Absent: rested. */
  fatigueUntil?: number;
  /** Resting after a respec until this minute: off the roster's duties, picks cleared (M4b). Absent: not. */
  respecUntil?: number;
  /** Assigned to the Training Range (M4b). */
  training?: boolean;
  /** The weapon carried when it is not the class's own Mk I (M4b); `weaponMark` is its mark. */
  weaponId?: string;
  /** Gadget, utility item and attachments carried, all from the shared armory (M4b). */
  gadget?: string;
  utility?: string;
  attachments?: string[];
  /** A Cinder (M4e): trained in the Drop Bay, they keep their class and may be dropped into any hex. */
  cinder?: boolean;
  /** In the Drop Bay's 12-hour course until this minute; they become a Cinder then (M4e). */
  cinderUntil?: number;
  /** A Cinder coming home after a drop to defend a hex: the minute the shuttle brings them aboard. */
  homeAt?: number;
  /** Speed-ups of a dropped Cinder team's way home (M4i). */
  dropSped?: SpeedLedger;
}

/** `recovery` is the Kindling recovery (M4j, replacing Rescue on the board); `pickup` a pod pickup (M4j). */
export type MissionKind =
  'scout' | 'gather' | 'capture' | 'assault' | 'sabotage' | 'recovery' | 'pickup';
export type MissionMode = 'auto' | 'manual';
/** `silent` and `overwhelming` arrive with the Signal in Act II (M4d). */
export type Doctrine = 'cautious' | 'standard' | 'aggressive' | 'silent' | 'overwhelming';
export type IntelLevel = 'none' | 'partial' | 'full';
export type MissionStatus = 'outbound' | 'working' | 'awaiting_battle' | 'in_battle' | 'returning';
/** The five outcome grades of the bible's table: clean, success and hard are successes. */
export type MissionOutcome = 'clean' | 'success' | 'hard' | 'partial' | 'failure';

/** What a mission came to: set when it resolves, applied to the soldiers when the squad is back. */
export interface MissionResult {
  outcome: MissionOutcome;
  /** The auto-resolve roll and chance (null for a hand-played result). */
  roll: number | null;
  chance: number | null;
  auto: boolean;
  /** Loot delivered when the squad returns (Precursor salvage goes to the ship's stock). */
  loot: Partial<Record<StockId, number>>;
  /** The target was already held land when the mission resolved, so there was nothing to loot. */
  held: boolean;
  /** XP, kills and wounds per surviving soldier id. */
  xp: Record<string, number>;
  kills: Record<string, number>;
  injured: string[];
  dead: string[];
  /** A hand-played Sabotage or Assault on a site holding a taken crew: captives brought out, of those on the map. */
  captives?: { out: number; of: number };
  /** A hand-played Kindling recovery: the wreck's survivors who reached the evac zone (0 to 4). Absent: the crew all come home. */
  survivors?: number;
  /** The squad was pulled out before it did anything: `outcome` is failure to the rules, never a defeat to the player. */
  extracted?: true;
}

export interface Mission {
  id: string;
  kind: MissionKind;
  /** Target hex key. */
  hex: string;
  mode: MissionMode;
  doctrine: Doctrine;
  /** Launched while the Signal was on (Act II): only such a mission's landing is heard. Missing on one sent in Act I. */
  signalLaunch?: boolean;
  /** The squad (the fallen are removed when the mission resolves). */
  soldierIds: string[];
  supportId: string | null;
  /** The settlement the squad departs from and returns to; null: the landing hex, by the shuttle. */
  originId: string | null;
  /** The hex the dropship sets the squad down on (a settlement centre, a Landing Pad or the landing hex). */
  origin: { q: number; r: number };
  launchedAt: number;
  departAt: number;
  arriveAt: number;
  /** Auto missions: when the work is done. Manual: null (the battle decides). */
  completeAt: number | null;
  /** Minutes the way back takes (ground travel plus the dropship leg). */
  travelBack: number;
  /** Set once the squad is heading home. */
  returnAt: number | null;
  status: MissionStatus;
  /** Intel on the target when the squad arrived. */
  intel: IntelLevel;
  /** Seeds the auto-resolve roll or the hand-played battle. */
  battleSeed: number;
  /** Manual missions: the minute the battle started waiting. */
  contactAt: number | null;
  /** Units in the target's garrison, fixed at contact: a hand-played result cannot claim more kills. */
  garrisonSize: number;
  /** Manual missions: the minute the battle was opened (`openBattle`); null before. */
  openedAt: number | null;
  /**
   * A hand-played result filed before `openedAt + MIN_BATTLE_MINUTES`: validated and held here, then applied by the
   * simulation at the first minute the floor allows. Never set once the mission has resolved.
   */
  pendingResult?: BattleResult;
  result?: MissionResult;
  /** The story site this mission fights for (M3e): a campaign story mission. Absent for an ordinary mission. */
  story?: string;
  /** The call this mission answers (M4k). Its garrison, terms and twist are the call's. */
  callId?: string;
  /** That call's archetype, so the mission is named for it after the call has closed. */
  callKind?: ArchetypeId;
  /** The colonist who comes along as a guest (M4k). */
  guestId?: string;
  /** A Silent-only call (M4k): the squad can be noticed even where the mission makes no noise. */
  silentCall?: true;
  /** A Kindling recovery's wreck (M4j): the Kindling it brings home, fixed at launch. */
  kindlingId?: string;
  /** A Silent squad that was noticed on landing (M4d): the mission was made Standard, spike and all. */
  noticed?: boolean;
  /** What the hex rolled (M4e): one modifier, and one mission in three a second. Absent on a story mission. */
  modifiers?: ModifierId[];
  /** The mid-mission event this auto mission draws (M4e): one mission in three. */
  event?: MissionEvent;
  /** Support called on this mission (M4e): see `SupportCalled`. */
  support?: SupportCalled;
  /** A Cinder drop (M4e): the Cinders went down in pods (15 minutes), land with +1 AP and come home by the next shuttle. */
  drop?: boolean;
  /** A Cinder drop's whole way home in minutes (M4i): its walk and shuttle, fixed when it turned back. */
  homeMinutes?: number;
  /** Minutes speed-ups have removed from the way home (M4i). */
  homeSped?: number;
  /** The battle's setup as it was opened, for the server's replay of a hand-played result. */
  battle?: BattleSpec;
}

/** A mid-mission event as the mission carries it (M4e). */
export interface MissionEvent {
  kind: MidEventId;
  /** The minute it comes due (a Comms Array shows it 5 minutes earlier). */
  at: number;
  /** The minute the card was shown to the player; absent until then. */
  shownAt?: number;
  /** How it ended: the choice's index, or `command` (the mission became a hand-played battle). */
  done?: {
    choice: number | 'command';
    how: 'answered' | 'default' | 'offline' | 'relaxed';
    at: number;
  };
}

/** The support options a mission has used (M4e). */
export interface SupportCalled {
  orbital?: boolean;
  /** Cinders dropped into the fight (their ids are on the squad too). */
  reinforce?: string[];
  medevac?: boolean;
  /** The squad was pulled out (Extraction): it came home unharmed and empty-handed. */
  extracted?: boolean;
}

export type SupportOption = 'orbital' | 'reinforce' | 'medevac';

/** The ground war's own state (M4e, save v10): Weapons Deck Charge, the day's Cinder drops, Hangar repairs and the relaxed-timers setting. */
export interface GroundState {
  /** Charge stored in the Weapons Deck for orbital strikes. */
  charge: number;
  /** Minutes the next Charge has been refilling (counts only while the Deck is built, powered and staffed). */
  chargeProgress: number;
  /** The minutes of the Cinder drops in the last day (oldest first). */
  drops: number[];
  /** Support units being repaired (a failed mission brings them back damaged): item key and the minute they are ready. */
  repair: { item: string; readyAt: number; sped?: SpeedLedger }[];
  /**
   * Missions carried through since the ground war opened (never an extracted one), by `hex:kind`. With the hex and the kind it
   * seeds what a launch there rolls, so queuing, cancelling or extracting cannot reroll it. Absent: none yet.
   */
  runs?: Record<string, number>;
  /** Relaxed timers (bible: Accessibility): mid-mission event windows doubled, or off (the leader always decides). Absent: standard. */
  relaxed?: 'doubled' | 'off';
}

/** One soldier's result of a hand-played battle (bible: "write the result back"). */
export interface BattleSoldierResult {
  id: string;
  hp: number;
  maxHp: number;
  wounded: boolean;
  dead: boolean;
  kills: number;
}

export interface BattleResult {
  /** Must equal the mission's `battleSeed`: a result belongs to one battle. */
  battleSeed: number;
  /** The battle's action log and end fingerprint, for the server's replay. Never stored in the colony. */
  log?: Action[];
  digest?: string;
  /** Set by the server on a result it could not check: it pays no Cryo-stock. */
  unproven?: true;
  outcome: 'success' | 'partial' | 'failure';
  soldiers: BattleSoldierResult[];
  /** Survivors who reached the evac zone (0 to 4): a Kindling recovery's crew, or the captives of a held crew's pen. */
  survivors?: number;
  /** A Timed mission won before the bonus clock ran out (M4e). */
  beatClock?: boolean;
}

export interface Construction {
  /** `repair` (M3e): the work of bringing a Wrecked room back; the room stays offline until it is done. */
  kind: 'build' | 'upgrade' | 'repair';
  /** Whole minutes of work left at normal speed (a fast builder removes 1.5 per minute). */
  remaining: number;
  builderId: string;
  /** Minutes speed-ups have removed from this timer (M4i). */
  sped?: number;
}

export interface Room {
  id: string;
  type: RoomTypeId;
  /** The deck, 0 (the hull ring, at the top) to MAX_LAYERS; a tall room's topmost deck. */
  layer: number;
  /** Aftmost column, 0..SHIP_COLUMNS-1. */
  x: number;
  /** Columns wide: what the room's cost and effects count (a tall room's decks do not multiply them). */
  cells: number;
  tier: Tier;
  /** Output waiting to be collected (resource of `produces`; never power). */
  tray: number;
  /** Present while being built or upgraded; a room under construction produces nothing. */
  construction?: Construction;
  /** Set by the simulation each step: false when shut down by a power shortage. */
  powered: boolean;
  /** 0 to 100 (vault incidents, M3e); absent means 100. At 0 the room is Wrecked. */
  integrity?: number;
  /** Offline because of an incident or because it is Wrecked: kept by the vault step, never set by hand. */
  down?: boolean;
  /** The minute the room was last overclocked (absent: never). */
  overclockedAt?: number;
  /** Comms Array (M4d): set to tight-beam, which adds no Signature (absent: broadcasting). */
  tightBeam?: boolean;
}

/** The one job that opens more of the ship: the next aft deck, or the next forward section. */
export type DigJob = {
  remaining: number;
  /** Minutes speed-ups have removed from this timer (M4i). */
  sped?: number;
} & ({ layer: number; section?: undefined } | { section: ForwardSectionId; layer?: undefined });

export type TerrainId = 'flats' | 'forest' | 'canyon' | 'mountains' | 'glass' | 'ash' | 'coast';
export type FeatureId =
  | 'ruin'
  | 'relay'
  | 'dampener'
  | 'vault'
  | 'uplink'
  | 'foundry'
  | 'stronghold'
  | 'pylon'
  /** The Pale probe wrecked in the Glass Flats (M4f places it; chapter 6 is M4g's). */
  | 'probe';
export type ImprovementId =
  | 'farm'
  | 'mine'
  | 'habitat'
  | 'road'
  | 'landing_pad'
  | 'sensor_mast'
  | 'dig_site'
  | 'turret_nest'
  | 'wall'
  | 'dampener_pylon';

/** Terrain catalog entry: yields per hour when worked (`riverRations` is added on a river hex). */
export interface TerrainDef {
  id: TerrainId;
  nameKey: string;
  rations: number;
  alloys: number;
  data: number;
  riverRations: number;
}

/** Improvement catalog entry. */
export interface ImprovementDef {
  id: ImprovementId;
  nameKey: string;
  descKey: string;
  /** Alloys, paid from the ship's stores when the job starts. */
  cost: number;
  /** Whole minutes of work at normal speed. */
  minutes: number;
  /** Allowed terrains; absent: any terrain. */
  terrains?: readonly TerrainId[];
  /** Needs this feature on the hex (the Dig Site needs a ruin). */
  feature?: FeatureId;
  /** Any non-ash hex next to the settlement's centre (Habitat). */
  nextToCentre?: boolean;
  /** Colonists living in the settlement that crew it for it to work (absent: it needs no crew). */
  crew?: number;
  /** Extra yield per hour on a crewed hex. */
  yields?: Partial<Record<'rations' | 'alloys' | 'data', number>>;
  /** Housing added to the settlement (Habitat). */
  housing?: number;
  /** Reveals hexes within `SENSOR_MAST_SIGHT` (Sensor Mast). */
  reveals?: boolean;
  /** Precursor salvage paid with the Alloys (the Dampener Pylon, M4d). */
  salvage?: number;
  /** Buildable only from this act (the Dampener Pylon: 2). */
  fromAct?: number;
  /** Garrison strength added to its own hex (a Turret Nest only while crewed; a Wall always). */
  garrison?: number;
  /** Only on a border hex: held land with a neighbour nobody holds, or the edge hex being added (Wall). */
  border?: boolean;
  /** Warning lead time added to a counterattack (Sensor Mast), in minutes. */
  warning?: number;
  /** Interception chance, in points (Landing Pad: -5). */
  interception?: number;
}

/** The regions of Eden (bible: "Regions of Eden"); the board grows into the others in M4f. */
export type RegionId = 'ashfall_canyon' | 'silverrun_basin' | 'glass_flats';

/** One hex of Eden's map; `"q,r"` (axial) is its key everywhere. */
export interface EdenHex {
  q: number;
  r: number;
  /** The region of Eden the hex belongs to (M4c); Act I has one, Ashfall Canyon. */
  region: RegionId;
  terrain: TerrainId;
  river: boolean;
  feature?: FeatureId;
  revealed: boolean;
  improvement?: ImprovementId;
  /**
   * A Road laid beside another improvement (M4f): the hex keeps what stands on it and carries the line too. A hex
   * with nothing else on it has `improvement: 'road'` instead.
   */
  road?: true;
  /**
   * Contested (M3d): an unanswered counterattack took the hex. `left` counts down in online minutes; at 0 the hex is
   * lost with its improvement unless its garrison has risen to `force` (the strength of the attack that took it).
   */
  contested?: { left: number; force: number };
  /** Ash Restoration under way (M4f): whole minutes left before the ash is grassland again. */
  restoring?: number;
  /** This grassland was ash and has been restored (M4f): it keeps its own look on the board. */
  restored?: true;
}

export interface SettlementJob {
  /** Hex key. */
  hex: string;
  improvement: ImprovementId;
  /** Whole minutes of work left at normal speed (fast builders remove 1.5 per minute). */
  remaining: number;
  /** Minutes speed-ups have removed from this timer (M4i). */
  sped?: number;
  /** The job's full length as it started (M4i), for the quarter floor. */
  total?: number;
}

export interface Settlement {
  id: string;
  q: number;
  r: number;
  /** Server minute it was founded at. */
  foundedAt: number;
  /**
   * Held land: the centre, the 6 hexes around it, and every hex with a finished improvement that the
   * settlement is nearest to, in the order they were taken (so crews fill in a stable order).
   */
  held: string[];
  /** Auto-crew priority: the crewed improvement kinds, first served first (a permutation of the catalog's). */
  crewOrder: ImprovementId[];
  /** Resources made on Eden waiting for the shuttle (fractions allowed; capped per resource). */
  stockpile: Record<ResourceId, number>;
  job?: SettlementJob;
  hungry: boolean;
}

export interface ShuttleState {
  /** The server minute of the next scheduled run, as of the last run (runs happen at every multiple of 180). */
  nextRun: number;
  /** Colonist ids waiting in the Shuttle Bay to go down, oldest first. */
  down: string[];
  /** Where each queued colonist goes (colonist id to settlement id). */
  bound: Record<string, string>;
  /** Colonist ids on Eden waiting to come up. */
  up: string[];
  /** The run order for the next run only (M3d). It resets to standard when a run takes off. */
  order: RunOrder;
  /** The last run was under Chaff screen: the next run is +5% to be intercepted. */
  chaffNext: boolean;
  /** A damaged shuttle's next run flies at this minute instead of the regular one; null: on schedule. */
  flyAt: number | null;
  /** The shuttle cannot fly before this minute (repair or rebuild); 0: ready. */
  readyAt: number;
  /** Shot down and waiting for the 300 Alloys to build a new one. */
  destroyed: boolean;
  /** Transport upgrades bought in the Shuttle Bay. */
  upgrades: ShuttleUpgradeId[];
  /** The recovered Kindling pilot at the stick (M4j, save v8); null or absent: nobody. */
  pilot?: string | null;
  /**
   * The second shuttle (M4f, Settler Charter): its own damage, repairs and loss. It shares the queues, the run order and
   * the transport upgrades, and flies 90 minutes after the first. Present once the upgrade is bought.
   */
  second?: ShuttleHull;
  /** Speed-ups of its rebuild and of a damaged run's repair (M4i). */
  rebuildSped?: SpeedLedger;
  repairSped?: SpeedLedger;
  /** The minute a late run was due before a speed-up moved it (M4i): its dice stay that minute's. */
  rollAt?: number;
  /** The Aegis's side of that run's odds as they stood when first paid (M4i): paying never changes them. */
  rollThreat?: { base: number; vigil: number; dark: number };
}

/** What one shuttle has to itself. */
export interface ShuttleHull {
  flyAt: number | null;
  readyAt: number;
  destroyed: boolean;
  /** Speed-ups of its rebuild and of a damaged run's repair (M4i). */
  rebuildSped?: SpeedLedger;
  repairSped?: SpeedLedger;
  /** The minute a late run was due before a speed-up moved it (M4i): its dice stay that minute's. */
  rollAt?: number;
  /** The Aegis's side of that run's odds as they stood when first paid (M4i): paying never changes them. */
  rollThreat?: { base: number; vigil: number; dark: number };
}

export type RunOrder = 'standard' | 'burn' | 'chaff' | 'covering';
export type ShuttleUpgradeId =
  | 'armor_plating'
  | 'countermeasure_pods'
  | 'tail_turret'
  | 'escort_drone'
  | 'baffled_hull'
  | 'second_shuttle';

/** How a run crossed the orbit: clear (nobody came), evaded, damaged or shot down. */
export type RunOutcome = 'clear' | 'evaded' | 'damaged' | 'shot_down';

/**
 * One Aegis counterattack (M3d). Waiting: it came due while the player was away and holds (at most one) until they
 * return. Warning: the force is inbound; the player may respond until `landAt`. Awaiting battle, in battle: a
 * hand-played defense, with the same rules as a hand-played mission (`openBattle`, `reportBattle`).
 */
export interface Attack {
  id: string;
  status: 'waiting' | 'warning' | 'awaiting_battle' | 'in_battle';
  /** The Alert tier whose force it brings (capped by the act). */
  tier: number;
  /** Target hex key; null while waiting (the weakest hex is chosen when the warning starts). */
  hex: string | null;
  /** The minute it came due. */
  dueAt: number;
  /** The minute the force lands (warning start + the lead time). */
  landAt: number;
  /** What the player chose; 'none' resolves as Auto when the force lands. */
  choice: 'none' | 'defend';
  /**
   * The defenders: named when the warning begins (at most a squad, healthy first, then the strongest, each defending
   * one strike at a time) and locked to the attack (their `missionId` is its id) from contact until it is over.
   */
  soldierIds: string[];
  /** The garrison's strength when the warning began: what Auto and the strip's odds use. Absent in older saves. */
  garrison?: number;
  /** A Cinder team dropped to answer the warning (M4e): its strength is in `garrison`; they fight beside the defenders. */
  dropIds?: string[];
  /** Units in the force, fixed at contact (a hand-played result cannot claim more kills). */
  garrisonSize: number;
  battleSeed: number;
  contactAt: number | null;
  openedAt: number | null;
  pendingResult?: BattleResult;
  /** A story attack (M3e): `first_light` (chapter 1's drone pack), `hold` or `hold_final` (Hold the Landfall). */
  story?: string;
  /** A call's doing (M4k): the force's strength is this many times the usual. Absent: 1. */
  force?: number;
  /** A call let go (M4k): the held hex the patrol set out for. */
  target?: string;
  /** As a mission's `battle`. */
  battle?: BattleSpec;
}

export interface AegisState {
  /** The act of the story (1 to 5), set by the campaign (M3e). Absent: Act I. It caps the Alert's tier. */
  act?: number;
  /** The Alert tier (1 to 5), stored for the slow fall. */
  tier: number;
  /** The minute the tier last changed. */
  tierChangedAt: number;
  /** The last minute the player was here (an action or a sync). Online means within 30 minutes of it. */
  lastSeen: number;
  /** The next counterattack on the tier's cadence, and Pressure's extra ones (0 when there are none). */
  nextAt: number;
  nextExtraAt: number;
  /** Extra counterattacks a day that Pressure adds right now (the schedule `nextExtraAt` follows). */
  extraRate: number;
  /** Foundries the player has destroyed (each adds to Footprint; Sabotage arrives in M4). */
  foundriesDestroyed: number;
  attacks: Attack[];
}

export interface EdenState {
  /** All hexes, in a fixed order (by q, then r). */
  hexes: EdenHex[];
  /** Key of the landing hex. */
  landing: string;
  settlements: Settlement[];
  shuttle: ShuttleState;
}

/** `unstarted`: a new colony before the story begins; `story`: the Act I campaign; `sandbox`: a colony that predates it. */
export type CampaignMode = 'unstarted' | 'story' | 'sandbox';
/**
 * Where the story is: the opening strikes, a chapter (Act I 1 to 4, Act II 5 to 8), Hold the Landfall, the Kel-Vas
 * fight, Act II's Long Convoy and Plough, or done.
 */
export type CampaignPhase =
  'prologue' | 'chapter' | 'hold' | 'boss' | 'convoy' | 'plough' | 'complete';
export type ConvoyRoute = 'river' | 'highway';
export type WreckChoice = 'strip' | 'bury';

/** The Long Convoy (M4g): the settlers' column, counted in online minutes. */
export interface ConvoyState {
  /** `ready`: waiting for the player to send it; `moving`: on the road; `arrived`. */
  status: 'ready' | 'moving' | 'arrived';
  route: ConvoyRoute | null;
  /** The road as hex keys, start and destination included, and the minutes to enter each hex after the first. */
  path: string[];
  costs: number[];
  /** Online minutes the road takes, and how far along it the column is. */
  total: number;
  progress: number;
  /** The progress at which each ambush waits, and how many have been beaten. */
  ambushAt: number[];
  passed: number;
  /** The ambush in flight (an `Attack`'s id), if any. */
  attackId: string | null;
  soldierIds: string[];
  settlerIds: string[];
}

/** What a call pays on a success (M4k), fixed when it opens. */
export interface CallPay {
  alloys?: number;
  data?: number;
  salvage?: number;
  colonists?: number;
  /** One of the colonists carries this trait. */
  trait?: string;
  /** Hexes that get full intel. */
  intel?: string[];
  /** Every garrison of this region gets full intel. */
  intelRegion?: RegionId;
  detection?: number;
  signature?: number;
  stopsStrike?: true;
  /** A piece of gear (an item id). */
  gear?: string;
}

/** One call from Eden (M4k). Everything in it but `missionId` and `spent` is fixed when it opens. */
export interface Call {
  id: string;
  /** Its number: with the campaign seed it is what every roll of the call is drawn from. */
  n: number;
  archetype: ArchetypeId;
  twist: TwistId;
  /** Which of the archetype's opening lines Wren says. */
  line: number;
  hex: string;
  openedAt: number;
  closesAt: number;
  /** The Alert tier its garrison was built at. */
  tier: number;
  pay: CallPay;
  modifier?: ModifierId;
  /** The other call of a pair. */
  pair?: string;
  /** 1 for a call of its own, 2 and 3 for the leads that follow. */
  chain: number;
  /** A won call leaves a lead of this kind. */
  lead?: ArchetypeId;
  /** People who went to ground before are among these. */
  theirs?: true;
  guestId?: string;
  /** False call: the odds Wren gives (percent), and what is true. Screens show only the odds. */
  trapOdds?: number;
  trap?: boolean;
  /** Second wave: the turn it arrives and which pod it is. */
  waveTurn?: number;
  wave?: number;
  /** Borrowed ground: the battle biome. */
  biome?: string;
  /** Garrison relief: the held hex the patrol means to strike. */
  target?: string;
  /** The squad on it. */
  missionId?: string;
  /** Soldiers who went on the other call of the pair: they cannot take this one. */
  spent?: string[];
}

/** Something a call's end left behind for a while (M4k). */
export type CallEffect =
  | { kind: 'garrison'; region: RegionId; amount: number; until: number }
  | { kind: 'signature'; amount: number; until: number }
  | { kind: 'footprint'; amount: number; until: number };

/** Calls from Eden (M4k, save v13). Absent until the story first makes calls possible, and for ever in a sandbox. */
export interface CallsState {
  /** Calls drawn so far (chain calls included). */
  count: number;
  open: Call[];
  /** The minute the next draw is due; null until it is scheduled. */
  nextAt: number | null;
  /** A won call's lead, waiting for its minute. */
  lead: { archetype: ArchetypeId; at: number; chain: number } | null;
  /** Leads won while one was already waiting, oldest first (absent: none). */
  queued?: { archetype: ArchetypeId; at: number; chain: number }[];
  /** The last call drawn: the same archetype with the same twist never comes twice running. */
  last: { archetype: ArchetypeId; twist: TwistId } | null;
  /** How often each archetype has come: the rarer ones are drawn first. */
  seen: Partial<Record<ArchetypeId, number>>;
  effects: CallEffect[];
  /** The next counterattack is this share stronger. */
  strikeBoost: number;
  /** Survivor calls let go: the next one may be theirs. */
  gone: number;
}

/** How a call ended. */
export type CallResult = 'won' | 'partial' | 'failed' | 'let_go';

/** Act II's own state (M4g, save v12). */
export interface ActTwoState {
  /** The first Skiff boarding: not yet due, waiting for the player, aboard, or beaten. */
  boarding: 'none' | 'pending' | 'active' | 'repelled';
  boardingId: string | null;
  convoy: ConvoyState | null;
}
export type WakeChoice = 'needed' | 'volunteers';
export type HoldSacrifice = 'rearguard' | 'kill_zone' | 'overclock';

/** An Act I event waiting for an answer (it waits for the player: nothing is lost by being away). */
export interface PendingEvent {
  id: string;
  /** The minute it appeared. */
  since: number;
}

export interface CampaignEvents {
  /** Event ids already shown. */
  seen: string[];
  pending: PendingEvent | null;
  /** The minute the next event is due (seeded). */
  nextAt: number;
}

/** The story wake: sleepers thaw in batches while the ship has beds for them. */
export interface WakeState {
  choice: WakeChoice;
  /** Sleepers still to wake, and the minute the next batch can thaw. */
  remaining: number;
  nextAt: number;
  /** Colonists who have woken so far. */
  arrived: number;
}

/** Hold the Landfall (bible: Act I set-piece): a timed defense of the Landfall Base that only a sacrifice wins. */
export interface HoldState {
  /** `ready`: waiting for the player to call the night; `running`: counting online minutes; `won`. */
  status: 'ready' | 'running' | 'won';
  /** The base's hex. */
  hex: string;
  /** Online minutes of the night so far (the clock pauses while the player is away). */
  elapsed: number;
  /** Waves launched so far (3 in all; the last is the surge). */
  waves: number;
  /** The sacrifice committed, with the minute and what it cost (a soldier id or a hex key). */
  sacrifice: { kind: HoldSacrifice; minute: number; target: string } | null;
  /** Extra garrison strength the sacrifice buys on the base's hex. */
  bonus: number;
  /** Times the base fell during the night and the night had to be started again. */
  attempts: number;
}

/** The opening's steps, in order (M4k part 3): The Last Burn. */
export type OpeningStep = 'slip' | 'escape' | 'eden' | 'hangar' | 'lances' | 'orbit';
export type OpeningBattle = 'escape' | 'eden' | 'hangar';

/** Where the opening stands. Present from the first step until chapter 1 begins. */
export interface OpeningState {
  step: OpeningStep;
  /** The slip: 0 crew Hydroponics, 1 build a Reactor, 2 put out the fire, 3 the news. */
  stage: number;
  /** Minutes the opening's own sub-clock has run (the colony's minute stays where it was). */
  t: number;
  /** Who stood where the dock's power came in: idle from the start, and not the first to be sent to Hydroponics. */
  dockCrew?: string[];
}

/** The Act I campaign (M3e part 2): the story's state, derived goals aside. Pure data; the rules are in shared/campaign. */
export interface CampaignState {
  mode: CampaignMode;
  act: number;
  /** 0 the prologue, 1 to 4 the chapters, 5 the finale (Hold the Landfall, then Kel-Vas). */
  chapter: number;
  phase: CampaignPhase;
  startedAt: number;
  chapterStartedAt: number;
  /** Objective ids reached in the current chapter (latched: they stay done). */
  done: string[];
  /** Story facts that happened (`prologue_done`, `lost_reactor`, `hale_joined`, `act_1_complete`, ...). */
  flags: string[];
  /** Irreversible choices: `saved` (the room the crew held), `wake`. */
  choices: Record<string, string>;
  /** Where the story sites are on Eden (site id to hex key), fixed when the story begins. */
  sites: Record<string, string>;
  /** Story missions and story attacks won. */
  won: string[];
  /** Story attacks in flight (attack id to its tag): their results move the story when they resolve. */
  attacks: Record<string, string>;
  /** What the story has opened (`missions`, `research`, `briefings`, `walls`, `turret_nests`). */
  unlocks: string[];
  /**
   * Officer trust (M4a): each officer's meter, 0 to 100, from 50 (`wren`, `okafor`, `takeda`, `moreau`, `hale`). A
   * missing key reads as 50. Moved by event choices, research and story choices (see `shared/campaign/trust.ts`).
   */
  trust: Record<string, number>;
  events: CampaignEvents;
  /** The prologue in progress (M4j): where a new story colony is, until the Eden ambush ends and the clock starts. */
  opening?: OpeningState;
  wake?: WakeState;
  hold?: HoldState;
  /** Act II (M4g): present from the moment the act opens. */
  act2?: ActTwoState;
  /** Set when Act I ends: the act-complete flag. Act II is out of scope: the screens show "to be continued". */
  completedAt: number | null;
}

/** A running research node: paid when it started, `remaining` whole minutes of work left. */
export interface ActiveResearch {
  id: string;
  startedAt: number;
  remaining: number;
  /** The minutes it started with (low trust makes them longer). */
  total: number;
  /** Minutes speed-ups have removed from this timer (M4i). */
  sped?: number;
}

/** A node waiting in the queue; `rec` marks one that its officer had recommended when it was queued. */
export interface QueuedResearch {
  id: string;
  rec?: boolean;
}

/** A finished Precursor Engineering node: a breakthrough, counted as Detection only from Act II (M4d). */
export interface Breakthrough {
  id: string;
  minute: number;
  /** The act it finished in: Act I breakthroughs count for nothing. */
  act: number;
}

/** Research (bible: "Research tree"). Costs are paid when a node leaves the queue and starts. */
export interface ResearchState {
  /** Finished node ids, in the order they finished. */
  done: string[];
  /** Running nodes (one, two with a tier 3 Lab), in the order they started. */
  active: ActiveResearch[];
  /** Waiting nodes, in order; the first starts when a place and the cost are free. */
  queue: QueuedResearch[];
  breakthroughs: Breakthrough[];
}

export type IncidentKind = 'fire' | 'breach' | 'surge' | 'boarding' | 'lamprey' | 'probe';
/** What started an incident. `prologue` is the opening lance strike (see `shared/vault/prologue.ts`). */
export type IncidentSource =
  | 'overclock'
  | 'lance'
  | 'spread'
  | 'surge'
  /** The Precursor Vault woke something (M4f): a power surge in its own room. */
  | 'reactivation'
  | 'prologue'
  | 'boarding'
  /** The prologue's trials (M4j): a drill fire that burns nothing and hurts nobody. */
  | 'drill';

/** A crew member sent to answer the incidents in a room, and the room they left (null: they were idle). */
export interface Responder {
  id: string;
  /** The room whose incidents they answer. */
  roomId: string;
  from: string | null;
  /** Sent by the Bridge while the player was away. */
  auto: boolean;
}

/**
 * A vault incident (bible: "Ship defense: vault incidents"): something happening in one room that the crew in it
 * answer, a point of `strength` at a time. A room holds its normal crew and up to `MAX_RESPONDERS` responders.
 */
export interface Incident {
  id: string;
  kind: IncidentKind;
  roomId: string;
  source: IncidentSource;
  /** What is left to beat; the incident is over at 0. */
  strength: number;
  /** The strength it started with (for the room sheet's bar). */
  max: number;
  startedAt: number;
  /** A fire has already spread once (one neighbour per fire). */
  spread?: boolean;
  /** The crew hold it: no integrity loss and no spread (the prologue's saved room). */
  contained?: boolean;
  /** Hold the Landfall's red-lined Reactor: nobody can put it out until the night is over. */
  redline?: boolean;
  /** Boarders (M4c): the last minute somebody fought them (they cut into the next room when nobody has for a while). */
  fought?: number;
}

/** An Aegis Vigil overhead (bible: "Incident sources overhead"). */
export interface Vigil {
  id: string;
  /** The region it hangs over (M4c): shuttle runs landing there are +15% to be intercepted while it is active. */
  region: RegionId;
  /** False once its Uplink is captured: it no longer passes over. */
  active: boolean;
  /** The next pass (period index of `PASS_MINUTES`) not yet scheduled. */
  nextPass: number;
}

/** A lance on its way: the marker and countdown on the struck room (the Sensor Suite's warning). */
export interface PendingStrike {
  id: string;
  vigilId: string;
  roomId: string;
  /** The minute the warning began and the minute the lance lands. */
  warnAt: number;
  strikeAt: number;
}

/** The prologue's three simultaneous lance strikes: one room can be reached in time (M3e). */
export interface PrologueState {
  /** Struck rooms, in the order the campaign lists them (the first is saved when the player does not choose). */
  roomIds: string[];
  startedAt: number;
  /** The room the crew were sent to; null until the player (or the Bridge) chooses. */
  saved: string | null;
}

export interface VaultState {
  incidents: Incident[];
  /** Crew away from their jobs answering incidents (up to `MAX_RESPONDERS` per room). */
  responders: Responder[];
  pending: PendingStrike[];
  vigils: Vigil[];
  /** Shield Array charges held, and the staffed minutes towards the next one. */
  shield: { charges: number; progress: number };
  /** Counter for incident and strike ids. */
  nextId: number;
  /** Room (and other) unlocks the campaign has opened (`RoomDef.gate`). */
  unlocks: string[];
  prologue?: PrologueState;
  /** The Memorial Wall (M4c): everyone the ship has lost, oldest first. */
  fallen: FallenEntry[];
  /** Covering fire (M4c): the Point Defense rooms stop nothing before this minute (0: ready). */
  coveringUntil: number;
  /** Crew the player has asked to be armed first (M4c), in order; the Armory arms as many as it can. */
  armed: string[];
  /** The Pressure doors upgrade (M4c): fire and boarders spread after 20 minutes instead of 10. */
  pressureDoors: boolean;
}

/** Who died and how (the Memorial Wall, bible: "Chapel and Memorial"). `cause` is the incident, the run or the fight. */
export type FallenCause = 'boarding' | 'shuttle' | 'mission' | 'defense' | 'ambush';
export interface FallenEntry {
  id: string;
  givenKey: string;
  familyKey: string;
  cause: FallenCause;
  /** The server minute of the death. */
  minute: number;
  /** Their best skill when they fell: the role the wall names (absent on entries from before it was kept). */
  skill?: SkillId;
}

/** One crafting job in a Fabricator's or Foundry's queue (M4b). It is paid when it is queued. */
export interface CraftJob {
  id: string;
  /** The item (`GearDef.id`) and its mark. */
  item: string;
  mark: number;
  room: 'fabricator' | 'foundry';
  /** Minutes of work left, whole. A job works only while it is among the first `queues` of its room. */
  remaining: number;
  /** Minutes it takes in all (for progress bars). */
  total: number;
  /** What was paid when it was queued, refunded in full if cancelled (absent in older saves: today's price). */
  paid?: { alloys: number; salvage: number };
  /** Minutes speed-ups have removed from this timer (M4i). */
  sped?: number;
}

/** The Shuttle Bay and the Cryo Bay are fixed rooms off the grid: their tier, and an upgrade under way (M4b). */
export interface HullRoom {
  tier: Tier;
  upgrading?: { remaining: number; sped?: number };
  /** The Cryo Bay only (M4f): a standard wake under way, `count` colonists thawing. */
  thawing?: { count: number; remaining: number; startedAt: number; sped?: number };
}

/** The shared armory, the crafting queues, squad presets and the fixed hull rooms' tiers (M4b, save v6). */
export interface MilitaryState {
  /** Items in the armory, by `id@mark`. */
  armory: Record<string, number>;
  queue: CraftJob[];
  /** Saved squads (soldier ids): `PRESET_SLOTS` entries, null for an empty one. */
  presets: (string[] | null)[];
  hull: { shuttle_bay: HullRoom; cryo_bay: HullRoom };
}

export interface ColonyState {
  version: number;
  /** Seed for the colonist generator and any later rolls. */
  seed: number;
  rngState: number;
  /** The server minute the state is simulated up to. */
  minute: number;
  /** Server day index (UTC, `Math.floor(minute / 1440)`) of the last Cryo-stock gift. */
  lastCryoDay: number;
  resources: Stock;
  colonists: Colonist[];
  rooms: Room[];
  /** The deepest aft deck open (the top deck is 0; 2 at the start, up to MAX_LAYERS). */
  layersOpen: number;
  /** Forward sections opened, 0 to 4: they open in the order of `FORWARD_SECTIONS` (v15). */
  sectionsOpen: number;
  dig?: DigJob;
  hungry: boolean;
  /** Counter for new ids. */
  nextId: number;
  /** Eden's hex map, settlements and shuttle (M3b1). */
  eden: EdenState;
  /** The craft in the hangars (K8, save v16). */
  hangar: HangarState;
  /** Squads in the field (M3c). */
  missions: Mission[];
  /** Hex key to the server minute of its last scouting (M3c); see `intelOf`. */
  intel: Record<string, number>;
  /** The Aegis Alert, the counterattack schedule and the attacks under way (M3d). */
  aegis: AegisState;
  /** Incidents, Vigils overhead, the Shield Array's charges and unlocks (M3e). */
  vault: VaultState;
  /** The Act I campaign (M3e part 2). */
  campaign: CampaignState;
  /** The four research trees: what is finished, running and queued (M4a). */
  research: ResearchState;
  /** The shared armory, crafting, presets and the hull rooms' tiers (M4b). */
  military: MilitaryState;
  /** The lost wing (M4j, save v8): empty until the story's Eden ambush, and for ever in a sandbox. */
  kindlings: KindlingsState;
  /** The Signal (M4d, save v9): Detection, the Pale's sweeps and the Aegis's anger. Absent in Act I: nothing there counts. */
  signal?: SignalState;
  /** The ship-wide production priorities, first first (M4d); absent or empty: none. Quiet is Act II's. */
  priorities?: PriorityId[];
  /** The ground war (M4e, save v10): Weapons Deck Charge, Cinder drops, Hangar repairs. */
  ground: GroundState;
  /** Aegis unit ids the colony has met, sorted (M4h, the Codex's files). Absent: none yet. */
  met?: string[];
  /** Calls from Eden (M4k, save v13). */
  calls?: CallsState;
  /** The store (M4i): the server's switch and wallet bookkeeping. Absent until the server first opens it. */
  store?: StoreState;
}

/** What made a spike (the bible's table, M4d). */
export type SpikeSource =
  | 'assault'
  | 'capture'
  | 'sabotage'
  | 'gather'
  | 'orbital_strike'
  | 'cinder_drop'
  | 'fabrication_drop'
  | 'breakthrough'
  | 'founding'
  | 'probe_escaped'
  | 'probe_wreck'
  | 'convoy'
  /** A call let go that left the Aegis listening (M4k). */
  | 'call';

export type PriorityId = 'food' | 'industry' | 'war' | 'science' | 'quiet';

/** What Detection is made of and when the Pale last passed (bible: "Signature and Detection"). */
export interface SignalState {
  /** 0 to the act's cap. */
  detection: number;
  /** The minute the Signal began (Act II's start): its first 24 hours are the grace day. */
  since: number;
  /** The sweep passing now, if any: from `start` to `end`. */
  sweep: { start: number; end: number } | null;
  /** The last server day whose sweep slot was settled (passed or not). -1: none yet. */
  sweepDay: number;
  /** Until which minute a region's attacks and lances are one tier higher (a noisy spike in it). */
  boosts: Partial<Record<RegionId, number>>;
  /** The shuttle's last run adds +1 Signature until this minute. */
  runUntil: number;
}

export interface PowerStatus {
  supply: number;
  demand: number;
  /** Room ids shut down to cover the shortage. */
  shutdown: string[];
}

export type ColonyAction =
  | StoreAction
  | {
      type: 'build';
      roomType: RoomTypeId;
      layer: number;
      x: number;
      cells: number;
      builderId: string;
    }
  | { type: 'upgrade'; roomId: string; builderId: string }
  | { type: 'move'; roomId: string; layer: number; x: number }
  | { type: 'demolish'; roomId: string }
  /** Restore the next aft deck, or with `forward` open the next forward section. */
  | { type: 'dig'; forward?: boolean }
  /** Put a craft (`k1`, `k2` or a small craft's id) on a post. */
  | { type: 'setPost'; craftId: string; post: CraftPost }
  /** Start a Kindling's repair with this pilot; its crew wakes for Cryo-stock, or with `wakes` for banked free wakes. */
  | { type: 'repairKindling'; no: number; pilotId: string; wakes?: boolean }
  | { type: 'assign'; colonistId: string; roomId: string | null }
  | { type: 'autoAssign' }
  | { type: 'lock'; colonistId: string; locked: boolean }
  | { type: 'collect'; roomId: string }
  | { type: 'collectAll' }
  | { type: 'found'; q: number; r: number }
  | { type: 'crewOrder'; settlementId: string; order: ImprovementId[] }
  | { type: 'improve'; settlementId: string; hex: string; improvement: ImprovementId }
  | { type: 'sendDown'; colonistIds: string[]; settlementId: string }
  | { type: 'recall'; colonistIds: string[] }
  | { type: 'cancelShuttle'; colonistId: string }
  | { type: 'enlist'; colonistId: string; classId: ClassId }
  | { type: 'standDown'; colonistId: string }
  | {
      type: 'launchMission';
      kind: MissionKind;
      hex: string;
      soldierIds: string[];
      supportId?: string;
      mode: MissionMode;
      doctrine?: Doctrine;
      /** Cinder drop (M4e): every soldier must be a Cinder; the squad goes down in pods in 15 minutes. */
      drop?: boolean;
      /** The call being answered (M4k): the kind and hex must be the call's. */
      callId?: string;
    }
  /** Let a call go now (M4k): it takes its consequence in full. */
  | { type: 'letGoCall'; callId: string }
  /** `missionId` may also name a hand-played defense (an `Attack`'s id). */
  | { type: 'openBattle'; missionId: string }
  | { type: 'reportBattle'; missionId: string; result: BattleResult }
  | { type: 'station'; settlementId: string; soldierIds: string[] }
  | { type: 'relieve'; soldierIds: string[] }
  | { type: 'respond'; attackId: string; response: 'defend' | 'auto' | 'leave' }
  | { type: 'runOrder'; order: RunOrder }
  | { type: 'upgradeShuttle'; upgrade: ShuttleUpgradeId }
  /** `salvage`: the slow rebuild (100 Alloys, 12 hours), open only while Alloys are under the full price. */
  | { type: 'rebuildShuttle'; salvage?: boolean }
  /** Send idle or working crew to answer the incident in a room (M3e). */
  | { type: 'sendCrew'; roomId: string; colonistIds: string[] }
  /** Repair a Wrecked room: a quarter of its tier 1 cost in Alloys and 30 minutes of one crew member's work. */
  | { type: 'repairRoom'; roomId: string; builderId?: string }
  /** Finish a room's cycle at once, at the risk of an incident. */
  | { type: 'overclock'; roomId: string }
  /** Begin the opening on a new colony. The story proper begins when it ends. */
  | { type: 'beginPrologue' }
  /** One minute of the opening's sub-clock: crew at a fire or a lance strike work on it. */
  | { type: 'openingTick' }
  /** Leave the lances to the Bridge. */
  | { type: 'letBridgeChoose' }
  /** Turn past the news at Steadfast, or the first orbit. */
  | { type: 'continueOpening' }
  /** A battle of the opening, as its seed and log: the rules replay it (orders for a ship, actions for the hangar). */
  | { type: 'reportOpeningBattle'; battle: OpeningBattle; seed: number; log: unknown[] }
  /** Leave the hangar to the Marines. */
  | { type: 'leaveHangar' }
  /** Play the rest of the opening by the plain captain's results, up to `to` (absent: first orbit). */
  | { type: 'skipOpening'; to?: OpeningStep }
  /** Answer the waiting story event with one of its choices. */
  | { type: 'answerEvent'; eventId: string; choice: number }
  /** The irreversible wake choice of chapter 4: the 50 you need or the 50 who volunteered. */
  | { type: 'chooseWake'; choice: WakeChoice }
  /** Open Act II on a finished Act I colony (M4g). */
  | { type: 'beginActTwo' }
  /** The irreversible choice over the Pale probe in the Glass Flats (M4g, chapter 6). */
  | { type: 'chooseWreck'; choice: WreckChoice }
  /** Send the Long Convoy out by a route with an escort squad (M4g). */
  | { type: 'startConvoy'; route: ConvoyRoute; soldierIds: string[] }
  /** Turn the convoy round (M4g): everyone comes home and it can set out again. */
  | { type: 'abortConvoy' }
  /** Call the night: Hold the Landfall begins. */
  | { type: 'startHold' }
  /** Commit the sacrifice Hold the Landfall asks for: `target` is a soldier id (rearguard) or a hex key (kill zone). */
  | { type: 'holdSacrifice'; kind: HoldSacrifice; target?: string }
  /** Add a node to the research queue (M4a). Nothing is paid until it starts. */
  | { type: 'queueResearch'; nodeId: string }
  /** Take a waiting node out of the queue (a running node cannot be taken out). */
  | { type: 'unqueueResearch'; nodeId: string }
  /** Send a waiting node to the back of the queue: nothing is paid or lost. */
  | { type: 'deferResearch'; nodeId: string }
  /** Learn the ability a rank earned: `slot` private (one of two), branch (a branch id) or command (one of three) (M4b). */
  | { type: 'pickAbility'; colonistId: string; slot: 'private' | 'branch' | 'command'; id: string }
  /** Clear a soldier's picks for 50 Data per rank level and 12 hours off the roster's duties (M4b). */
  | { type: 'respec'; colonistId: string }
  /** Send a soldier to the Training Range, or take them off it (M4b). */
  | { type: 'trainSoldier'; colonistId: string; training: boolean }
  /** Save a squad as a preset (slot 0 to 2), or clear the slot with an empty list (M4b). */
  | { type: 'setPreset'; slot: number; soldierIds: string[] }
  /** Queue an item and mark at its crafting room (M4b). */
  | { type: 'craft'; item: string; mark: number }
  /** Take a waiting job out of a queue and get its cost back (M4b). */
  | { type: 'cancelCraft'; jobId: string }
  /** Take an item from the shared armory (`slot` weapon, armor, gadget, utility or attachment) (M4b). */
  | {
      type: 'equip';
      colonistId: string;
      slot: 'weapon' | 'armor' | 'gadget' | 'utility' | 'attachment';
      item: string;
      mark?: number;
    }
  /** Put a soldier's item back in the armory (an attachment by `item`) (M4b). */
  | {
      type: 'unequip';
      colonistId: string;
      slot: 'weapon' | 'armor' | 'gadget' | 'utility' | 'attachment';
      item?: string;
    }
  /** The Foundry turns Precursor salvage into Alloys, 1 for 5 (M4b). */
  | { type: 'convertSalvage'; amount: number }
  /** Upgrade the Shuttle Bay or the Cryo Bay on its sheet: 500 A, then 1,500 A and 20 S (M4b). */
  | { type: 'upgradeHull'; room: 'shuttle_bay' | 'cryo_bay' }
  /** Ask for crew to be armed first by the Armory (M4c); an empty list clears the request. */
  | { type: 'armCrew'; colonistIds: string[] }
  /** Buy a ship upgrade on the Ship status sheet (M4c: Pressure doors, 300 A, needs Damage Control). */
  | { type: 'upgradeShip'; upgrade: ShipUpgradeId }
  /** Post a recovered Kindling pilot at the shuttle's stick (M4j); `null` stands the pilot down. */
  | { type: 'assignPilot'; colonistId: string | null }
  /** The Cryo Bay's standard wake (M4f): 25 Cryo-stock, 5 to 7 colonists by tier, thawed in an hour. */
  | { type: 'wake' }
  /** Ash Restoration (M4f): turn an ash hex back into grassland (300 Alloys, 24 hours). */
  | { type: 'restore'; hex: string }
  /** Spend one banked free wake: 5 colonists thaw from the survivors the Kindlings sent home (M4j). */
  | { type: 'freeWake' }
  /** Set a Comms Array to tight-beam (no Signature) or back to broadcasting (M4d, Act II). */
  | { type: 'tightBeam'; roomId: string; on: boolean }
  /** Order a located Kindling wreck's crew to go quiet, or to stop (M4d, Act II). */
  | { type: 'goQuiet'; kindlingId: string; on: boolean }
  /** Wren has said her piece about the Signal (M4d): the one-time prompt, remembered by the colony, not the device. */
  | { type: 'tellSignal' }
  /** Set the ship-wide production priorities, first first; an empty list clears them (M4d). */
  | { type: 'setPriorities'; priorities: PriorityId[] }
  /** Answer a mid-mission event with one of its choices, or `command` to Take Command of the mission (M4e). */
  | { type: 'answerMissionEvent'; missionId: string; choice: number | 'command' }
  /** Call support on a mission in the field: an orbital strike, Cinder reinforcements (their ids) or a Medevac (M4e). */
  | { type: 'callSupport'; missionId: string; option: SupportOption; soldierIds?: string[] }
  /** Pull a squad out: it comes home unharmed, with no loot (M4e). */
  | { type: 'extractSquad'; missionId: string }
  /** Send a soldier to the Drop Bay's 12-hour Cinder course (M4e). */
  | { type: 'trainCinder'; colonistId: string }
  /** Set the relaxed-timers setting: mid-mission event windows doubled, switched off, or standard (M4e). */
  | { type: 'setRelaxedTimers'; mode: 'standard' | 'doubled' | 'off' }
  /** Drop a Cinder team into a hex to answer a counterattack's warning: its strength joins the hex's garrison for that strike (M4e). */
  | { type: 'dropToDefend'; attackId: string; soldierIds: string[] };

export type ShipUpgradeId = 'pressure_doors';

/**
 * What happened, with the server minute it happened at: the colony report (M2e) is built from these.
 * Events that start a condition have a matching end event.
 */
export type ColonyEvent =
  | { type: 'tray_full'; minute: number; roomId: string }
  | { type: 'build_done'; minute: number; roomId: string }
  | { type: 'upgrade_done'; minute: number; roomId: string }
  | { type: 'dig_done'; minute: number; layer: number }
  | { type: 'section_opened'; minute: number; section: ForwardSectionId }
  | { type: 'kindling_ready'; minute: number; no: number }
  | { type: 'escort_damaged'; minute: number; craft: 'flint' | 'kindling'; no?: number }
  | { type: 'escort_lost'; minute: number; craft: 'flint' | 'kindling'; no?: number }
  | { type: 'power_shortage'; minute: number; roomIds: string[] }
  | { type: 'power_restored'; minute: number }
  | { type: 'hungry'; minute: number }
  | { type: 'fed'; minute: number }
  | { type: 'strike'; minute: number; colonistId: string }
  | { type: 'strike_end'; minute: number; colonistId: string }
  | { type: 'cryo_gift'; minute: number; amount: number }
  | { type: 'collected'; minute: number; roomId: string; resource: ResourceId; amount: number }
  | { type: 'eden_hungry'; minute: number; settlementId: string }
  | { type: 'eden_fed'; minute: number; settlementId: string }
  | {
      type: 'improve_done';
      minute: number;
      settlementId: string;
      hex: string;
      improvement: ImprovementId;
    }
  | {
      type: 'shuttle_run';
      minute: number;
      /** 2: the second shuttle's (M4f); absent: the first. */
      shuttle?: 2;
      /** Whole units that reached the ship's stores, per resource. */
      delivered: Record<ResourceId, number>;
      /** Colonist ids landed on Eden / returned aboard. */
      down: string[];
      up: string[];
      /** How the run crossed the orbit; absent for a clear run (M3d). */
      outcome?: Exclude<RunOutcome, 'clear'>;
    }
  | {
      type: 'mission_launched';
      minute: number;
      missionId: string;
      kind: MissionKind;
      hex: string;
      callKind?: ArchetypeId;
    }
  /** A hand-played mission has reached its target and waits for the battle. */
  | { type: 'mission_contact'; minute: number; missionId: string }
  | {
      type: 'mission_resolved';
      minute: number;
      missionId: string;
      kind: MissionKind;
      callKind?: ArchetypeId;
      hex: string;
      outcome: MissionOutcome;
      auto: boolean;
      injured: string[];
      dead: string[];
      /** The squad was pulled out: no battle and no defeat (`outcome` reads failure to the rules). */
      extracted?: true;
    }
  | {
      type: 'mission_returned';
      minute: number;
      missionId: string;
      /** The mission's record, carried so a report that missed the resolution still shows it. */
      kind: MissionKind;
      callKind?: ArchetypeId;
      hex: string;
      outcome: MissionOutcome | null;
      auto: boolean;
      extracted?: true;
      held: boolean;
      injured: number;
      dead: number;
      loot: Partial<Record<StockId, number>>;
      xp: number;
      promoted: string[];
    }
  /** The Alert moved from one tier to another (M3d). */
  | { type: 'alert_changed'; minute: number; from: number; to: number; footprint: number }
  /** A counterattack is inbound on `hex` and lands at `landAt`. */
  | {
      type: 'counterattack_warning';
      minute: number;
      attackId: string;
      hex: string;
      tier: number;
      landAt: number;
    }
  | {
      type: 'counterattack_resolved';
      minute: number;
      attackId: string;
      hex: string;
      tier: number;
      /** Held: the hex stays. Contested: it was lost to the countdown. */
      result: 'held' | 'contested';
      how: 'auto' | 'hand' | 'left';
      /** Soldiers of the garrison hurt or killed. Nobody dies offline or to an auto-resolve. */
      injured: string[];
      dead: string[];
    }
  /** A Contested hex came out of its countdown: held again, or lost with its improvement. */
  | {
      type: 'hex_contest_ended';
      minute: number;
      hex: string;
      settlementId: string;
      held: boolean;
      improvement?: ImprovementId;
    }
  /** A settlement's centre was lost: its colonists are back aboard. */
  | {
      type: 'settlement_lost';
      minute: number;
      settlementId: string;
      /** Its place in founding order when it fell, from 1: the first is Landfall Base ("Settlement N" after it). */
      ordinal: number;
      hex: string;
      colonists: number;
    }
  /** A shuttle run met the drones (M3d). `cargoLost` is the share of the cargo lost, 0 to 1. */
  | {
      type: 'shuttle_intercepted';
      minute: number;
      /** 2: the second shuttle's (M4f); absent: the first. */
      shuttle?: 2;
      outcome: Exclude<RunOutcome, 'clear'>;
      chance: number;
      cargoLost: number;
      injured: string[];
      dead: string[];
    }
  | {
      type: 'shuttle_grounded';
      minute: number;
      /** 2: the second shuttle's (M4f); absent: the first. */
      shuttle?: 2;
    }
  | {
      type: 'shuttle_rebuilt';
      minute: number;
      /** 2: the second shuttle's (M4f); absent: the first. */
      shuttle?: 2;
      readyAt: number;
    }
  /** A vault incident began (M3e). */
  | {
      type: 'incident_started';
      minute: number;
      incidentId: string;
      kind: IncidentKind;
      roomId: string;
      source: IncidentSource;
    }
  /** An incident ended: beaten, or (`wrecked`) burnt out with the room. `answered` counts the crew in the room then. */
  | {
      type: 'incident_resolved';
      minute: number;
      incidentId: string;
      kind: IncidentKind;
      roomId: string;
      answered: number;
      wrecked: boolean;
    }
  /** A fire spread into the neighbouring room. */
  | { type: 'incident_spread'; minute: number; fromRoomId: string; roomId: string }
  /** A surge left alone became a fire. */
  | { type: 'surge_to_fire'; minute: number; roomId: string }
  /** The Bridge (or the player) sent crew to an incident. */
  | {
      type: 'crew_sent';
      minute: number;
      incidentId: string;
      roomId: string;
      colonistIds: string[];
      auto: boolean;
    }
  /** A Vigil lance reached the ship: `blocked` when a Shield Array charge took it. */
  | { type: 'lance_hit'; minute: number; roomId: string; blocked: boolean; vigilId: string }
  /** A lance is inbound on a room (the Sensor Suite's warning). */
  | { type: 'lance_warning'; minute: number; roomId: string; strikeAt: number }
  /** A room fell to 0 integrity. */
  | { type: 'room_wrecked'; minute: number; roomId: string }
  | { type: 'room_repaired'; minute: number; roomId: string }
  | { type: 'crew_injured'; minute: number; colonistId: string; roomId: string; until: number }
  | { type: 'crew_healed'; minute: number; colonistId: string }
  /** A queued node started: its cost was paid and its clock runs (M4a). */
  | { type: 'research_started'; minute: number; nodeId: string; minutes: number }
  /** A node finished. A breakthrough adds `detection` (2 from Act II, 0 in Act I; M4d counts it). */
  | {
      type: 'research_done';
      minute: number;
      nodeId: string;
      breakthrough: boolean;
      detection: number;
    }
  /** Precursor salvage came to the ship: where from and how much (after the cap). */
  | { type: 'salvage_found'; minute: number; source: SalvageSource; amount: number; hex?: string }
  /** An officer's trust moved (M4a). */
  | {
      type: 'trust_changed';
      minute: number;
      who: string;
      from: number;
      to: number;
      why: TrustReason;
    }
  /** An Aegis Skiff came for the *Ember* (M4c): Point Defense may have stopped it before it clamped to `roomId`. */
  | {
      type: 'boarding_launched';
      minute: number;
      attackId: string;
      tier: number;
      /** The hull-ring room the craft clamped to; null when Point Defense destroyed it first. */
      roomId: string | null;
      stopped: boolean;
      /** The craft on watch stopped it, before Point Defense rolled (K8). */
      by?: 'watch';
    }
  /** Boarders cut through the bulkhead into the next room toward the Bridge. */
  | { type: 'boarders_advanced'; minute: number; fromRoomId: string; roomId: string }
  /** A crew member was killed by boarders (online only, never in Act I): on the Memorial Wall. */
  | {
      type: 'crew_died';
      minute: number;
      colonistId: string;
      roomId: string;
      cause: FallenCause;
    }
  /** The shuttle flew with Covering fire: its Point Defense stops nothing for 30 minutes (M4c). */
  | { type: 'covering_fire'; minute: number; until: number }
  /** A crafting job finished and the item is in the shared armory (M4b). */
  | { type: 'craft_done'; minute: number; item: string; mark: number }
  /** The Shuttle Bay or the Cryo Bay reached a new tier (M4b). */
  | { type: 'hull_upgraded'; minute: number; room: 'shuttle_bay' | 'cryo_bay'; tier: Tier }
  /** A soldier earned a rank from training (a mission's promotions are in `mission_returned`) (M4b). */
  | { type: 'soldier_promoted'; minute: number; colonistId: string; rank: RankId }
  /** Eden calls (M4k). `lead` marks one that follows a won call. */
  | {
      type: 'call_opened';
      minute: number;
      callId: string;
      archetype: ArchetypeId;
      twist: TwistId;
      hex: string;
      closesAt: number;
      lead: boolean;
      paired: boolean;
    }
  /** A call ended. `away`: it closed while the player was gone, so its cost is half. */
  | {
      type: 'call_closed';
      minute: number;
      callId: string;
      archetype: ArchetypeId;
      hex: string;
      result: CallResult;
      away: boolean;
      /** Colonists who came aboard. */
      colonists: number;
      /** It left a lead. */
      lead: boolean;
      /** It opened and closed with nobody there: it cost nothing, and the report passes over it. */
      unseen?: true;
    }
  /** The story moved (M3e part 2): `what` names it, `id` is the chapter, site, event, wake or sacrifice it is about. */
  | { type: 'story'; minute: number; what: StoryEventKind; id?: string; n?: number }
  /** A Kindling's wreck hex was revealed (M4j): it is Located for good. */
  | { type: 'kindling_located'; minute: number; kindlingId: string }
  /** Detection rose at once (M4d, Act II only): `amount` is what was asked, `added` what the cap and a sweep made of it. */
  | {
      type: 'signal_spike';
      minute: number;
      source: SpikeSource;
      amount: number;
      added: number;
      detection: number;
      /** True when a Pale sweep was passing and doubled it. */
      doubled: boolean;
    }
  /** A Pale recon sweep began or ended over Harrow (M4d). */
  | { type: 'sweep_started'; minute: number; endsAt: number }
  | { type: 'sweep_ended'; minute: number }
  /** A noisy spike in an Aegis region raised its attack tier for 24 hours (M4d). */
  | { type: 'aegis_riled'; minute: number; region: RegionId; until: number }
  /** A Silent squad was noticed on landing: the mission is Standard now, spike and all (M4d). */
  | { type: 'signal_noticed'; minute: number; missionId: string }
  /** A Kindling's beacon was heard (M4j): a fix is on the board. */
  | { type: 'kindling_heard'; minute: number; kindlingId: string }
  /** A Kindling recovery came home (M4j): its survivors, box and load (`fate` is the wreck's: Recovered, Lost or Taken). */
  | {
      type: 'kindling_recovered';
      minute: number;
      kindlingId: string;
      fate: 'recovered' | 'partial' | 'lost' | 'taken';
      survivors: number;
      officers: string[];
      /** True when the survivors came home Wounded (the wreck waited more than 3 days). */
      wounded: boolean;
    }
  /** A taken crew was freed by clearing the site that held it (M4j). */
  | { type: 'kindling_freed'; minute: number; kindlingId: string; survivors: number }
  /** A mid-mission event card was shown to the player (M4e). */
  | { type: 'mid_event'; minute: number; missionId: string; kind: MidEventId; closesAt: number }
  /** A mid-mission event was settled: answered, taken by the leader or taken at once (offline or relaxed). */
  | {
      type: 'mid_event_done';
      minute: number;
      missionId: string;
      kind: MidEventId;
      choice: number | 'command';
      how: 'answered' | 'default' | 'offline' | 'relaxed';
    }
  /** Support was called on a mission (M4e). */
  | {
      type: 'support_called';
      minute: number;
      missionId: string;
      option: SupportOption | 'extraction';
    }
  /** A Weapons Deck Charge refilled (M4e). */
  | { type: 'charge_gained'; minute: number; charge: number }
  /** A soldier finished the Cinder course (M4e). */
  | { type: 'cinder_trained'; minute: number; colonistId: string }
  /** A Cinder team was dropped to answer a counterattack's warning (M4e). */
  | { type: 'cinder_defense'; minute: number; attackId: string; hex: string; strength: number }
  /** A repaired support unit is back in the armory (M4e). */
  | { type: 'support_repaired'; minute: number; item: string }
  /** Escape pods were found (their hex was revealed, or a recovered officer named them). */
  | { type: 'pods_found'; minute: number; clusterIds: string[] }
  /** Escape pods came home: `people` joined the headcount and `named` specialists joined awake. */
  | { type: 'pods_home'; minute: number; clusterIds: string[]; people: number; named: string[] }
  /** One banked free wake was spent (M4j): `n` colonists thawed. */
  | { type: 'free_wake'; minute: number; n: number }
  /** A standard wake's colonists have thawed (M4f). */
  | { type: 'wake_done'; minute: number; n: number }
  /** An ash hex is grassland again (M4f). */
  | { type: 'hex_restored'; minute: number; hex: string }
  /** A captured Uplink silenced the Vigil over its region, for good (M4f). */
  | { type: 'vigil_silenced'; minute: number; vigilId: string; region: RegionId };

/** The five numbers behind a Kindling's wreck: where it fell, its fate and its state (see `src/shared/kindlings`). */
export type KindlingPlace = 'aboard' | RegionId | 'shardspine_mountains';
export type KindlingFate = 'aboard' | 'survived' | 'lost' | 'taken';
export type KindlingStatus =
  'aboard' | 'missing' | 'heard' | 'located' | 'recovered' | 'lost' | 'taken';
export type KindlingRole = 'captain' | 'pilot' | 'engineer' | 'gunnery';
export type KindlingLoad = 'spares' | 'rations' | 'medical' | 'survey';
/** A soldier class a pod's named specialist may carry (a Medic, an Engineer or a Marine). */
export type PodSpecialist = 'medic' | 'engineer' | 'rifleman' | 'heavy' | 'marksman' | 'scout';

/** A person made at the ambush and not yet home: a named officer, or a pod's named specialist. */
export interface PodPerson {
  givenKey: string;
  familyKey: string;
  age: number;
  traits: string[];
  skills: Record<SkillId, number>;
}

/** One of a Kindling's four named command crew, fixed at the ambush. */
export interface KindlingOfficer extends PodPerson {
  role: KindlingRole;
  /** Alive when the Kindling fell (the dead are on the Memorial Wall once the wreck is reached). */
  alive: boolean;
  /** A pilot's flight rating, 1 to 3. */
  rating?: number;
  /** The colonist id once they are home (aboard from the start for K-01 and K-02). */
  colonistId?: string;
}

/** A cluster of escape pods (2 to 4 pods, 8 to 30 people): what they carry and whether they are found and home. */
export interface PodCluster {
  id: string;
  /** The Kindling whose pods these are; `ember` for the flagship's own twelve. */
  from: string;
  /** The hex they landed on; null until the region exists on the board. */
  hex: string | null;
  pods: number;
  people: number;
  /** A named specialist among them (a Medic, an Engineer or a Marine with a class). */
  specialist?: { kind: PodSpecialist; person: PodPerson };
  /** A small load (half a wreck's): one pod cluster in three. */
  load: KindlingLoad | null;
  found: boolean;
  home: boolean;
}

/** One Kindling, K-01 to K-16. Everything but the state and the counters is fixed at the ambush. */
export interface Kindling {
  id: string;
  no: number;
  place: KindlingPlace;
  /** The wreck's hex key; null until its region is on the board (and for K-01 and K-02, which are aboard). */
  hex: string | null;
  fate: KindlingFate;
  status: KindlingStatus;
  /** Alive at the wreck (or held in stasis) when it fell; 0 for a Lost crew and the aboard pair. */
  survivors: number;
  officers: KindlingOfficer[];
  load: KindlingLoad;
  pods: PodCluster[];
  /** The Aegis site holding a taken crew (a hex key); null until its region is on the board. */
  site: string | null;
  /** A beacon fix: the centre of the dashed circle (radius 2), a hex within 1 of the wreck, fixed when the wreck is placed. Shown while the Kindling is Heard. */
  fix: string | null;
  heardAt: number | null;
  locatedAt: number | null;
  /** The minute its recovery came home (Recovered, Lost or Taken). */
  doneAt: number | null;
  /** The black box is out (always recoverable once the wreck is reached). */
  box: boolean;
  /** Survivors brought home from the wreck itself (pods are counted in their clusters). */
  home: number;
  /** Its survivors came home Wounded (the wreck waited more than 3 days and nothing healed them). */
  wounded: boolean;
  /** Story crew: Hale rides K-03, a sealed case K-07, an OAST team K-16. */
  story?: 'hale' | 'courier_case' | 'taken_story' | 'oast';
  /** Ordered to go quiet (M4d, Act II): a located wreck adds no Signature while its crew keep silent. */
  quiet?: boolean;
}

/** The craft the hangars hold (K8). A Lantern carries; a Flint and a Kindling fight. */
export type CraftKind = 'flint' | 'lantern' | 'kindling';
/** The one post a craft stands on at a time. */
export type CraftPost = 'escort' | 'watch' | 'cargo' | 'squads' | 'stood_down';

export interface SmallCraft {
  id: string;
  kind: 'flint' | 'lantern';
  post: CraftPost;
  /** In repair until this minute (0: fit to fly). */
  until: number;
}

/** K-01 or K-02, the only Kindlings there can ever be. */
export interface HangarKindling {
  no: number;
  status: 'wreck' | 'repair' | 'ready' | 'lost';
  post: CraftPost;
  /** The recovered pilot who flies it; null while it is a wreck and once it is lost. */
  pilot: string | null;
  /** While in repair, or damaged: the minute it is done. */
  until: number;
}

export interface HangarState {
  craft: SmallCraft[];
  /** Always exactly K-01 and K-02. */
  kindlings: HangarKindling[];
}

/** The lost wing (M4j, save v8). */
export interface KindlingsState {
  /** K-01 to K-16 in order; empty before the story's ambush and in a sandbox. */
  wing: Kindling[];
  /** The Ember's own twelve pods, as cluster records (`from: 'ember'`). */
  emberPods: PodCluster[];
  /** Survivors returned to cold sleep, in all (wrecks, freed crews and pods): every 50 earns a free wake. */
  asleep: number;
  /** Free wakes already spent. */
  wakesUsed: number;
}

export type SalvageSource = 'dig_site' | 'vault' | 'turret' | 'boarding';
export type TrustReason = 'event' | 'advice' | 'research' | 'story';

export type StoryEventKind =
  | 'begun'
  | 'prologue_done'
  | 'chapter_started'
  | 'chapter_done'
  | 'objective_done'
  | 'story_won'
  | 'event_started'
  | 'event_answered'
  | 'hale_joined'
  | 'pod_rescued'
  | 'wake_chosen'
  | 'wake_arrived'
  | 'hold_ready'
  | 'hold_started'
  | 'hold_wave'
  | 'hold_sacrifice'
  | 'hold_won'
  | 'hold_failed'
  | 'boss_open'
  | 'act_complete'
  | 'hale_wounded'
  | 'act_two_started'
  | 'wreck_reached'
  | 'wreck_skiff'
  | 'wreck_chosen'
  | 'first_cinder'
  | 'crew_freed'
  | 'boarding_story'
  | 'boarding_repelled'
  | 'convoy_ready'
  | 'convoy_started'
  | 'convoy_ambush'
  | 'convoy_ambush_won'
  | 'convoy_lost_ground'
  | 'convoy_turned_back'
  | 'convoy_arrived'
  | 'plough_open'
  | 'act_two_complete';

export type ColonyErrorKey =
  | 'colony.error.call_gone'
  | 'colony.error.call_mismatch'
  | 'colony.error.call_taken'
  | 'colony.error.call_pair_spent'
  | 'colony.error.call_guest_away'
  | 'colony.error.call_silent_only'
  | 'colony.error.call_no_drop'
  | 'colony.error.call_no_squad'
  | 'colony.error.call_no_dropship'
  | 'colony.error.story_act_two_not_ready'
  | 'colony.error.story_wreck_not_ready'
  | 'colony.error.story_wreck_chosen'
  | 'colony.error.story_needs_drop'
  | 'colony.error.story_hale_leads'
  | 'colony.error.convoy_not_ready'
  | 'colony.error.convoy_bad_route'
  | 'colony.error.convoy_not_moving'
  | 'colony.error.convoy_under_attack'
  | 'colony.error.convoy_away'
  | 'colony.error.on_the_road'
  | 'colony.error.story_hale_fatigued'
  | 'colony.error.story_hale_resting'
  | 'colony.error.story_hale_course'
  | 'colony.error.unknown_room'
  | 'colony.error.unknown_colonist'
  | 'colony.error.cannot_afford'
  | 'colony.error.bad_cells'
  | 'colony.error.occupied'
  | 'colony.error.layer_closed'
  | 'colony.error.builder_busy'
  | 'colony.error.room_full'
  | 'colony.error.room_busy'
  | 'colony.error.room_wrecked'
  | 'colony.error.not_empty'
  | 'colony.error.fixed'
  | 'colony.error.max_tier'
  | 'colony.error.no_workers'
  | 'colony.error.dig_busy'
  | 'colony.error.max_sections'
  | 'colony.error.craft_needs_act_two'
  | 'colony.error.unknown_craft'
  | 'colony.error.bad_post'
  | 'colony.error.kindling_needs_refit'
  | 'colony.error.kindling_needs_hangar'
  | 'colony.error.kindling_needs_crew'
  | 'colony.error.kindling_needs_pilot'
  | 'colony.error.kindling_one_at_a_time'
  | 'colony.error.kindling_not_wreck'
  | 'colony.error.kindling_lost'
  | 'colony.error.pilot_taken'
  | 'colony.error.section_needs_act_two'
  | 'colony.error.section_needs_decks'
  | 'colony.error.max_layers'
  | 'colony.error.nothing_to_collect'
  | 'colony.error.storage_full'
  | 'colony.error.eden_unknown_settlement'
  | 'colony.error.eden_bad_hex'
  | 'colony.error.eden_not_revealed'
  | 'colony.error.eden_first_landing'
  | 'colony.error.eden_hex_blocked'
  | 'colony.error.eden_hex_held'
  | 'colony.error.eden_too_close'
  | 'colony.error.eden_max_settlements'
  | 'colony.error.eden_outside_border'
  | 'colony.error.eden_aegis_zone'
  | 'colony.error.eden_bad_order'
  | 'colony.error.unknown_action'
  | 'colony.error.eden_improved'
  | 'colony.error.eden_terrain'
  | 'colony.error.eden_no_pop'
  | 'colony.error.eden_job_busy'
  | 'colony.error.eden_away'
  | 'colony.error.eden_queued'
  | 'colony.error.eden_not_on_eden'
  | 'colony.error.eden_not_queued'
  | 'colony.error.soldier_bad_class'
  | 'colony.error.soldier_enlisted'
  | 'colony.error.soldier_not_enlisted'
  | 'colony.error.soldier_roster_full'
  | 'colony.error.mission_busy'
  | 'colony.error.mission_bad_hex'
  | 'colony.error.mission_not_revealed'
  | 'colony.error.mission_bad_target'
  | 'colony.error.mission_bad_squad'
  | 'colony.error.mission_no_engineer'
  | 'colony.error.mission_no_base'
  | 'colony.error.mission_squad_limit'
  | 'colony.error.mission_hex_busy'
  | 'colony.error.mission_unknown'
  | 'colony.error.mission_not_awaiting'
  | 'colony.error.mission_not_in_battle'
  | 'colony.error.mission_no_support'
  | 'colony.error.eden_ruin_not_held'
  | 'colony.error.mission_bad_result'
  | 'colony.error.aegis_unknown_attack'
  | 'colony.error.aegis_not_warning'
  | 'colony.error.aegis_no_garrison'
  | 'colony.error.station_strike'
  | 'colony.error.shuttle_not_grounded'
  | 'colony.error.shuttle_salvage_rich'
  | 'colony.error.station_bad_soldier'
  | 'colony.error.shuttle_bad_order'
  | 'colony.error.shuttle_upgrade_owned'
  | 'colony.error.shuttle_upgrade_locked'
  | 'colony.error.shuttle_unknown_upgrade'
  | 'colony.error.eden_not_border'
  | 'colony.error.injured'
  | 'colony.error.room_locked'
  | 'colony.error.no_incident'
  | 'colony.error.incident_full'
  | 'colony.error.bad_responder'
  | 'colony.error.not_wrecked'
  | 'colony.error.responding'
  | 'colony.error.prologue_cut_off'
  | 'colony.error.overclock_cooldown'
  | 'colony.error.overclock_nothing'
  | 'colony.error.story_started'
  | 'colony.error.story_not_started'
  | 'colony.error.story_no_event'
  | 'colony.error.story_bad_choice'
  | 'colony.error.story_wake_not_ready'
  | 'colony.error.story_wake_chosen'
  | 'colony.error.story_hold_not_ready'
  | 'colony.error.story_hold_running'
  | 'colony.error.story_sacrifice_done'
  | 'colony.error.story_bad_sacrifice'
  | 'colony.error.story_sacrifice_early'
  | 'colony.error.story_locked'
  | 'colony.error.story_hale_stays'
  | 'colony.error.research_unknown'
  | 'colony.error.research_done'
  | 'colony.error.research_queued'
  | 'colony.error.research_queue_full'
  | 'colony.error.research_not_queued'
  | 'colony.error.research_locked'
  | 'colony.error.deck_needs_research'
  | 'colony.error.research_exclusive'
  | 'colony.error.soldier_fatigued'
  | 'colony.error.soldier_resting'
  | 'colony.error.soldier_bad_pick'
  | 'colony.error.soldier_rank_low'
  | 'colony.error.soldier_not_aboard'
  | 'colony.error.soldier_range_full'
  | 'colony.error.soldier_no_range'
  | 'colony.error.soldier_range_capped'
  | 'colony.error.mission_no_leader'
  | 'colony.error.preset_bad'
  | 'colony.error.gear_unknown'
  | 'colony.error.gear_no_room'
  | 'colony.error.gear_locked'
  | 'colony.error.gear_queue_full'
  | 'colony.error.gear_none'
  | 'colony.error.gear_class'
  | 'colony.error.gear_slots'
  | 'colony.error.gear_stack'
  | 'colony.error.gear_not_waiting'
  | 'colony.error.hull_max'
  | 'colony.error.hull_busy'
  | 'colony.error.fixed_room_busy'
  | 'colony.error.no_point_defense'
  | 'colony.error.ship_upgrade_unknown'
  | 'colony.error.ship_upgrade_owned'
  | 'colony.error.ship_upgrade_locked'
  | 'colony.error.kindling_not_located'
  | 'colony.error.kindling_no_pods'
  | 'colony.error.kindling_not_pilot'
  | 'colony.error.kindling_no_wake'
  | 'colony.error.kindling_no_beds'
  | 'colony.error.kindling_at_stick'
  | 'colony.error.prologue_not_started'
  | 'colony.error.prologue_wrong_step'
  | 'colony.error.prologue_bad_result'
  | 'colony.error.signal_locked'
  | 'colony.error.doctrine_no_use'
  | 'colony.error.signal_no_comms'
  | 'colony.error.signal_bad_priorities'
  | 'colony.error.kindling_not_quiet'
  | 'colony.error.event_none'
  | 'colony.error.event_bad_choice'
  | 'colony.error.event_no_command'
  | 'colony.error.support_unknown'
  | 'colony.error.support_done'
  | 'colony.error.support_late'
  | 'colony.error.support_no_charge'
  | 'colony.error.support_storm'
  | 'colony.error.support_vigil'
  | 'colony.error.support_no_cinders'
  | 'colony.error.extract_late'
  | 'colony.error.cinder_no_bay'
  | 'colony.error.cinder_course'
  | 'colony.error.cinder_already'
  | 'colony.error.cinder_not_cinder'
  | 'colony.error.cinder_no_drops'
  | 'colony.error.cinder_not_drop'
  | 'colony.error.sabotage_locked'
  | 'colony.error.hangar_none'
  | 'colony.error.hangar_full'
  | 'colony.error.support_unavailable'
  | 'colony.error.relaxed_bad'
  | 'colony.error.hull_ring_only'
  // M4f: Eden grows.
  | 'colony.error.cryo_no_beds'
  | 'colony.error.cryo_busy'
  | 'colony.error.restore_locked'
  | 'colony.error.restore_not_ash'
  | 'colony.error.restore_busy'
  // M4i: the store and rewarded ads.
  | 'colony.error.store_off'
  | 'colony.error.store_no_provider'
  | 'colony.error.store_unverified'
  | 'colony.error.store_unknown_pack'
  | 'colony.error.speed_bad'
  | 'colony.error.speed_no_timer'
  | 'colony.error.speed_floor'
  | 'colony.error.speed_stale'
  | 'colony.error.ad_cap'
  | 'colony.error.ad_first_session'
  | 'colony.error.ad_battle'
  | 'colony.error.ad_incident'
  | 'colony.error.ad_story';

export interface ColonyResult {
  ok: boolean;
  /** The new state (unchanged copy when !ok). Inputs are never mutated. */
  state: ColonyState;
  events: ColonyEvent[];
  error?: ColonyErrorKey;
}
