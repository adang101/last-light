/**
 * The Ship status sheet's words (pure, M4c): the defensive rooms and their readiness, the shield charges, boarding
 * craft, Covering fire, arming and the Pressure doors on the Defense tab; each Vigil's next pass on the Vigils tab; and
 * the Memorial Wall's list of the fallen. Every number comes from the shared read models in `src/shared/vault/view.ts`;
 * nothing here changes the state. The sheet is a list of tabs, so later slices (the Kindling log, M4j) add one to
 * `SHIP_TABS` and a case to `shipRows`.
 */
import { gesture } from '../ui/pointer';
import { getRoomDef } from '../../data/colony/rooms';
import { ARMORY_ARMS, CHAPEL_MORALE, POINT_DEFENSE_STOP } from '../../data/vault/balance';
import { regionName } from '../../data/eden/regions';
import { t } from '../../i18n';
import { canPerform } from '../../shared/colony';
import type { ColonyAction, ColonyState, Room, RoomTypeId } from '../../shared/colony';
import { DEFENSIVE_ROOMS, memorialWall, shipStatus } from '../../shared/vault/view';
import type { DefensiveRoomView, Readiness, VigilView } from '../../shared/vault/view';
import { colonyKeys, MEMORIAL_WALL, ROOM_PAD_TOP, ROOM_PAD_X } from './art';
import type { DefenseIcon } from './art';
import { roomName } from './colonyText';
import { formatClock } from './reportText';
import { roomRect } from './layout';
import { spanText } from '../squads/squadText';
import { kindlingLog } from '../../shared/kindlings/log';
import { flightRating } from '../../shared/kindlings/pilots';
import { fullName } from './colonyText';

/** The tabs of the Ship status sheet, left to right. `kindlings` is the Kindling log (M4j). */
export const SHIP_TABS = ['defense', 'vigils', 'kindlings'] as const;
export type ShipTab = (typeof SHIP_TABS)[number];

export const shipTabList = (): { id: ShipTab; labelKey: string }[] =>
  SHIP_TABS.map((id) => ({ id, labelKey: `ui.ship.tab.${id}` }));

/** What tapping a row does. */
export type ShipRowAction =
  | { kind: 'none' }
  /** Close the sheet and select the room (its sheet opens on the cutaway). */
  | { kind: 'room'; roomId: string }
  /** Run a colony action (the Pressure doors). */
  | { kind: 'dispatch'; action: ColonyAction }
  /** Open the Memorial Wall's list. */
  | { kind: 'memorial' }
  /** Open the list of crew to arm first. */
  | { kind: 'arm' }
  /** Close the sheet and show a hex on the war table (a Kindling's beacon fix or wreck). */
  | { kind: 'board'; hex: string }
  /** Close the sheet and open the recovery briefing on a Located wreck's hex. */
  | { kind: 'recover'; hex: string };

/** One row of the sheet as plain data (the UI turns it into a `PickRow`). */
export interface ShipRow {
  id: string;
  label: string;
  detail: string;
  tag?: string;
  tagWarn?: boolean;
  /** A texture key (a ship defense icon). */
  art?: string;
  dim?: boolean;
  action: ShipRowAction;
}

const icon = (id: DefenseIcon): string => colonyKeys.defenseIcon(id);

const ROOM_ICON: Partial<Record<RoomTypeId, DefenseIcon>> = {
  command_bunker: 'command_bunker',
  point_defense: 'point_defense',
  shield_array: 'shield_array',
  armory: 'armory',
  sensor_suite: 'sensor_suite',
  medbay: 'medbay',
  chapel: 'chapel',
};

/** The words for why a room does nothing (or "Ready"). */
export const readinessText = (r: Readiness): string => t(`ui.ship.ready.${r}`);

/** What a defensive room does for the ship, in a few words. */
function roleText(s: ColonyState, room: Room, view: DefensiveRoomView): string {
  switch (room.type) {
    case 'point_defense':
      return t('ui.ship.role.point_defense', {
        n: Math.round(POINT_DEFENSE_STOP[room.tier - 1]! * view.staffing),
      });
    case 'shield_array':
      return t('ui.ship.role.shield_array', { n: s.vault.shield.charges });
    case 'sensor_suite':
      return t('ui.ship.role.sensor_suite');
    case 'armory':
      return t('ui.ship.role.armory', { n: ARMORY_ARMS[room.tier - 1]! });
    case 'chapel':
      return t('ui.ship.role.chapel', { n: CHAPEL_MORALE[room.tier - 1]! });
    case 'medbay':
      return t('ui.ship.role.medbay');
    default:
      return t('ui.ship.role.command_bunker');
  }
}

