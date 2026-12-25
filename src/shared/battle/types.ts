/**
 * Battle engine types. Everything in `BattleState` is plain JSON (no Map/Set/undefined/classes) so a
 * save is just `JSON.stringify(state)` and a reload is an exact round trip.
 */
import type { ClassId, DamageType, Range2, StringKey, WeaponRange } from '../types';

export interface Pos {
  x: number;
  y: number;
}

/**
 * Tile kinds. Cover is modelled XCOM-style: `half`, `full` and `destructible` tiles are cover OBJECTS
 * (walls, crates). They block movement; `full` and `destructible` also block line of sight (except
 * for a unit hugging them: it shoots over, which is what makes them cover). A unit
 * standing next to (4-neighbour) such an object is covered against attackers on that side.
 * The UI derives the "shield icons on tile edges" from `getCoverEdges`.
 */
export type TileType = 'open' | 'half' | 'full' | 'high' | 'hazard' | 'destructible';
export type CoverLevel = 'none' | 'half' | 'full';
export type Direction = 'n' | 'e' | 's' | 'w';

export interface Grid {
  width: number;
  height: number;
  /** tiles[y][x] */
  tiles: TileType[][];
}

export type Team = 'player' | 'enemy';
/** `evacuated`: left through the extraction zone, safe and off the board (not targetable, not blocking). */
export type UnitStatus = 'active' | 'downed' | 'dead' | 'evacuated';

export interface UnitWeapon {
  id: string;
  nameKey: StringKey;
  damage: Range2;
  range: WeaponRange;
  type: DamageType;
}

export interface BattleUnit {
  id: string;
  team: Team;
  /** ClassId for soldiers, enemy id for enemies. */
  defId: string;
  /** Soldiers only: ClassId (also in defId). */
  classId: ClassId | null;
  /** A soldier who came down in a Cinder drop (M4e): drawn in drop armour. */
  cinder?: boolean;
  nameKey: StringKey;
  /** Soldiers only (user-entered name, not a string key). */
  callsign: string | null;
  pos: Pos;
  status: UnitStatus;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  /** Current armor (explosives strip it for the rest of the battle). */
  armor: number;
  aim: number;
  defense: number;
  /** Tiles per Move action. */
  mobility: number;
  will: number;
  /** Base crit chance in percent. */
  crit: number;
  weapon: UnitWeapon;
  /** Shots in the magazine; null = unlimited. */
  ammo: number | null;
  maxAmmo: number | null;
  ap: number;
  hunkered: boolean;
  overwatch: boolean;
  panicked: boolean;
  /** Grit: +aim on the next shot after a miss at >=60%. */
  grit: boolean;
  /** Turns of bleed-out left while downed, else null. */
  bleedTurns: number | null;
  /** Rounds the Vael shield stays down after being broken (0 = not broken). */
  shieldBroken: number;
  /** Took damage this round (blocks shield recharge). */
  hitThisRound: boolean;
  medkits: number;
  /** Enemies only. */
  podId: string | null;
  fleeing: boolean;
  /** Kel-Vas (M3e): the boss has an overshield that kinetic fire only wears at half strength, and a second phase at half health. */
  boss?: boolean;
  /** Phase 2 of the boss: hidden from soldiers farther than the cloak sight range. */
  cloaked?: boolean;
  /** The boss's phase (1, then 2 at half health). */
  phase?: number;
  /** Soldiers (M4b): rank level 1..7, the abilities that rank has, cooldowns left (rounds) and uses spent this battle. */
  rank?: number;
  abilities?: string[];
  cd?: Record<string, number>;
  uses?: Record<string, number>;
  /** Marks (1..3): weapon and armor, folded into the stats at creation; attachments and the utility item add to the shot. */
  attachments?: string[];
  utility?: string;
  /** Temporary modifiers: set by abilities, cleared when the next player phase starts. */
  temp?: { aim?: number; crit?: number; defense?: number; mobility?: number };
  /** Suppressed: -aim until its next turn is over. Marked: every attacker gains aim against it. Revealed: a cloaked unit scanned out. */
  suppressed?: boolean;
  marked?: boolean;
  revealed?: boolean;
  /** Kill Zone: an overwatch without the aim penalty that fires at up to 3 movers (`kzLeft` shots left, `kzHit` already shot). */
  killZone?: boolean;
  kzLeft?: number;
  kzHit?: string[];
  /** Steady Aim and Deadeye: armed for the next shot. Run and Gun: armed, the next Dash leaves a shot. */
  steady?: boolean;
  deadeye?: boolean;
  runGun?: boolean;
  /** After a Run and Gun dash: only a shot is left. */
  dashShot?: boolean;
  /** Breacher and Reaper: AP given back by a kill (once a turn). */
  refunded?: boolean;
  refundAp?: number;
  /** Medic: ids of allies already stimmed this battle (once per ally per battle). */
  stimmed?: string[];
  /** Enemies: Skiff and Castellan call Motes every few rounds; waves already called. */
  calls?: number;
  /** Breaker: legs destroyed (mobility halved for the rest of the battle). */
  legsDown?: boolean;
  /** Bulwark pair: the partner fell, this one is enraged (+aim, +mobility). */
  enraged?: boolean;
}

