import type { Act, BossDef, EnemyDef, Range2 } from '../shared/types';

type Stat = number | null;

const vael = (
  id: string,
  tier: 1 | 2 | 3 | 4,
  firstSeenAct: Act,
  [hp, shield, armor]: [Stat, Stat, Stat],
  damage: Range2 | null,
): EnemyDef => ({
  id,
  faction: 'vael',
  nameKey: `enemy.${id}.name`,
  tier,
  firstSeenAct,
  hp,
  shield,
  armor,
  attack: { nameKey: `enemy.${id}.attack`, damage },
  behaviorKey: `enemy.${id}.behavior`,
  counterKey: `enemy.${id}.counter`,
});

const pale = (
  id: string,
  [hp, shield, armor]: [Stat, Stat, Stat],
  damage: Range2 | null,
): EnemyDef => ({
  id,
  faction: 'pale',
  nameKey: `enemy.${id}.name`,
  firstSeenAct: 5,
  hp,
  shield,
  armor,
  attack: { nameKey: `enemy.${id}.attack`, damage },
  behaviorKey: `enemy.${id}.behavior`,
  counterKey: `enemy.${id}.counter`,
});

export const ENEMIES: readonly EnemyDef[] = [
  vael('mote', 1, 1, [3, 0, 0], [1, 2]),
  vael('skitter', 1, 1, [4, 2, 0], [2, 3]),
  vael('warden', 2, 1, [8, 6, 0], [3, 5]),
  vael('sentry', 2, 1, [5, 0, 1], [4, 6]),
  vael('stalker', 2, 2, [7, 4, 0], [5, 7]),
  vael('colossus', 3, 2, [20, 0, 3], [5, 8]),
  vael('walker', 3, 2, [40, 10, 4], [4, 6]),
  vael('skiff', 3, 2, [30, 10, 2], [3, 4]),
  vael('hierarch', 4, 3, [18, 8, 1], [6, 9]),
  pale('hush', [5, 0, 0], [2, 3]),
  pale('gleaner', [9, 4, 1], [4, 6]),
  pale('winnower', [15, 0, 2], null),
  pale('thresher', [16, 8, 2], [5, 7]),
];

/**
 * Bosses that fight in the battle engine (kept out of `ENEMIES`, which is the codex's list of ordinary types).
 * Kel-Vas, Sentinel Prime (Act I): a big overshielded Sentinel that cloaks and calls Motes at half health.
 */
export const BOSS_UNITS: readonly EnemyDef[] = [
  {
    id: 'kel_vas',
    faction: 'vael',
    nameKey: 'boss.kel_vas.name',
    tier: 4,
    firstSeenAct: 1,
    hp: 30,
    shield: 12,
    armor: 1,
    attack: { nameKey: 'enemy.warden.attack', damage: [4, 6] },
    behaviorKey: 'boss.kel_vas.mechanic',
    counterKey: 'boss.kel_vas.mechanic',
  },
];

/**
 * The Plough (Act II's boss): a core its legs keep out of reach, and three of them. Listed apart: only the
 * finale places them, and the board draws the four as one machine (src/game/pixel/plough.ts).
 */
export const PLOUGH_UNITS: readonly EnemyDef[] = [
  {
    id: 'plough_core',
    faction: 'vael',
    nameKey: 'battle.unit.plough_core',
    tier: 4,
    firstSeenAct: 2,
    hp: 40,
    shield: 10,
    armor: 3,
    attack: { nameKey: 'enemy.walker.attack', damage: [4, 6] },
    behaviorKey: 'boss.plough.mechanic',
    counterKey: 'boss.plough.mechanic',
  },
  {
    id: 'plough_leg',
    faction: 'vael',
    nameKey: 'battle.unit.plough_leg',
    tier: 3,
    firstSeenAct: 2,
    hp: 12,
    shield: 0,
    armor: 2,
    attack: { nameKey: 'enemy.walker.attack', damage: [1, 1] },
    behaviorKey: 'boss.plough.mechanic',
    counterKey: 'boss.plough.mechanic',
  },
];

export const BOSSES: readonly BossDef[] = [
  { id: 'kel_vas', act: 1 },
  { id: 'plough', act: 2 },
  { id: 'triad', act: 3 },
  { id: 'vigil_of_ash', act: 4 },
  { id: 'herald', act: 5 },
].map((b) => ({
  id: b.id,
  act: b.act as Act,
  nameKey: `boss.${b.id}.name`,
  mechanicKey: `boss.${b.id}.mechanic`,
}));
