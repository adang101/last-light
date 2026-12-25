/**
 * Dev-only demo of the mission battle flow (`?missionBattle=demo`): a local colony with a base, four enlisted
 * soldiers and a manual Capture or Assault whose squad has reached the target, so the battle can be played from the
 * colony screen. The mission is opened on the colony's own timeline a while ago, so a battle that ends quickly can
 * still be reported (the server wants at least 5 minutes between opening and the report).
 */
import { MIN_BATTLE_MINUTES } from '../../data/missions/balance';
import { applyAction, createColony, serializeColony, simulate } from '../../shared/colony';
import type { ColonyAction, ColonyState, IntelLevel, MissionKind } from '../../shared/colony';
import { hexKey, parseHexKey } from '../../shared/eden/hex';
import type { ClassId } from '../../shared/types';
import { LocalBackend, type Backend } from '../../services/backend';
import { missionBattleKey } from './battleSave';

export const DEMO_SLOT = 2;
const DEMO_SEED = 4242;
/** How long ago (colony minutes) the demo colony was founded: long enough for the squad to land and fight. */
const HISTORY_MINUTES = 600;

export interface DemoOptions {
  kind: Extract<MissionKind, 'capture' | 'assault' | 'sabotage'>;
  /** A Sabotage's target: the Foundry or an Aegis pylon (the pylon when absent). */
  feature?: 'foundry' | 'pylon';
  intel: IntelLevel;
  nowMinute: number;
  /** The squad goes down as Cinders in drop pods (M4e). */
  drop?: boolean;
}

const SQUAD: ClassId[] = ['rifleman', 'marksman', 'engineer', 'medic'];

function must(s: ColonyState, a: ColonyAction): ColonyState {
  const r = applyAction(s, a, s.minute);
  if (!r.ok) throw new Error(`demo: ${a.type} refused: ${String(r.error)}`);
  return r.state;
}

/** The demo colony: base founded, squad enlisted, a manual mission arrived, its battle opened, all in the past. */
/** Act II with a Drop Bay on the hull ring and these soldiers through the Cinder course. */
function readyForDrops(s: ColonyState, ids: readonly string[]): void {
  s.aegis.act = 2;
  s.campaign.act = 2;
  s.vault.unlocks.push('drop_bay');
  s.rooms.push({
    id: 'demo_drop_bay',
    type: 'drop_bay',
    layer: 0,
    x: 8,
    cells: 2,
    tier: 1,
    tray: 0,
    powered: true,
  });
  for (const c of s.colonists) if (ids.includes(c.id) && c.soldier) c.soldier.cinder = true;
}

export function buildMissionDemo(o: DemoOptions): { state: ColonyState; missionId: string } {
  const start = o.nowMinute - HISTORY_MINUTES;
  let s = createColony(DEMO_SEED, start);
  const landing = parseHexKey(s.eden.landing) ?? { q: 0, r: 0 };
  s = must(s, { type: 'found', q: landing.q, r: landing.r });
  const free = s.colonists.filter((c) => !c.soldier && c.settlementId === null);
  for (const [i, classId] of SQUAD.entries()) {
    s = must(s, { type: 'enlist', colonistId: (free[i] as { id: string }).id, classId });
  }
  // The target: two hexes from the base, made a canyon with the structure the mission needs.
  const key = hexKey(landing.q + 2, landing.r);
  const hex = s.eden.hexes.find((h) => hexKey(h.q, h.r) === key);
  if (!hex) throw new Error('demo: no target hex');
  hex.terrain = 'canyon';
  hex.revealed = true;
  hex.feature =
    o.kind === 'capture' ? 'relay' : o.kind === 'sabotage' ? (o.feature ?? 'pylon') : 'stronghold';
  delete hex.improvement;
  const ids = s.colonists.filter((c) => c.soldier?.active).map((c) => c.id);
  if (o.drop) readyForDrops(s, ids);
  s = must(s, {
    type: 'launchMission',
    kind: o.kind,
    hex: key,
    soldierIds: ids,
    mode: 'manual',
    ...(o.drop ? { drop: true } : {}),
  });
  const m = s.missions[0];
  if (!m) throw new Error('demo: no mission');
  // Time passes until the squad is at the target; then the battle is opened, and the colony runs on.
  while (s.minute < m.arriveAt) s = simulate(s, s.minute + 1).state;
  if (s.missions[0]?.status !== 'awaiting_battle') throw new Error('demo: no contact');
  s = must(s, { type: 'openBattle', missionId: m.id });
  // Intel on the hex when the battle opened (the mission recorded the level at arrival).
  const mission = s.missions[0];
  if (mission) mission.intel = o.intel;
  if (o.intel === 'full') s.intel[key] = s.minute;
  else if (o.intel === 'partial') s.intel[key] = s.minute - 3000;
  else delete s.intel[key];
  s = simulate(s, Math.min(o.nowMinute, s.minute + MIN_BATTLE_MINUTES + 5)).state;
  return { state: s, missionId: m.id };
}

/**
 * Write a fresh demo colony into the demo slot of the local backend; returns the mission to fight. The demo
 * overwrites a whole colony slot, so it only ever runs on a `LocalBackend`: on any other it shows a dev notice and
 * changes nothing (returns null).
 */
export async function seedMissionDemo(
  backend: Backend,
  search: string,
  nowMs: number = Date.now(),
): Promise<string | null> {
  if (!(backend instanceof LocalBackend)) {
    console.warn(
      '[dev] ?missionBattle needs the local backend: add ?backend=local. Nothing was seeded.',
    );
    return null;
  }
  const q = new URLSearchParams(search);
  const kindParam = q.get('missionKind');
  const kind =
    kindParam === 'assault' || kindParam === 'sabotage' ? kindParam : ('capture' as const);
  const feature = q.get('missionFeature') === 'foundry' ? 'foundry' : 'pylon';
  const intelParam = q.get('intel');
  const intel: IntelLevel = intelParam === 'none' || intelParam === 'partial' ? intelParam : 'full';
  const { state, missionId } = buildMissionDemo({
    kind,
    feature,
    intel,
    drop: q.get('missionDrop') === '1',
    nowMinute: Math.floor(nowMs / 60_000),
  });
  await backend.writeSave(DEMO_SLOT, {
    colony: serializeColony(state),
    colonyMinute: state.minute,
    colonySeq: 0,
  });
  await backend.clearBattle(missionBattleKey(DEMO_SLOT, missionId));
  await backend.clearBattle(String(DEMO_SLOT));
  try {
    localStorage.removeItem(`lastlight.battleReport.${DEMO_SLOT}`);
    localStorage.removeItem(`lastlight.colonysync.${DEMO_SLOT}.outbox`);
    localStorage.removeItem(`lastlight.colonysync.${DEMO_SLOT}.cache`);
  } catch {
    /* storage may be unavailable */
  }
  return missionId;
}
