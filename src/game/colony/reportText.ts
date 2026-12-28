/**
 * What the colony report says (M2e): durations, clock times and one line per timeline entry. Pure functions
 * of the report, the states it was built from and the string table, so they are tested without Phaser.
 */
import { craftName } from './colonyText';
import { MAX_OFFLINE_MINUTES } from '../../data/colony/balance';
import { getRoomDef } from '../../data/colony/rooms';
import { getImprovementDef } from '../../data/eden/improvements';
import { regionName } from '../../data/eden/regions';
import { t } from '../../i18n';
import { placeLabel, settlementName, settlementNameAt } from './placeText';
import { storyVars } from './storyText';
import { RESOURCE_IDS, STOCK_IDS } from '../../shared/colony';
import type {
  StockId,
  Colonist,
  ColonyState,
  ResourceId,
  Room,
  RoomTypeId,
  Settlement,
} from '../../shared/colony';
import type { ColonyReport, ReportEntry } from '../../shared/colony/report';
import { colonistName } from '../../shared/colony/colonists';
import { kindName } from '../squads/squadText';

const MS_PER_MINUTE = 60_000;
/** Strike lines name the colonists up to this many; beyond it they give a count. */
export const STRIKE_NAMES_MAX = 2;

/** "45m", "8h 12m", "3h", "2d 3h", "2d": the two largest units, zero units left out. */
export function formatDuration(totalMinutes: number): string {
  const m = Math.max(0, Math.round(totalMinutes));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const min = m % 60;
  if (d > 0) return h > 0 ? t('colony.report.dur_dh', { d, h }) : t('colony.report.dur_d', { d });
  if (h > 0)
    return min > 0 ? t('colony.report.dur_hm', { h, m: min }) : t('colony.report.dur_h', { h });
  return t('colony.report.dur_m', { m: min });
}

/** "+1h 20m": how long after the player left. */
export const formatAfter = (minutes: number): string =>
  t('colony.report.after', { duration: formatDuration(minutes) });

/** Local clock time of a server minute; `withDay` adds the short weekday (reports that span midnight). */
export function formatClock(
  minute: number,
  withDay = false,
  locale?: string,
  timeZone?: string,
): string {
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    ...(withDay ? { weekday: 'short' as const } : {}),
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(minute * MS_PER_MINUTE));
}

/** True when the report starts and ends on different local days. */
export function spansDays(report: ColonyReport, timeZone?: string): boolean {
  const day = (minute: number): string =>
    new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(minute * MS_PER_MINUTE));
  return day(report.fromMinute) !== day(report.toMinute);
}

/** "Alice" / "Alice and Bob" for one or two names; null beyond STRIKE_NAMES_MAX (the line gives a count). */
export function strikeNames(names: readonly string[]): string | null {
  if (names.length === 0 || names.length > STRIKE_NAMES_MAX) return null;
  return names.length === 1
    ? (names[0] as string)
    : t('colony.report.names_two', { a: names[0], b: names[1] });
}

/** What the lines look names up in: every state the report was built from (rooms and colonists can be gone). */
export interface ReportLookup {
  rooms: readonly Pick<Room, 'id' | 'type'>[];
  colonists: readonly Colonist[];
  /** Eden settlements in founding order (the first is the Landfall Base); absent: none known. */
  settlements?: readonly Pick<Settlement, 'id'>[];
  /** The map, to put a mission's hex in words; absent: the hex key is shown. */
  eden?: Pick<ColonyState['eden'], 'hexes' | 'settlements' | 'landing'>;
}

export function lookupFrom(...states: ColonyState[]): ReportLookup {
  return {
    rooms: states.flatMap((s) => s.rooms),
    colonists: states.flatMap((s) => s.colonists),
    settlements: states.flatMap((s) => s.eden.settlements),
    eden: states[states.length - 1]?.eden,
  };
}

export { settlementName };

export const roomTypeName = (type: RoomTypeId): string => t(getRoomDef(type).nameKey);

export interface ReportLine {
  /** Clock time it happened. */
  time: string;
  /** How long after leaving ("+1h 20m"). */
  after: string;
  text: string;
  /** A problem (shortage, hunger, strike): drawn in the warning colour. */
  warn: boolean;
}

