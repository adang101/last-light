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

const hollow = (
  id: string,
  [hp, shield, armor]: [Stat, Stat, Stat],
  damage: Range2 | null,
): EnemyDef => ({
  id,
  faction: 'hollow',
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
  hollow('husk', [6, 0, 0], [3, 4]),
  hollow('bloom', [15, 0, 1], null),
  hollow('hollowed_warden', [10, 6, 0], [3, 5]),
  hollow('hollowed_soldier', [null, null, null], null),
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