/** A Bastion's Shield Dome: allies within `radius` of `pos` take fewer hits until `turns` rounds have passed. */
export interface Dome {
  pos: Pos;
  radius: number;
  turns: number;
}

/** A patrolling pod walks its leader along `waypoints` (looping) while it is unaware of the squad. */
export interface PodPatrol {
  waypoints: Pos[];
  /** Index of the waypoint the leader is walking to. */
  next: number;
}

/**
 * Pod states: dormant (`!active`, no patrol: never acts), patrolling (`!active` with `patrol`: walks
 * its loop each enemy phase) and active (acts like normal enemies). Waking happens once, with a
 * free scamper to cover, and is never undone.
 */
export interface Pod {
  id: string;
  active: boolean;
  unitIds: string[];
  /** Skitters of this pod flee when the leader dies. */
  leaderId: string | null;
  /** True once the squad has ever seen one of its units (or it woke); drives the objective text. */
  revealed: boolean;
  patrol?: PodPatrol;
  /** Guards an objective: while it is unfinished the pod keeps within `radius` (+ a small leash) of `pos`. */
  guard?: PodGuard;
}

/** A pod that holds ground around a point of interest (see `MapPodDef.guard`). */
export interface PodGuard {
  poiId: string;
  pos: Pos;
  radius: number;
}

export type Action =
  | { type: 'move'; unitId: string; to: Pos }
  | { type: 'dash'; unitId: string; to: Pos }
  | { type: 'shoot'; unitId: string; targetId: string }
  | { type: 'overwatch'; unitId: string }
  | { type: 'hunker'; unitId: string }
  | { type: 'reload'; unitId: string }
  | { type: 'useItem'; unitId: string; item: 'medkit'; targetId: string }
  | { type: 'revive'; unitId: string; targetId: string }
  /** Spend 1 AP on a point of interest (hack the terminal). The soldier stands on or next to it. */
  | { type: 'interact'; unitId: string; poiId: string }
  /** Spend 1 AP standing in the extraction zone: the soldier leaves the battle, safe. */
  | { type: 'evac'; unitId: string }
  /** Use an ability (abilities.ts): the target is an enemy or ally id, or a tile. */
  | { type: 'ability'; unitId: string; abilityId: string; targetId?: string; to?: Pos }
  | { type: 'endTurn' };

export type ActionType = Action['type'];

export interface LoggedAction {
  turn: number;
  action: Action;
}

export type BattlePhase = 'player' | 'enemy' | 'environment' | 'ended';
/**
 * `aborted`: no soldier is left on the map, at least one evacuated, and the objective is not done.
 * It counts as a defeat in which the evacuated soldiers survive. `defeat`: nobody got out.
 */
export type BattleOutcome = 'ongoing' | 'victory' | 'defeat' | 'aborted';
export type EndedOutcome = Exclude<BattleOutcome, 'ongoing'>;

