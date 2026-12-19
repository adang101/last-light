import { applyAction, createBattle } from '../../src/shared/battle';
import type {
  Action,
  BattleEvent,
  BattleState,
  BattleUnit,
  MapDef,
  Pos,
  SquadMember,
} from '../../src/shared/battle';
import type { ClassId } from '../../src/shared/types';

export const OPEN_ROWS = Array.from({ length: 10 }, () => '..........');

/** Replace single characters in an open 10x10 map: put({ '3,4': 'F' }). */
export function rowsWith(put: Record<string, string>): string[] {
  const rows = OPEN_ROWS.map((r) => [...r]);
  for (const [k, ch] of Object.entries(put)) {
    const [x, y] = k.split(',').map(Number) as [number, number];
    (rows[y] as string[])[x] = ch;
  }
  return rows.map((r) => r.join(''));
}

export interface SoldierSpec {
  id?: string;
  classId: ClassId;
  pos: Pos;
  weaponId?: string;
  rank?: number;
  picks?: SquadMember['picks'];
  weaponMark?: number;
  armorMark?: number;
  attachments?: string[];
  utility?: string;
}
export interface EnemySpec {
  id?: string;
  defId: string;
  pos: Pos;
  /** Default true: the pod is awake. */
  active?: boolean;
}

/** Build a small custom scenario on any 10x10 rows. Enemy ids default to e1.., soldiers to s1... */
export function scenario(opts: {
  rows?: string[];
  soldiers: SoldierSpec[];
  enemies: EnemySpec[];
  seed?: number;
}): BattleState {
  const squad: SquadMember[] = opts.soldiers.map((s, i) => ({
    id: s.id ?? `s${i + 1}`,
    callsign: `S${i + 1}`,
    classId: s.classId,
    ...(s.weaponId ? { weaponId: s.weaponId } : {}),
    ...(s.rank !== undefined ? { rank: s.rank } : {}),
    ...(s.picks ? { picks: s.picks } : {}),
    ...(s.weaponMark !== undefined ? { weaponMark: s.weaponMark } : {}),
    ...(s.armorMark !== undefined ? { armorMark: s.armorMark } : {}),
    ...(s.attachments ? { attachments: s.attachments } : {}),
    ...(s.utility ? { utility: s.utility } : {}),
  }));
  const map: MapDef = {
    id: 'test',
    nameKey: 'map.m1_skirmish.name',
    width: 10,
    height: 10,
    rows: opts.rows ?? OPEN_ROWS,
    soldierSpawns: opts.soldiers.map((s) => s.pos),
    pods: opts.enemies.map((e, i) => ({
      id: `p${i + 1}`,
      units: [{ defId: e.defId, pos: e.pos }],
    })),
  };
  const state = createBattle({ seed: opts.seed ?? 1, map, squad });
  state.pods.forEach((p, i) => {
    p.active = opts.enemies[i]?.active ?? true;
    p.revealed = p.active;
  });
  opts.enemies.forEach((e, i) => {
    if (e.id) {
      const u = state.units.find((x) => x.id === `e${i + 1}`) as BattleUnit;
      state.pods[i]!.unitIds = [e.id];
      u.id = e.id;
    }
  });
  return state;
}

export function unit(state: BattleState, id: string): BattleUnit {
  const u = state.units.find((x) => x.id === id);
  if (!u) throw new Error(`no unit ${id}`);
  return u;
}

/** Apply or throw (tests expect legal actions). */
export function act(
  state: BattleState,
  action: Action,
): { state: BattleState; events: BattleEvent[] } {
  const r = applyAction(state, action);
  if (!r.ok) throw new Error(`illegal ${action.type}: ${r.error?.key}`);
  return { state: r.state, events: r.events };
}

export function eventsOfType<T extends BattleEvent['type']>(
  events: BattleEvent[],
  type: T,
): Extract<BattleEvent, { type: T }>[] {
  return events.filter((e): e is Extract<BattleEvent, { type: T }> => e.type === type);
}