/** A call's line (M4k): that it came, or how it ended and what that cost. */
function callEntry(
  e: Extract<ReportEntry, { kind: 'call' }>,
  withDay: boolean,
): { text: string; warn: boolean } {
  const call = t(`call.${e.archetype}.name`);
  if (e.what === 'opened' || e.what === 'lead') {
    return {
      text: t(`colony.report.call_${e.what}`, {
        call,
        until: formatClock(e.closesAt ?? e.minute, withDay),
      }),
      warn: false,
    };
  }
  if (e.what === 'won' || e.what === 'partial') {
    const line = t(`call.result.${e.what}`, { call });
    const people = e.colonists > 0 ? ` ${t('call.result.people', { count: e.colonists })}` : '';
    const lead = e.lead ? ` ${t('call.result.lead')}` : '';
    return { text: `${line}${people}${lead}`, warn: false };
  }
  // What it cost, at half strength when nobody was there to decide.
  const line = t(`call.result.${e.what}${e.away ? '_away' : ''}`, { call });
  return { text: `${line} ${t(`call.${e.archetype}.cost`)}`, warn: true };
}

/** The text of one timeline entry. `withDay` puts the weekday on the "until" times. */
export function entryText(
  e: ReportEntry,
  lookup: ReportLookup,
  withDay = false,
): { text: string; warn: boolean } {
  const until = (m: number | null): { still: boolean; time: string } => ({
    still: m === null,
    time: m === null ? '' : formatClock(m, withDay),
  });
  switch (e.kind) {
    case 'tray_full':
      return {
        text: t('colony.report.tray_full', { room: roomTypeName(e.roomType) }),
        warn: false,
      };
    case 'build_done':
      return {
        text: t('colony.report.build_done', { room: roomTypeName(e.roomType) }),
        warn: false,
      };
    case 'upgrade_done':
      return {
        text: t('colony.report.upgrade_done', { room: roomTypeName(e.roomType) }),
        warn: false,
      };
    case 'section_opened':
      return {
        text: t('colony.report.section_opened', { section: t(`ship.section.${e.section}`) }),
        warn: false,
      };
    case 'kindling_ready':
      return { text: t('colony.event.kindling_ready', { no: e.no }), warn: false };
    case 'escort_hit': {
      const what = e.lost ? (e.no === null ? 'escort_lost' : 'kindling_lost') : 'escort_damaged';
      const vars = { craft: craftName(e.no), no: e.no ?? 0 };
      return { text: t(`colony.event.${what}`, vars), warn: true };
    }
    case 'watch_stopped':
      return { text: t('colony.event.watch_stopped'), warn: false };
    case 'dig_done':
      return { text: t('colony.report.dig_done', { layer: e.layer }), warn: false };
    case 'cryo_gift':
      return { text: t('colony.report.cryo_gift', { amount: e.amount }), warn: false };
    case 'power_shortage': {
      const rooms = e.roomIds
        .map((id) => lookup.rooms.find((r) => r.id === id))
        .filter((r): r is Pick<Room, 'id' | 'type'> => Boolean(r))
        .map((r) => roomTypeName(r.type))
        .join(', ');
      const u = until(e.until);
      return {
        text: t(u.still ? 'colony.report.power_still' : 'colony.report.power_until', {
          rooms: rooms || '?',
          time: u.time,
        }),
        warn: true,
      };
    }
    case 'wake':
      return { text: t('colony.report.wake', { n: e.n }), warn: false };
    case 'restored':
      return {
        text: t('colony.report.restored', {
          place: lookup.eden ? placeLabel({ eden: lookup.eden }, e.hex) : e.hex,
        }),
        warn: false,
      };
    case 'vigil_silenced':
      return {
        text: t('colony.report.vigil_silenced', { region: t(regionName(e.region)) }),
        warn: false,
      };
    case 'link':
      return {
        text: t(e.formed ? 'colony.report.linked' : 'colony.report.unlinked', {
          a: settlementName(e.a, lookup.settlements),
          b: settlementName(e.b, lookup.settlements),
        }),
        warn: !e.formed,
      };
    case 'improve_done':
      return {
        text: t('colony.report.improve_done', {
          improvement: t(getImprovementDef(e.improvement).nameKey),
          settlement: settlementName(e.settlementId, lookup.settlements),
        }),
        warn: false,
      };
    case 'mission': {
      if (e.extracted) {
        return {
          text: t('colony.report.mission_extracted', {
            kind: kindName({ kind: e.missionKind, callKind: e.callKind }),
            place: lookup.eden ? placeLabel({ eden: lookup.eden }, e.hex) : e.hex,
          }),
          warn: false,
        };
      }
      const list = STOCK_IDS.filter((id) => (e.loot[id] ?? 0) > 0)
        .map((id) =>
          t('colony.report.made', { amount: e.loot[id], resource: t(`resource.${id}.name`) }),
        )
        .join(', ');
      return {
        text: t('colony.report.mission', {
          kind: kindName({ kind: e.missionKind, callKind: e.callKind }),
          place: lookup.eden ? placeLabel({ eden: lookup.eden }, e.hex) : e.hex,
          outcome: t(`mission.outcome.${e.outcome}`),
          injured: e.injured,
          dead: e.dead,
          loot: e.held
            ? t('colony.report.mission_held')
            : list
              ? t('colony.report.mission_loot', { list })
              : '',
        }).trim(),
        warn: e.dead > 0,
      };
    }
    case 'alert':
      return {
        text: t('colony.report.alert', { tier: t(`aegis.tier.${e.to}`), value: e.footprint }),
        warn: e.to > e.from,
      };
    case 'counterattack':
      return {
        text: t(`colony.report.counterattack_${e.result}`, {
          place: lookup.eden ? placeLabel({ eden: lookup.eden }, e.hex) : e.hex,
          injured: e.injured,
          dead: e.dead,
        }),
        warn: e.result === 'contested' || e.dead > 0,
      };
    case 'contest_ended':
      return {
        text: t(e.held ? 'colony.report.contest_held' : 'colony.report.contest_lost', {
          place: lookup.eden ? placeLabel({ eden: lookup.eden }, e.hex) : e.hex,
        }),
        warn: !e.held,
      };
    case 'settlement_lost':
      return {
        text: t('colony.report.settlement_lost', {
          settlement: settlementNameAt(e.ordinal),
          count: e.colonists,
        }),
        warn: true,
      };
    case 'intercepted':
      return {
        text: t(`colony.report.intercepted_${e.outcome}`, {
          amount: Math.round(e.cargoLost * 100),
          injured: e.injured,
          dead: e.dead,
        }),
        warn: e.outcome !== 'evaded',
      };
    case 'incident': {
      const u = until(e.until);
      const room = t(`room.${e.roomType}.name`);
      const kind = t(`incident.kind.${e.incidentKind}`);
      const key = e.wrecked
        ? 'colony.report.incident_wrecked'
        : u.still
          ? 'colony.report.incident_still'
          : 'colony.report.incident_until';
      return {
        text: t(key, { kind, room, time: u.time, sent: e.sent, injured: e.injured }),
        warn: e.wrecked || u.still,
      };
    }
    case 'lance':
      return {
        text: t(e.blocked ? 'colony.report.lance_blocked' : 'colony.report.lance_hit', {
          room: t(`room.${e.roomType}.name`),
        }),
        warn: !e.blocked,
      };
    case 'boarding':
      return {
        text:
          e.roomType === null
            ? t('colony.report.boarding_stopped')
            : t('colony.report.boarding', { room: t(`room.${e.roomType}.name`) }),
        warn: !e.stopped,
      };
    case 'covering':
      return {
        text: t('colony.report.covering', { time: formatClock(e.until) }),
        warn: false,
      };
    case 'fallen':
      return {
        text: t('colony.report.fallen', { name: `${t(e.givenKey)} ${t(e.familyKey)}` }),
        warn: true,
      };
    case 'room_repaired':
      return {
        text: t('colony.report.room_repaired', { room: t(`room.${e.roomType}.name`) }),
        warn: false,
      };
    case 'spike':
      // At the act's cap nothing more is added: say so instead of "Detection +0".
      if (Math.round(e.added * 10) / 10 === 0) {
        return {
          text: t('colony.report.spike_capped', { source: t(`signal.spike.${e.source}`) }),
          warn: false,
        };
      }
      return {
        text: t(e.doubled ? 'colony.report.spike_doubled' : 'colony.report.spike', {
          added: Math.round(e.added * 10) / 10,
          source: t(`signal.spike.${e.source}`),
        }),
        warn: false,
      };
    case 'sweep':
      return {
        text: t('colony.report.sweep', { until: formatClock(e.until, withDay) }),
        warn: true,
      };
    case 'riled':
      return {
        text: t('colony.report.riled', {
          region: t(regionName(e.region)),
          until: formatClock(e.until, withDay),
        }),
        warn: true,
      };
    case 'noticed':
      return { text: t('colony.report.noticed'), warn: true };
    case 'call':
      return callEntry(e, withDay);
    case 'research':
      return {
        text: t(
          e.breakthrough ? 'colony.report.research_breakthrough' : 'colony.report.research_done',
          { node: t(`research.node.${e.nodeId}.name`), detection: e.detection },
        ),
        warn: false,
      };
    case 'trust':
      return {
        text: t(e.to >= e.from ? 'colony.report.trust_up' : 'colony.report.trust_down', {
          who: t(`research.officer.${e.who}.name`),
          from: e.from,
          to: e.to,
        }),
        warn: e.to < e.from,
      };
    case 'story':
      return {
        text: t(`colony.report.story.${e.what}`, storyVars(e)),
        warn: e.what === 'hold_failed' || e.what === 'hale_wounded',
      };
    case 'shuttle_grounded':
      return { text: t('colony.report.shuttle_grounded'), warn: true };
    case 'shuttle_rebuilt':
      return { text: t('colony.report.shuttle_rebuilt'), warn: false };
    case 'eden_hungry': {
      const u = until(e.until);
      return {
        text: t(u.still ? 'colony.report.eden_hungry_still' : 'colony.report.eden_hungry_until', {
          settlement: settlementName(e.settlementId, lookup.settlements),
          time: u.time,
        }),
        warn: true,
      };
    }
    case 'hungry': {
      const u = until(e.until);
      return {
        text: t(u.still ? 'colony.report.hungry_still' : 'colony.report.hungry_until', {
          time: u.time,
        }),
        warn: true,
      };
    }
    case 'strike': {
      const u = until(e.until);
      const names = e.colonistIds.map((id) => {
        const c = lookup.colonists.find((x) => x.id === id);
        return c ? colonistName(c, t) : '?';
      });
      const listed = strikeNames(names);
      const key = listed
        ? u.still
          ? 'colony.report.strike_names_still'
          : 'colony.report.strike_names_until'
        : u.still
          ? 'colony.report.strike_count_still'
          : 'colony.report.strike_count_until';
      return {
        text: t(key, { names: listed ?? '', count: names.length, time: u.time }),
        warn: true,
      };
    }
  }
}