export interface BattleState {
  version: 3;
  seed: number;
  /** Rng state, advanced by every roll; saved so reloading never rerolls a shot. */
  rngState: number;
  mapId: string;
  turn: number;
  phase: BattlePhase;
  outcome: BattleOutcome;
  grid: Grid;
  units: BattleUnit[];
  pods: Pod[];
  /**
   * Fog of war: bitset (32 tiles per word, index y * width + x) of tiles a soldier has ever seen.
   * Use the helpers in explore.ts; the renderer hides unexplored terrain entirely.
   */
  explored: number[];
  /** Shield Domes standing on the board (Bastion). */
  domes?: Dome[];
  /** Present only when the map drops reinforcements. */
  reinforce?: { def: ReinforcementDef; waves: number };
  /** Cover tiles destroyed this battle (Repair Cover rebuilds them). */
  ruins?: { pos: Pos; tile: TileType }[];
  /** A call's hard light (M4k): the shield on the guards until the pylon at this POI is broken. */
  hardLight?: { poiId: string; shield: number; broken?: boolean };
  /** A call's second wave (M4k): these arrive at the far edge at the end of turn `turn`. */
  wave?: { turn: number; units: string[]; spawns: Pos[]; done: boolean };
  /** An Engineer's hack in progress: `left` turns to go, last worked on in round `turn`. */
  hack?: { poiId: string; unitId: string; left: number; turn: number };
  /** Points of interest of a mission map. Absent on plain maps. */
  pois?: BattlePoi[];
  /** Mission objective. Absent = eliminate every enemy (the original rule). */
  mission?: BattleMission;
  /** Kindling recovery: the wreck's survivors (absent on every other map). */
  survivors?: Survivor[];
  /** A courier hunt (M4k): the unit that is the courier. */
  courierId?: string;
  /** A recon drone's reach (M4e): pods this many tiles from any soldier are revealed. Absent: no drone. */
  recon?: number;
  /** True once the `interact` objective has been completed (then evacuating the squad, or clearing the map, wins). */
  objectiveDone?: boolean;
  /** Every accepted action, in order. Replaying it on a fresh battle with the same seed reproduces the state. */
  actionLog: LoggedAction[];
  /** The Motes a boss calls at half health (absent: `KEL_VAS_MOTES`). */
  bossMotes?: number;
}

// ---------- Map data ----------

export interface MapPodUnit {
  defId: string;
  pos: Pos;
  leader?: boolean;
}

export interface MapPodDef {
  id: string;
  units: MapPodUnit[];
  /** Waypoint loop for the leader (first unit if none is marked). Absent = dormant until woken. */
  patrol?: readonly Pos[];
  /** Holds ground around a point of interest (`MapDef.pois`) until that objective is done. */
  guard?: { poiId: string; radius: number };
  /** A counterattack: the pod starts awake and closes in on the squad from turn 1 (no sleeping, no patrol). */
  assault?: boolean;
}

/** A point of interest placed by the mission layer (terminal, extraction zone, ...). */
export interface BattlePoi {
  id: string;
  /** What it is: 'terminal', 'extraction', 'cache', ... */
  tag: string;
  /** Anchor tile. */
  pos: Pos;
  /** Tiles that count as "at" the POI (extraction needs the squad inside). */
  area: readonly Pos[];
  labelKey: StringKey;
}

/** What the battle checks to decide victory. `eliminate` = every enemy dead. */
export type BattleObjective =
  | { kind: 'eliminate' }
  | {
      kind: 'interact';
      poiId: string;
      thenExtract: boolean;
      extractionPoiId?: string;
      /** Completing it wakes every dormant pod (a Kindling's black box beacon). */
      wakesPods?: boolean;
    };

/**
 * A crew member alive at a Kindling's wreck (a `survivor` POI of the map). Waiting until a soldier comes near, then
 * following the nearest soldier toward the evac zone; out of the battle once standing in it. Never harmed: the
 * Aegis's scavengers are after the wreck, not the people.
 */
export interface Survivor {
  id: string;
  pos: Pos;
  status: 'waiting' | 'following' | 'out';
}

export interface BattleMission {
  type: string;
  objective: BattleObjective;
  /** One-line objective text for the HUD (string key). */
  objectiveKey: StringKey;
  /** The battle is lost when this many turns have passed without victory. */
  turnLimit?: number;
  /** Turns of Interact a hack takes (2; 1 with Node Hacking). Absent: 2. */
  hackTurns?: number;
}