/** Rooms a ship can still build for defense: unlocked by the story (or never gated) and none standing yet. */
function unbuilt(s: ColonyState, built: ReadonlySet<RoomTypeId>): RoomTypeId[] {
  return DEFENSIVE_ROOMS.filter((type) => {
    if (built.has(type)) return false;
    const def = getRoomDef(type);
    return def.gate === undefined || s.vault.unlocks.includes(def.gate);
  });
}

/** The Defense tab: rooms, shield, boardings, Covering fire, arming, the Pressure doors and the wall. */
export function defenseRows(s: ColonyState): ShipRow[] {
  const st = shipStatus(s);
  const rows: ShipRow[] = [];
  /** The Bridge, Medbay and Chapel follow the status rows: the first screen is the guns, the shield and the orders. */
  const support: ShipRow[] = [];
  const built = new Set<RoomTypeId>();
  for (const view of st.rooms) {
    built.add(view.type);
    const room = s.rooms.find((r) => r.id === view.roomId)!;
    const crewed = view.slots > 0 ? t('ui.ship.crew', { n: view.crew, max: view.slots }) : '';
    (SUPPORT_ROOMS.has(view.type) ? support : rows).push({
      id: `room:${view.roomId}`,
      label: roomName(room),
      detail: [t('ui.ship.tier', { tier: view.tier }), roleText(s, room, view), crewed]
        .filter(Boolean)
        .join(' \u00b7 '),
      tag: readinessText(view.readiness),
      tagWarn: view.readiness !== 'ready',
      art: icon(ROOM_ICON[view.type] ?? 'command_bunker'),
      action: { kind: 'room', roomId: view.roomId },
    });
  }
  for (const type of unbuilt(s, built)) {
    rows.push({
      id: `unbuilt:${type}`,
      label: roomName({ type }),
      detail: t('ui.ship.not_built'),
      tag: t('ui.ship.ready.missing'),
      tagWarn: true,
      art: icon(ROOM_ICON[type] ?? 'command_bunker'),
      dim: true,
      action: { kind: 'none' },
    });
  }
  const sh = st.shield;
  if (sh.built > 0 || sh.charges > 0) {
    rows.push({
      id: 'shield',
      label: t('ui.ship.shield'),
      detail:
        sh.minutesToNext === null
          ? sh.capacity === 0
            ? t('ui.ship.shield_idle')
            : t('ui.ship.shield_full')
          : t('ui.ship.shield_next', { span: spanText(sh.minutesToNext) }),
      tag: t('ui.ship.shield_value', { n: sh.charges, max: Math.max(sh.capacity, sh.charges) }),
      tagWarn: sh.charges === 0,
      art: icon('shield_array'),
      action: { kind: 'none' },
    });
  }
  const b = st.boardings;
  rows.push({
    id: 'boardings',
    label: t('ui.ship.boardings'),
    detail: !b.open
      ? t('ui.ship.boardings_closed')
      : b.active > 0
        ? t('ui.ship.boardings_active', { n: b.active })
        : t('ui.ship.boardings_open', { n: b.sharePercent, stop: Math.round(st.pointDefenseStop) }),
    ...(b.active > 0 ? { tag: t('ui.ship.boardings_tag', { n: b.active }), tagWarn: true } : {}),
    art: icon('boarders'),
    dim: !b.open,
    action: { kind: 'none' },
  });
  const cv = st.covering;
  const hasPd = s.rooms.some((r) => r.type === 'point_defense' && !r.construction);
  if (hasPd) {
    rows.push({
      id: 'covering',
      label: t('ui.ship.covering'),
      detail:
        cv.cooldownUntil !== null
          ? t('ui.ship.covering_cooling', { span: spanText(cv.cooldownUntil - s.minute) })
          : cv.ready
            ? t('ui.ship.covering_ready', { n: Math.abs(cv.chance) })
            : t('ui.ship.covering_needs'),
      tag: cv.chosen
        ? t('ui.ship.covering_chosen')
        : cv.cooldownUntil !== null
          ? t('ui.ship.covering_off')
          : cv.ready
            ? t('ui.ship.ready.ready')
            : t('ui.ship.ready.unstaffed'),
      tagWarn: !cv.ready && !cv.chosen,
      art: icon('covering'),
      action: { kind: 'none' },
    });
  }
  const hasArmory = st.rooms.some((r) => r.type === 'armory');
  if (hasArmory) {
    rows.push({
      id: 'arm',
      label: t('ui.ship.armed'),
      detail:
        st.armory.capacity === 0
          ? t('ui.ship.armed_nobody')
          : gesture('ui.ship.armed_detail', { cap: st.armory.capacity }),
      tag: t('ui.ship.armed_tag', { n: st.armory.armed }),
      tagWarn: st.armory.capacity === 0,
      art: icon('armed'),
      action: { kind: 'arm' },
    });
  }
  const d = st.pressureDoors;
  rows.push({
    id: 'pressure_doors',
    label: t('ui.vault.ship_upgrade.pressure_doors'),
    detail: d.owned
      ? t('ui.ship.doors_owned')
      : !d.unlocked
        ? t('ui.ship.doors_locked', { node: t('research.node.damage_control.name') })
        : gesture('ui.ship.doors_buy', { cost: d.cost }),
    tag: d.owned ? t('ui.ship.fitted') : t('ui.ship.cost_alloys', { cost: d.cost }),
    tagWarn: !d.owned && (!d.unlocked || s.resources.alloys < d.cost),
    art: icon('pressure_doors'),
    dim: d.owned || !d.unlocked,
    action: d.owned ? { kind: 'none' } : { kind: 'dispatch', action: UPGRADE_DOORS },
  });
  rows.push(...support);
  if (st.memorial.available || st.memorial.fallen > 0) {
    rows.push({
      id: 'memorial',
      label: t('ui.ship.memorial'),
      detail: st.memorial.available ? t('ui.ship.memorial_visit') : t('ui.ship.memorial_none'),
      tag: t('ui.ship.fallen_count', { n: st.memorial.fallen }),
      art: icon('fallen'),
      dim: !st.memorial.available,
      action: st.memorial.available ? { kind: 'memorial' } : { kind: 'none' },
    });
  }
  return rows;
}