export interface ShuttleModel {
  /** "3 shuttle runs". */
  runs: string;
  delivered: { id: ResourceId; amount: number }[];
  /** "4 colonists down, 2 up"; null when nobody travelled. */
  people: string | null;
}

/** The shuttle block of the report, one line each: runs, what was shipped up, who travelled. */
export function shuttleLines(shuttle: ShuttleModel): string[] {
  const list = shuttle.delivered
    .map((d) => t('colony.report.made', { amount: d.amount, resource: t(`resource.${d.id}.name`) }))
    .join(', ');
  const lines = [
    shuttle.runs,
    list ? t('colony.report.shuttle_delivered', { list }) : t('colony.report.shuttle_nothing'),
  ];
  if (shuttle.people) lines.push(shuttle.people);
  return lines;
}

export interface ReportModel {
  /** "8h 12m". */
  away: string;
  /** Set when the colony waited at the 7 day cap. */
  capped: string | null;
  produced: { id: StockId; amount: number }[];
  eaten: number;
  /** What the shuttle did while away; null when it did not fly. */
  shuttle: ShuttleModel | null;
  morale: { before: number; after: number };
  /** "26 to 31" (Detection when the report began and ended, M4d); null in Act I, where nothing of the Signal shows. */
  detection: string | null;
  lines: ReportLine[];
}

