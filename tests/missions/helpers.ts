/** Shared helpers for the mission tests: a colony with a base, a roster and targets laid out by hand. */
import type { ClassId } from '../../src/shared/types';
import { simulate } from '../../src/shared/colony/sim';
import type {
  ColonyAction,
  ColonyEvent,
  ColonyState,
  Colonist,
  FeatureId,
  Mission,
  TerrainId,
} from '../../src/shared/colony/types';
import { hexKey } from '../../src/shared/eden/hex';
import { must, hexOf, setTerrain } from '../eden/helpers';
import { uniformColony } from '../colony/helpers';

export { must, hexOf, setTerrain };

/** The default squad: a mix with an Engineer (needed to capture) and a Medic. */
export const SQUAD_CLASSES: ClassId[] = ['rifleman', 'marksman', 'heavy', 'engineer', 'medic'];

/** A uniform colony with the Landfall Base founded and `classes.length` soldiers enlisted. Returns their ids. */
export function baseWithSquad(
  seed = 1,
  minute = 0,
  classes: readonly ClassId[] = SQUAD_CLASSES,
): { s: ColonyState; ids: string[]; base: string } {
  let s = must(uniformColony(seed, minute), { type: 'found', q: 0, r: 0 });
  const base = (s.eden.settlements[0] as { id: string }).id;
  const ids: string[] = [];
  for (const classId of classes) {
    const c = s.colonists.find((x) => !x.soldier && x.settlementId === null) as Colonist;
    s = must(s, { type: 'enlist', colonistId: c.id, classId });
    ids.push(c.id);
  }
  return { s, ids, base };
}

/** Lay a feature and terrain on a hex (revealed), as test setup. */
export function target(
  s: ColonyState,
  q: number,
  r: number,
  terrain: TerrainId,
  feature?: FeatureId,
): string {
  const key = hexKey(q, r);
  setTerrain(s, key, terrain);
  const h = hexOf(s, key);
  h.revealed = true;
  if (feature) h.feature = feature;
  return key;
}

export function launch(
  kind: 'scout' | 'gather' | 'capture' | 'assault',
  hex: string,
  soldierIds: string[],
  mode: 'auto' | 'manual' = 'auto',
  extra: Partial<Extract<ColonyAction, { type: 'launchMission' }>> = {},
): ColonyAction {
  return { type: 'launchMission', kind, hex, soldierIds, mode, ...extra };
}

export function mission(s: ColonyState, n = 0): Mission {
  const m = s.missions[n];
  if (!m) throw new Error(`no mission #${n}`);
  return m;
}

export function soldier(s: ColonyState, id: string) {
  const c = s.colonists.find((x) => x.id === id);
  if (!c?.soldier) throw new Error(`${id} is no soldier`);
  return c.soldier;
}

/** Simulate minute by minute, collecting events. */
export function stepTo(
  s: ColonyState,
  minute: number,
): { state: ColonyState; events: ColonyEvent[] } {
  let state = s;
  const events: ColonyEvent[] = [];
  while (state.minute < minute) {
    const r = simulate(state, state.minute + 1);
    state = r.state;
    events.push(...r.events);
  }
  return { state, events };
}

/** Where a colonist is, as the one-place rule counts it: exactly one of these holds. */
export function placeOf(s: ColonyState, c: Colonist): string[] {
  const places: string[] = [];
  const queued = s.eden.shuttle.down.includes(c.id);
  const onMission = (c.soldier?.missionId ?? null) !== null;
  if (c.settlementId !== null) places.push('eden');
  if (queued) places.push('queued');
  if (onMission) places.push('mission');
  if (c.settlementId === null && !queued && !onMission) places.push('aboard');
  return places;
}