const SUPPORT_ROOMS: ReadonlySet<RoomTypeId> = new Set(['command_bunker', 'medbay', 'chapel']);

export const UPGRADE_DOORS: ColonyAction = { type: 'upgradeShip', upgrade: 'pressure_doors' };

/** Whether the Pressure doors purchase would go through right now (the sheet shows the rules' own reason when not). */
export const doorsBlock = (s: ColonyState): string | null =>
  canPerform(s, UPGRADE_DOORS, s.minute).error ?? null;

/** "14:20 to 22:20": the 8-hour window a Vigil's next pass falls in. */
export function windowText(v: Pick<VigilView, 'windowStart' | 'windowEnd'>): string {
  return t('ui.ship.vigil_window', {
    from: formatClock(v.windowStart),
    to: formatClock(v.windowEnd),
  });
}

/** The Vigils tab: one row per Vigil with its region, next pass window, warning time and lance on its way. */
export function vigilRows(s: ColonyState): ShipRow[] {
  const st = shipStatus(s);
  if (st.vigils.length === 0) return [];
  return st.vigils.map((v): ShipRow => {
    const region = t(regionName(v.region));
    let detail: string;
    let tag: string | undefined;
    let tagWarn = false;
    if (!v.active) {
      detail = t('ui.ship.vigil_silenced');
      tag = t('ui.ship.vigil_silenced_tag');
    } else if (v.pending) {
      const room = s.rooms.find((r) => r.id === v.pending!.roomId);
      detail = t('ui.ship.vigil_lance', {
        room: room ? roomName(room) : '?',
        span: spanText(Math.max(1, v.pending.strikeAt - s.minute)),
      });
      tag = t('ui.ship.vigil_lance_tag');
      tagWarn = true;
    } else {
      detail =
        st.warningMinutes > 0
          ? t('ui.ship.vigil_next_warn', { window: windowText(v), n: st.warningMinutes })
          : t('ui.ship.vigil_next', { window: windowText(v) });
      if (v.overLanding) tag = t('ui.ship.vigil_landing');
    }
    return {
      id: `vigil:${v.id}`,
      label: t('ui.ship.vigil_label', { id: v.id, region }),
      detail,
      ...(tag ? { tag } : {}),
      tagWarn,
      art: icon('vigil'),
      dim: !v.active,
      action: { kind: 'none' },
    };
  });
}

