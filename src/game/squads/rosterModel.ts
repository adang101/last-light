/**
 * The Squads tab's roster (pure): one row per enlisted soldier with class, rank, XP to the next rank, HP, wound timer
 * and status, then an empty slot for each place left up to `ROSTER_MAX`. Nothing here changes the colony.
 */
import { groundWarOn } from '../../shared/ground/effects';
import { isCinder } from '../../shared/ground/rules';
import { ROSTER_MAX, RANK_XP } from '../../data/missions/balance';
import { ARMOR, CLASSES } from '../../data';
import { SOLDIER_BASE_HP } from '../../shared/battle';
import type {
  ColonyState,
  Colonist,
  Mission,
  MissionStatus,
  SoldierRecord,
} from '../../shared/colony';
import { fighting, isWounded, soldierStrength } from '../../shared/colony';
import { colonistName, onConvoy } from '../../shared/colony/colonists';
import type { ClassId, RankId } from '../../shared/types';
import { t } from '../../i18n';
import { placeLabel } from './squadText';
import { settlementName } from '../colony/placeText';
import { isLeader, isFatigued, isResting, pendingPicks } from '../../shared/soldiers';

export type SoldierStatus = 'ready' | 'wounded' | 'on_mission';

export interface SoldierRow {
  kind: 'soldier';
  id: string;
  name: string;
  classId: ClassId;
  rank: RankId;
  xp: number;
  /** XP still needed for the next rank; null at the top of the ladder a mission can reach (Captain). */
  xpToNext: number | null;
  nextRank: RankId | null;
  hp: number;
  maxHp: number;
  /** Minutes of wound left (0 when not wounded). */
  woundMinutes: number;
  status: SoldierStatus;
  /** The mission the soldier is out on, when there is one. */
  mission: {
    id: string;
    kind: Mission['kind'];
    callKind?: Mission['callKind'];
    hex: string;
    /** Where it is, in words (a feature or terrain and the way from the nearest settlement). */
    place: string;
    mode: Mission['mode'];
    status: MissionStatus;
  } | null;
  strength: number;
  kills: number;
  /** The settlement the soldier is stationed at (its name), or null. */
  station: string | null;
  /** A Cinder dropped to a defense and coming home: minutes until the shuttle brings them aboard (0 otherwise). */
  returnMinutes: number;
  /** M4b: minutes of fatigue and of respec rest left (0: none), open rank-up picks, a leader's rank, training. */
  fatigueMinutes: number;
  restMinutes: number;
  picks: number;
  leader: boolean;
  training: boolean;
  /** M4e (Act II): a finished Cinder, one on the Drop Bay's course, or neither (absent). */
  cinder?: 'cinder' | 'course';
  /** Away with the Long Convoy (M4g). */
  convoy?: boolean;
  /** Minutes of the Cinder course left (0 when not on it). */
  courseMinutes?: number;
}

export interface EmptySlot {
  kind: 'empty';
  index: number;
}

export type RosterEntry = SoldierRow | EmptySlot;

export interface RosterModel {
  entries: RosterEntry[];
  count: number;
  max: number;
  ready: number;
}

/** A soldier's most health: the battle's base plus the class's armor. */
export function soldierMaxHp(classId: ClassId): number {
  const cls = CLASSES.find((c) => c.id === classId);
  const armor = ARMOR.find((a) => a.id === cls?.armorId);
  return SOLDIER_BASE_HP + (armor?.hp ?? 0);
}

/** XP to the next rank and that rank (null at Captain). */
export function nextRankOf(xp: number): { rank: RankId; need: number } | null {
  for (const [rank, need] of RANK_XP) if (xp < need) return { rank, need: need - xp };
  return null;
}

