/** The six-class squads the class balance tests and the gear balance test field (bible: M4b gate). */
import type { SquadMember } from '../../src/shared/battle';

export const SIX: readonly SquadMember[] = [
  {
    id: 's1',
    callsign: 'Rook',
    classId: 'rifleman',
    rank: 4,
    picks: { private: 'hail_of_bullets', branch: 'fireteam_lead' },
  },
  {
    id: 's2',
    callsign: 'Hawk',
    classId: 'marksman',
    rank: 4,
    picks: { private: 'deadeye', branch: 'warden' },
  },
  {
    id: 's3',
    callsign: 'Bulwark',
    classId: 'heavy',
    rank: 4,
    picks: { private: 'hold_the_line', branch: 'bastion' },
  },
  {
    id: 's4',
    callsign: 'Doc',
    classId: 'medic',
    rank: 4,
    picks: { private: 'remote_revive', branch: 'combat_chemist' },
  },
  {
    id: 's5',
    callsign: 'Spark',
    classId: 'engineer',
    rank: 4,
    picks: { private: 'field_turret', branch: 'saboteur' },
  },
  {
    id: 's6',
    callsign: 'Ghost',
    classId: 'scout',
    rank: 4,
    picks: { private: 'flanker', branch: 'ghost' },
  },
];

/** The skirmish fields four soldiers: rotate through six fours so every class is in half of the battles. */
const COMBOS: readonly (readonly string[])[] = [
  ['rifleman', 'marksman', 'heavy', 'medic'],
  ['rifleman', 'engineer', 'medic', 'scout'],
  ['marksman', 'heavy', 'engineer', 'scout'],
  ['rifleman', 'heavy', 'medic', 'engineer'],
  ['marksman', 'medic', 'scout', 'rifleman'],
  ['heavy', 'engineer', 'scout', 'marksman'],
];
export const squadFor = (seed: number): SquadMember[] =>
  (COMBOS[seed % COMBOS.length] as readonly string[]).map((c, i) => ({
    ...(SIX.find((m) => m.classId === c) as SquadMember),
    id: `s${i + 1}`,
  }));