/** The rows of a tab. */
export function shipRows(s: ColonyState, tab: ShipTab): ShipRow[] {
  switch (tab) {
    case 'vigils':
      return vigilRows(s);
    case 'kindlings':
      return kindlingRows(s);
    default:
      return defenseRows(s);
  }
}

// --- the Kindling log (M4j) ------------------------------------------------------------------------------------

/**
 * The Kindling log: a header "Home: n of 4,800 · officers m of 64" with the swarm study under it, the free wake, the
 * shuttle's pilot (stand them down) and the recovered pilots who can take the stick, then one line per Kindling: its
 * number, name and state. Empty until the wing has launched (a sandbox colony has none).
 */
export function kindlingRows(s: ColonyState): ShipRow[] {
  const log = kindlingLog(s);
  if (!log.shown) return [];
  const rows: ShipRow[] = [
    {
      id: 'kindling:home',
      label: t('ui.kindling.home', {
        n: log.home.toLocaleString('en-US'),
        of: log.of.toLocaleString('en-US'),
        officers: log.officersHome,
        officersOf: log.officersOf,
      }),
      detail: t('ui.kindling.swarm', { points: log.swarmPoints }),
      action: { kind: 'none' },
    },
  ];
  const wake: ColonyAction = { type: 'freeWake' };
  const can = canPerform(s, wake, s.minute);
  rows.push({
    id: 'kindling:wake',
    label: t('ui.kindling.wake'),
    detail:
      can.ok || log.freeWakes < 1 ? t('ui.kindling.wake_detail') : t(can.error ?? 'ui.ship.empty'),
    tag:
      log.freeWakes > 0
        ? t('ui.kindling.wake_tag', { n: log.freeWakes })
        : t('ui.kindling.wake_tag_none'),
    tagWarn: !can.ok,
    dim: !can.ok,
    action: { kind: 'dispatch', action: wake },
  });
  const stick = s.eden.shuttle.pilot ?? null;
  const at = stick === null ? undefined : s.colonists.find((c) => c.id === stick);
  if (at) {
    rows.push({
      id: 'kindling:pilot',
      label: t('ui.kindling.pilot_at', { name: fullName(at) }),
      detail: gesture('ui.kindling.pilot_at_detail', { rating: flightRating(at) }),
      tag: t('ui.kindling.pilot_tag'),
      action: { kind: 'dispatch', action: { type: 'assignPilot', colonistId: null } },
    });
  } else {
    rows.push({
      id: 'kindling:pilot',
      label: t('ui.kindling.pilot_none'),
      detail: t('ui.kindling.pilot_none_detail'),
      dim: true,
      action: { kind: 'none' },
    });
  }
  for (const c of s.colonists) {
    if (flightRating(c) <= 0 || c.id === stick) continue;
    const action: ColonyAction = { type: 'assignPilot', colonistId: c.id };
    const ok = canPerform(s, action, s.minute);
    rows.push({
      id: `kindling:pick:${c.id}`,
      label: t('ui.kindling.pilot_pick', { name: fullName(c) }),
      detail: ok.ok
        ? t('ui.kindling.pilot_pick_detail', { rating: flightRating(c) })
        : t(ok.error ?? 'ui.ship.empty'),
      tag: t('ui.kindling.pilot_tag'),
      tagWarn: !ok.ok,
      dim: !ok.ok,
      action: { kind: 'dispatch', action },
    });
  }
  for (const k of log.rows) {
    const status = t(`kindling.status.${k.status}`);
    const place = t(`kindling.place.${k.place}`);
    const detail =
      k.status === 'located' && k.load
        ? t('ui.kindling.row_detail_located', {
            status,
            place,
            load: t(`kindling.load.${k.load}`),
            days: k.daysLocated ?? 0,
          })
        : k.load
          ? t('ui.kindling.row_detail_load', { status, place, load: t(`kindling.load.${k.load}`) })
          : t('ui.kindling.row_detail', { status, place });
    const bad = k.status === 'lost' || k.status === 'taken' || k.status === 'missing';
    const pilot = k.pilot
      ? t(k.pilot.alive ? 'ui.kindling.row_pilot' : 'ui.kindling.row_pilot_lost', {
          name: t('ui.ship.fallen_name', {
            given: t(k.pilot.givenKey),
            family: t(k.pilot.familyKey),
          }),
        })
      : null;
    // Heard and Located wrecks are on the board: tapping the row shows them there (Located ones also launch a recovery).
    const spot = k.hex ?? k.fix;
    rows.push({
      id: `kindling:${k.id}`,
      label: t('ui.kindling.row', { no: String(k.no).padStart(2, '0'), name: t(k.nameKey) }),
      detail: pilot ? `${detail} · ${pilot}` : detail,
      ...(k.survivorsHome > 0
        ? { tag: t('ui.kindling.row_homecount', { n: k.survivorsHome }) }
        : spot !== null
          ? { tag: t('ui.kindling.show_board') }
          : {}),
      tagWarn: bad,
      dim: k.status === 'aboard' || k.status === 'recovered',
      action: spot !== null ? { kind: 'board', hex: spot } : { kind: 'none' },
    });
    // Act II's Go quiet (M4d): a located wreck's crew can keep silent, so it adds no Signature.
    if (k.canGoQuiet === true) {
      const quiet = k.quiet === true;
      rows.push({
        id: `kindling-quiet:${k.id}`,
        label: t('ui.kindling.quiet', { no: String(k.no).padStart(2, '0') }),
        detail: t(quiet ? 'ui.kindling.quiet_detail' : 'ui.kindling.quiet_detail_off'),
        tag: t(quiet ? 'ui.kindling.quiet_tag_on' : 'ui.kindling.quiet_tag_off'),
        art: colonyKeys.signalIcon('go_quiet'),
        dim: !quiet,
        action: { kind: 'dispatch', action: { type: 'goQuiet', kindlingId: k.id, on: !quiet } },
      });
    }
    if (k.canLaunch && k.hex !== null) {
      rows.push({
        id: `kindling-launch:${k.id}`,
        label: t('ui.kindling.launch', { no: String(k.no).padStart(2, '0') }),
        detail: t('ui.kindling.launch_detail'),
        tag: t('ui.kindling.launch_tag'),
        action: { kind: 'recover', hex: k.hex },
      });
    }
  }
  return rows;
}