export function soldierRow(state: ColonyState, c: Colonist, minute: number): SoldierRow | null {
  if (!c.soldier) return null;
  const r: SoldierRecord = fighting(c);
  const mission = r.missionId ? state.missions.find((m) => m.id === r.missionId) : undefined;
  const wounded = isWounded(r, minute);
  const maxHp = soldierMaxHp(r.classId);
  const next = nextRankOf(r.xp);
  return {
    kind: 'soldier',
    id: c.id,
    name: colonistName(c, t),
    classId: r.classId,
    rank: r.rank,
    xp: r.xp,
    xpToNext: next ? next.need : null,
    nextRank: next ? next.rank : null,
    // a wounded soldier fights at half health, rounded up (the battle's own rule)
    hp: wounded ? Math.max(1, Math.ceil(maxHp / 2)) : maxHp,
    maxHp,
    woundMinutes: wounded ? r.woundedUntil - minute : 0,
    status:
      mission || r.homeAt !== undefined || onConvoy(c)
        ? 'on_mission'
        : wounded
          ? 'wounded'
          : 'ready',
    ...(onConvoy(c) ? { convoy: true } : {}),
    returnMinutes: r.homeAt !== undefined ? Math.max(0, r.homeAt - minute) : 0,
    mission: mission
      ? {
          id: mission.id,
          kind: mission.kind,
          ...(mission.callKind ? { callKind: mission.callKind } : {}),
          hex: mission.hex,
          place: placeLabel(state, mission.hex),
          mode: mission.mode,
          status: mission.status,
        }
      : null,
    strength: soldierStrength(r, minute),
    kills: r.kills,
    station: r.stationedAt ? settlementName(r.stationedAt, state.eden.settlements) : null,
    fatigueMinutes: isFatigued(r, minute) ? (r.fatigueUntil ?? 0) - minute : 0,
    restMinutes: isResting(r, minute) ? (r.respecUntil ?? 0) - minute : 0,
    picks: pendingPicks(r).length,
    leader: isLeader(r),
    training: r.training === true,
    ...cinderOf(state, c, minute),
  };
}

/** The ground war's mark on a soldier's row: a Cinder, or on the course (nothing in Act I). */
function cinderOf(
  state: ColonyState,
  c: Colonist,
  minute: number,
): Pick<SoldierRow, 'cinder' | 'courseMinutes'> {
  if (!groundWarOn(state)) return {};
  if (isCinder(c)) return { cinder: 'cinder' };
  const until = c.soldier?.cinderUntil ?? 0;
  return until > minute ? { cinder: 'course', courseMinutes: until - minute } : {};
}

/** The soldiers on the roster, in the colony's order. */
export function rosterSoldiers(state: ColonyState, minute: number): SoldierRow[] {
  return state.colonists.flatMap((c) => {
    if (!c.soldier?.active) return [];
    const row = soldierRow(state, c, minute);
    return row ? [row] : [];
  });
}

export function rosterModel(state: ColonyState, minute: number): RosterModel {
  const soldiers = rosterSoldiers(state, minute);
  const entries: RosterEntry[] = [...soldiers];
  for (let i = soldiers.length; i < ROSTER_MAX; i++) entries.push({ kind: 'empty', index: i });
  return {
    entries,
    count: soldiers.length,
    max: ROSTER_MAX,
    ready: soldiers.filter((s) => s.status === 'ready').length,
  };
}

/** The roster row under a screen point; -1 on the header, the margins or the gap between two rows. */
export function rowIndexAt(
  list: { x: number; y: number; w: number; h: number },
  scroll: number,
  count: number,
  rowH: number,
  gap: number,
  sx: number,
  sy: number,
): number {
  if (sx < list.x || sx > list.x + list.w || sy < list.y || sy > list.y + list.h) return -1;
  const at = sy - list.y + scroll;
  const i = Math.floor(at / (rowH + gap));
  if (i < 0 || i >= count) return -1;
  return at % (rowH + gap) > rowH ? -1 : i;
}

/** The least the roster's window may be, in whole rows: below it the header above it scrolls with the rows. */
export const ROSTER_MIN_ROWS = 2;

/**
 * The roster's window on a short screen. `headerH` is what stands between the title and the rows (slots line, warning,
 * presets, timers); where it would leave less than `ROSTER_MIN_ROWS` rows, the window starts under the title and the
 * header is the first thing in it (`lead` px before the first row). A row is drawn only whole, so `page` is what a tap
 * can move without skipping one.
 */
export function rosterWindow(a: {
  /** Bottom of the title block. */
  fixedBottom: number;
  /** Where the roster must stop (above the event line). */
  bottom: number;
  headerH: number;
  rowH: number;
  gap: number;
}): { y: number; h: number; lead: number; page: number } {
  const min = a.rowH * ROSTER_MIN_ROWS + a.gap * (ROSTER_MIN_ROWS - 1);
  const compact = a.bottom - a.fixedBottom - a.headerH < min;
  const y = compact ? a.fixedBottom : a.fixedBottom + a.headerH;
  const h = Math.max(0, a.bottom - y);
  return { y, h, lead: compact ? a.headerH : 0, page: Math.max(1, h - a.rowH - a.gap) };
}