export interface ReinforcementDef {
  /** First environment phase (turn number) a wave can drop. */
  firstTurn: number;
  /** Turns between waves. */
  every: number;
  /** Total waves for the battle. */
  maxWaves: number;
  defId: string;
  /** Units per wave (Motes swarm in threes). */
  count: number;
  /** Drop tiles, tried in order; occupied or blocked ones are skipped. */
  spawns: readonly Pos[];
}

/** Lighting mood of a mission: how the board, sky and units are baked. */
export type LightMood = 'day' | 'dusk' | 'night';

/** A walk-in building's footprint, in tiles. Perimeter: walls (`F`), windows (`h`), doorways (`.`). */
export interface BuildingDef {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A map of any size (width and height may differ). `rows[y][x]` terrain characters: `.` open,
 * `h` half cover, `F` full cover, `^` high ground, `~` hazard, `D` destructible. Authoring helpers in
 * src/data/maps/ascii.ts turn a richer legend (landing pad, spawns, pod units) into this shape.
 */
export interface MapDef {
  id: string;
  nameKey: StringKey;
  /** Baked lighting mood (default 'day'). */
  mood?: LightMood;
  /** Art theme (biome id, e.g. 'outskirts', 'canyon', 'farmland', 'vael_site'); absent = 'outskirts'. Art only. */
  biome?: string;
  width: number;
  height: number;
  rows: readonly string[];
  /** Art-only ground surface overlay, same size as `rows` (`=` road, `p` paved, `d` dust, `g` turf, `.` auto). */
  surfaces?: readonly string[];
  /** Art-only walk-in building footprints (see buildings.ts); tiles keep their ordinary types and rules. */
  buildings?: readonly BuildingDef[];
  soldierSpawns: readonly Pos[];
  /** Static defenses on the squad's side (a defense battle's crewed Turret Nests): see `createTurret`. */
  turrets?: readonly Pos[];
  /** Landing-zone tiles: always explored at the start, and no pod may be able to see any of them. */
  landingZone?: readonly Pos[];
  pods: readonly MapPodDef[];
  /** Optional environment-phase reinforcement drops (bible: "reinforcements drop"). */
  reinforcements?: ReinforcementDef;
  /** Mission data (generated maps). Absent = a plain eliminate battle. */
  pois?: readonly BattlePoi[];
  mission?: BattleMission;
}

export interface SquadMember {
  id: string;
  callsign: string;
  classId: ClassId;
  /** Defaults to the class loadout. */
  weaponId?: string;
  /** M4b: rank level (1 Recruit .. 7 Major). Absent = a plain Recruit with no abilities (the old battles). */
  rank?: number;
  /** The Private pick, the branch and the command ability the soldier chose (see data/abilities.ts). */
  picks?: { private?: string; branch?: string; command?: string };
  /** Marks 1..3 of the weapon and the armor. */
  weaponMark?: number;
  armorMark?: number;
  /** Equipped attachments and the utility item (gear ids). */
  attachments?: readonly string[];
  utility?: string;
}

// ---------- Shot preview ----------

export interface Modifier {
  /** String key (battle.mod.*) the UI translates. */
  key: StringKey;
  value: number;
}

export interface ShotPreview {
  /** Final hit chance, percent, clamped 5..95. */
  hit: number;
  /** Chance of a graze (a near miss, half damage), percent: the rolls just above `hit`. */
  graze: number;
  /** Final crit chance, percent, 0..100. */
  crit: number;
  /** Unclamped hit sum. */
  rawHit: number;
  breakdown: Modifier[];
  critBreakdown: Modifier[];
  cover: CoverLevel;
  hunkered: boolean;
  flanked: boolean;
  highGround: boolean;
  distance: number;
  visible: boolean;
  damageMin: number;
  damageMax: number;
}

// ---------- Events ----------

/** Every shot lands as exactly one of these. */
export type ShotResult = 'hit' | 'crit' | 'graze' | 'miss';

export interface ShotEvent {
  type: 'shot';
  attackerId: string;
  targetId: string;
  hitChance: number;
  critChance: number;
  grazeChance: number;
  /** d100 rolled against hitChance (hit if roll <= hitChance; graze if it misses by GRAZE_BAND or less). */
  roll: number;
  result: ShotResult;
  /** True for 'hit' and 'crit' (a graze is not a hit). */
  hit: boolean;
  crit: boolean;
  graze: boolean;
  damage: number;
  shieldDamage: number;
  healthDamage: number;
  armorStripped: number;
  overwatch: boolean;
  ammoLeft: number | null;
}

/** Why a pod woke: soldier saw it, it saw a soldier, a shot was heard, or it dropped in as reinforcement. */
export type PodWakeCause = 'sight' | 'seen' | 'noise' | 'reinforce';

export type BattleEvent =
  | { type: 'turn_started'; turn: number; phase: BattlePhase }
  | { type: 'moved'; unitId: string; from: Pos; path: Pos[]; dash: boolean; scamper?: boolean }
  | { type: 'pod_activated'; podId: string; unitIds: string[]; cause: PodWakeCause }
  /** The boss enters its second phase: it cloaks and calls Motes (their ids). */
  | { type: 'boss_phase'; unitId: string; phase: number; unitIds: string[] }
  | { type: 'overwatch_set'; unitId: string }
  | { type: 'overwatch_triggered'; unitId: string; targetId: string }
  | ShotEvent
  | { type: 'cover_destroyed'; tiles: Pos[] }
  | { type: 'grit_gained'; unitId: string }
  | { type: 'shield_broken'; unitId: string }
  | { type: 'shield_recharged'; unitId: string; amount: number }
  | { type: 'hunkered'; unitId: string }
  | { type: 'reloaded'; unitId: string }
  | { type: 'healed'; unitId: string; targetId: string; amount: number }
  | { type: 'revived'; unitId: string; targetId: string; hp: number }
  | { type: 'hazard_damage'; unitId: string; amount: number }
  | { type: 'burst'; unitId: string; targetIds: string[] }
  | { type: 'survivor_following'; survivorId: string }
  | { type: 'survivor_moved'; survivorId: string; from: Pos; to: Pos }
  | { type: 'survivor_out'; survivorId: string }
  | { type: 'unit_downed'; unitId: string }
  | { type: 'unit_died'; unitId: string; cause: 'damage' | 'bleed_out' | 'hazard' | 'burst' }
  | { type: 'bleed_tick'; unitId: string; remaining: number }
  | { type: 'will_check'; unitId: string; success: boolean }
  | { type: 'panicked'; unitId: string }
  | { type: 'panic_acted'; unitId: string }
  | { type: 'enemy_fleeing'; unitId: string }
  | { type: 'interacted'; unitId: string; poiId: string }
  | { type: 'objective_complete'; poiId: string }
  /** A soldier left the battle through the extraction zone. */
  | { type: 'evacuated'; unitId: string; poiId: string }
  /** An ability was used: `targetId` / `to` are what it was aimed at. */
  | { type: 'ability_used'; unitId: string; abilityId: string; targetId?: string; to?: Pos }
  | { type: 'suppressed'; unitId: string; targetId: string }
  | { type: 'turret_built'; unitId: string; turretId: string; pos: Pos }
  | { type: 'dome_raised'; unitId: string; pos: Pos; radius: number }
  | { type: 'cover_built'; unitId: string; pos: Pos }
  | { type: 'enemy_called'; unitId: string; unitIds: string[] }
  | { type: 'legs_destroyed'; unitId: string }
  | { type: 'enraged'; unitId: string }
  | { type: 'splash'; unitId: string; targetIds: string[] }
  | { type: 'battle_ended'; outcome: EndedOutcome };

export interface ErrorInfo {
  key: StringKey;
  vars?: Record<string, string | number>;
}

export interface ActionResult {
  ok: boolean;
  /** New state on success; the UNCHANGED input state on failure. */
  state: BattleState;
  events: BattleEvent[];
  error: ErrorInfo | null;
}

export type CanPerform = { ok: true } | { ok: false; error: ErrorInfo };

export interface ActionOption {
  type: Exclude<ActionType, 'endTurn' | 'ability'>;
  available: boolean;
  /** Why it is unavailable (string key), else null. */
  reasonKey: StringKey | null;
  apCost: number;
  /** For shoot / useItem / revive: valid target ids. For interact / evac: the POI id. */
  targets: string[];
}

export interface ReachableTile {
  x: number;
  y: number;
  /** Movement spent, in tiles (diagonals count 1.5). */
  cost: number;
  /** AP this move costs: 1 within normal range, 2 for a dash. */
  apCost: 1 | 2;
}