// --- the Memorial Wall ---------------------------------------------------------------------------------------------

/** "12 Mar" style short date of a server minute (the local day). */
export function formatDate(minute: number, locale?: string, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(minute * 60_000));
}

/** The list of the fallen, newest first: name, role (their best skill), cause and date. Empty without a Chapel. */
export function memorialRows(s: Pick<ColonyState, 'vault' | 'rooms'>): ShipRow[] {
  const wall = memorialWall(s);
  if (!wall.available) return [];
  return wall.entries.map((e): ShipRow => ({
    id: `fallen:${e.id}`,
    label: t('ui.ship.fallen_name', { given: t(e.givenKey), family: t(e.familyKey) }),
    detail: [
      e.skill ? t(`skill.${e.skill}.name`) : t('ui.ship.fallen_crew'),
      t(`ui.ship.cause.${e.cause}`),
      formatDate(e.minute),
    ].join(' \u00b7 '),
    art: icon('fallen'),
    action: { kind: 'none' },
  }));
}

/** Is a world point on the Chapel's wall (the tap target of "visit the wall")? */
export function wallHit(
  room: Pick<Room, 'layer' | 'x' | 'cells' | 'type'>,
  wx: number,
  wy: number,
): boolean {
  if (room.type !== 'chapel') return false;
  const r = roomRect(room);
  const ox = r.x - ROOM_PAD_X;
  const oy = r.y - ROOM_PAD_TOP;
  return (
    wx >= ox + MEMORIAL_WALL.x &&
    wx < ox + MEMORIAL_WALL.x + MEMORIAL_WALL.w &&
    wy >= oy + MEMORIAL_WALL.y &&
    wy < oy + MEMORIAL_WALL.y + MEMORIAL_WALL.h
  );
}