export function reportModel(report: ColonyReport, lookup: ReportLookup): ReportModel {
  const withDay = spansDays(report);
  return {
    away: formatDuration(report.awayMinutes),
    capped: report.capped
      ? t('colony.report.capped', { days: Math.round(MAX_OFFLINE_MINUTES / 1440) })
      : null,
    produced: [
      ...RESOURCE_IDS.filter((id) => (report.produced[id] ?? 0) > 0).map((id) => ({
        id: id as StockId,
        amount: report.produced[id] as number,
      })),
      // Precursor salvage came in without a tray (Dig Sites, vaults, the turret, mission loot)
      ...(report.salvage > 0 ? [{ id: 'salvage' as StockId, amount: report.salvage }] : []),
    ],
    eaten: report.eaten,
    shuttle:
      report.shuttle.runs === 0
        ? null
        : {
            runs: t('colony.report.shuttle_runs', { count: report.shuttle.runs }),
            delivered: RESOURCE_IDS.filter((id) => (report.shuttle.delivered[id] ?? 0) > 0).map(
              (id) => ({ id, amount: report.shuttle.delivered[id] as number }),
            ),
            people:
              report.shuttle.down + report.shuttle.up === 0
                ? null
                : t('colony.report.shuttle_people', {
                    down: report.shuttle.down,
                    up: report.shuttle.up,
                  }),
          },
    morale: { before: report.moraleBefore, after: report.moraleAfter },
    detection: report.signal
      ? t('colony.report.detection_value', {
          before: Math.floor(report.signal.detectionBefore + 1e-9),
          after: Math.floor(report.signal.detectionAfter + 1e-9),
        })
      : null,
    lines: report.entries.map((e) => ({
      time: formatClock(e.minute, withDay),
      after: formatAfter(e.minute - report.fromMinute),
      ...entryText(e, lookup, withDay),
    })),
  };
}
