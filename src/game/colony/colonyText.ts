/**
 * What the colony view says: the detail rows of a room and of a colonist, the top bar numbers and the event
 * lines. Pure functions of the colony state and the string table, so they are tested without Phaser.
 */
import { isSmallCraft } from '../../shared/hangar/rules';
import { getGear } from '../../data/gear/items';
import { TRAY_HOURS } from '../../data/colony/balance';
import { getRoomDef, slotsOf, pricedCells } from '../../data/colony/rooms';
import {
  MORALE_BED,
  MORALE_FED,
  MORALE_HUNGRY,
  MORALE_MAX,
  MORALE_NO_BED,
  MORALE_TARGET_BASE,
} from '../../data/colony/balance';
import { TRAITS } from '../../data/colony/traits';
import { getImprovementDef } from '../../data/eden/improvements';
import { regionName } from '../../data/eden/regions';
import { t } from '../../i18n';
import {
  RESOURCE_IDS,
  SKILL_IDS,
  bedCount,
  buildRuntime,
  fullRatePerHour,
  isStriking,
  powerStatus,
  storageCap,
  workerContribution,
} from '../../shared/colony';
import { onConvoy, colonistName } from '../../shared/colony/colonists';
import { isWrecked } from '../../shared/vault/rooms';
import { repairMinutes } from '../../shared/vault/actions';
import { powerDraw, trayResource } from '../../shared/colony/core';
import { edenBedHolders } from '../../shared/eden/rules';
import { alertChipModel } from '../aegis/alertText';
import { signalChipModel } from '../signal/signalText';
import type { SignalChipModel } from '../signal/signalText';
import type { AlertChipModel } from '../aegis/alertText';
import { colonyKeys } from './art';
import { placeLabel, settlementNameAt } from './placeText';
import { spanText, kindName } from '../squads/squadText';
import { settlementName } from './reportText';
import { storyVars } from './storyText';
import type {
  Colonist,
  ColonyEvent,
  ColonyState,
  ResourceId,
  Room,
  StockId,
} from '../../shared/colony';
import { BUILD_MINUTES_BY_CELLS, TIER3_MINUTES, UPGRADE_MINUTES } from '../../data/colony/balance';
import { REPAIR_MINUTES } from '../../data/vault/balance';

export type RowKind = 'title' | 'sub' | 'head' | 'text' | 'dim' | 'kv' | 'bar' | 'warn' | 'card';

/**
 * A picture from Eden's art (a texture key): a `card` row is the picture alone, full width; on any other row it is
 * a small icon at the left, with the words indented beside it. `dim` draws it faded, `lock` puts the padlock on it.
 */
export interface RowArt {
  key: string;
  dim?: boolean;
  lock?: boolean;
  /** A `card` picture's own nominal size (a call's illustration is wider than the story's cards). */
  w?: number;
  h?: number;
  /** A `card` picture that heads its sheet (the store's): it starts under the Close button, the title below it. */
  banner?: boolean;
  /** A speaker's portrait: drawn 64 x 72 at the left instead of the 32 px icon (story cards). */
  large?: boolean;
}

/** One line of the detail panel. `kv` has a left label and a right value; `bar` a fill fraction. */
export interface Row {
  kind: RowKind;
  text: string;
  value?: string;
  frac?: number;
  /** A `bar`'s colour band: good (green), mid (amber, the default) or bad (red). */
  tone?: 'good' | 'mid' | 'bad';
  art?: RowArt;
  /** Read before anything is pressed: it stands with the title, above buttons laid out first. */
  top?: boolean;
}

export const fullName = (c: Colonist): string => colonistName(c, t);
export const roomName = (room: Pick<Room, 'type'>): string => t(getRoomDef(room.type).nameKey);
export const resourceName = (id: StockId): string => t(`resource.${id}.name`);

/** Whole-number display of a stock value. */
export const whole = (n: number): number => Math.floor(n + 1e-9);

/** Minutes a construction takes in total, for the progress bar. */
export function constructionTotal(room: Room, state?: Pick<ColonyState, 'research'>): number {
  // the tier only goes up on completion, so a tier 2 room under upgrade is on its way to tier 3 (8 hours)
  if (room.construction?.kind === 'upgrade')
    return room.tier >= 2 ? TIER3_MINUTES : UPGRADE_MINUTES;
  if (room.construction?.kind === 'repair') return state ? repairMinutes(state) : REPAIR_MINUTES;
  return BUILD_MINUTES_BY_CELLS[
    Math.min(3, Math.max(1, pricedCells(getRoomDef(room.type), room.cells))) - 1
  ] as number;
}

/** 0..1 progress of a room's construction, 1 when there is none. */
export function constructionProgress(room: Room, state?: Pick<ColonyState, 'research'>): number {
  const con = room.construction;
  if (!con) return 1;
  return Math.min(1, Math.max(0, 1 - con.remaining / constructionTotal(room, state)));
}

export interface TopBarModel {
  stock: { id: ResourceId; amount: number; cap: number }[];
  /** `dock`: the slip before dock power drops, when the Ember draws from the yard. */
  power: { supply: number; demand: number; short: boolean; dock?: boolean };
  colonists: number;
  beds: number;
  hungry: boolean;
  /** The Aegis Alert chip (M3d). Null until the opening is in orbit: at Steadfast nobody has heard of the Aegis. */
  alert: AlertChipModel | null;
  /** Precursor salvage (M4a): its chip shows once research is open or any is aboard. */
  salvage: SalvageChipModel;
  /** The Signal's meter (M4d): Signature with Detection under it. Null in Act I, where nothing of it shows. */
  signal: SignalChipModel | null;
  /** The same chip with its short label, for the phone-width bar. */
  signalCompact: SignalChipModel | null;
}

export interface SalvageChipModel {
  shown: boolean;
  amount: number;
  cap: number;
  /** The `bar` stock icon's texture key. */
  iconKey: string;
}

/** The salvage chip: the stock with its cap, shown once the story opens research or any salvage is aboard. */
export function salvageChip(state: ColonyState): SalvageChipModel {
  const amount = whole(state.resources.salvage);
  const open = state.campaign.mode !== 'story' || state.campaign.unlocks.includes('research');
  return {
    shown: open || amount > 0,
    amount,
    cap: storageCap(state.rooms, 'salvage'),
    iconKey: colonyKeys.stock('salvage', 'bar'),
  };
}

const heardOfTheAegis = ({ campaign }: ColonyState): boolean =>
  !campaign.opening || campaign.opening.step === 'orbit';

export function topBarModel(state: ColonyState): TopBarModel {
  const power = powerStatus(state);
  // the slip before the dock's power drops: the ship has no reactor, and draws from the yard
  const dock = state.campaign.opening?.step === 'slip' && state.campaign.opening.stage === 0;
  return {
    stock: RESOURCE_IDS.map((id) => ({
      id,
      amount: whole(state.resources[id]),
      cap: storageCap(state.rooms, id),
    })),
    power: {
      supply: whole(dock ? power.demand : power.supply),
      demand: whole(power.demand),
      // Short when anything had to be shut down, or demand still passes supply.
      short: !dock && (power.shutdown.length > 0 || power.demand > power.supply),
      ...(dock ? { dock } : {}),
    },
    colonists: state.colonists.filter((c) => c.settlementId === null).length, // those aboard
    beds: bedCount(state.rooms),
    hungry: state.hungry,
    alert: heardOfTheAegis(state) ? alertChipModel(state) : null,
    salvage: salvageChip(state),
    signal: signalChipModel(state),
    signalCompact: signalChipModel(state, true),
  };
}

const oneDecimal = (n: number): string => (Math.round(n * 10) / 10).toString();

/** Detail rows for a room, or null when it no longer exists. */
export function roomRows(state: ColonyState, roomId: string): Row[] | null {
  const room = state.rooms.find((r) => r.id === roomId);
  if (!room) return null;
  const rt = buildRuntime(state).find((r) => r.room.id === roomId)!;
  const def = rt.def;
  const rows: Row[] = [
    { kind: 'title', text: t(def.nameKey) },
    { kind: 'sub', text: t('ui.colony.room_sub', { tier: room.tier, cells: room.cells }) },
    { kind: 'dim', text: t(def.descKey) },
  ];

  const con = room.construction;
  if (con?.kind === 'repair') {
    // the repair's bar and words are the incident rows' (a Wrecked room under repair); only the builder is named here
    const builder = state.colonists.find((c) => c.id === con.builderId);
    if (builder) rows.push({ kind: 'kv', text: t('ui.colony.builder'), value: fullName(builder) });
  } else if (con) {
    rows.push({
      kind: 'head',
      text: t(con.kind === 'upgrade' ? 'ui.colony.state_upgrading' : 'ui.colony.state_building'),
    });
    const progress = constructionProgress(room, state);
    rows.push({ kind: 'bar', text: '', frac: progress });
    rows.push({
      kind: 'text',
      text: t('ui.colony.progress', {
        percent: Math.floor(progress * 100),
        minutes: Math.ceil(con.remaining),
      }),
    });
    const builder = state.colonists.find((c) => c.id === con.builderId);
    if (builder) rows.push({ kind: 'kv', text: t('ui.colony.builder'), value: fullName(builder) });
  }

  // Power
  let power: string;
  let off = false;
  if (def.produces?.resource === 'power') {
    power = t('ui.colony.power_supplying', { amount: whole(fullRatePerHour(rt)) });
  } else if (room.down) {
    // struck or Wrecked: offline whatever the grid says
    power = t(isWrecked(room) ? 'ui.colony.power_wrecked' : 'ui.colony.power_struck');
    off = true;
  } else if (!room.powered) {
    power = t('ui.colony.power_off');
    off = true;
  } else {
    const draw = powerDraw(room, def);
    power =
      draw > 0 ? t('ui.colony.power_running', { amount: draw }) : t('ui.colony.power_running_free');
  }
  rows.push({ kind: off ? 'warn' : 'kv', text: t('ui.colony.power_state'), value: power });
  if (off)
    rows[rows.length - 1] = { kind: 'warn', text: `${t('ui.colony.power_state')}: ${power}` };

  // Output
  if (!con || con.kind === 'upgrade') {
    const resource = trayResource(def);
    if (resource) {
      const perHour = room.powered ? fullRatePerHour(rt) : 0;
      rows.push({
        kind: 'kv',
        text: t('ui.colony.output'),
        value: t('ui.colony.output_value', {
          amount: oneDecimal(perHour),
          resource: resourceName(resource),
        }),
      });
      // the cap of a room that is down is what it would hold when running
      const cap = fullRatePerHour({ ...rt, room: { ...rt.room, down: false } }) * TRAY_HOURS;
      rows.push({
        kind: 'kv',
        text: t('ui.colony.tray'),
        value: t('ui.colony.tray_value', {
          amount: whole(room.tray),
          cap: whole(cap),
          resource: resourceName(resource),
        }),
      });
    } else if (def.bedsPerCell) {
      rows.push({
        kind: 'kv',
        text: t('ui.colony.beds'),
        value: String(def.bedsPerCell[room.tier - 1]! * room.cells),
      });
    } else if (def.storagePerCell) {
      rows.push({
        kind: 'kv',
        text: t('ui.colony.storage'),
        value: t('ui.colony.storage_value', {
          amount: def.storagePerCell[room.tier - 1]! * room.cells,
        }),
      });
    } else if (def.moraleBonus) {
      rows.push({
        kind: 'kv',
        text: t('ui.colony.morale_bonus'),
        value: t(
          // a room with no posts (the Rec Deck) gives its bonus without crew
          slotsOf(def, room.cells) > 0
            ? 'ui.colony.morale_bonus_value'
            : 'ui.colony.morale_bonus_uncrewed',
          { amount: def.moraleBonus[room.tier - 1]! },
        ),
      });
    }
  }

  // Workers
  const cap = slotsOf(def, room.cells);
  if (cap > 0) {
    rows.push({
      kind: 'head',
      text: t('ui.colony.workers', { count: rt.workers.length, cap }),
    });
    if (rt.workers.length === 0) rows.push({ kind: 'dim', text: t('ui.colony.workers_none') });
    rt.workers.forEach((w, i) => {
      const skill = def.skill!;
      rows.push({
        kind: 'kv',
        text: isStriking(w) ? `${fullName(w)} · ${t('ui.colony.worker_strike')}` : fullName(w),
        value: t('ui.colony.worker_fit', {
          skill: t(`skill.${skill}.name`),
          level: w.skills[skill],
          fit: oneDecimal(rt.contrib[i] as number),
        }),
      });
    });
  }
  return rows;
}

/** The job line of a colonist. */
/** Minutes a colonist is still off the crew lists after a crash (0 when fit). */
export const injuredLeft = (c: Pick<Colonist, 'injuredUntil'>, minute: number): number =>
  Math.max(0, (c.injuredUntil ?? 0) - minute);

export function jobText(state: ColonyState, c: Colonist): string {
  const room = c.roomId ? state.rooms.find((r) => r.id === c.roomId) : undefined;
  if (c.settlementId !== null) {
    return t('ui.colony.job_on_eden', {
      settlement: settlementName(c.settlementId, state.eden.settlements),
    });
  }
  if (onConvoy(c)) return t('ui.act2.job_convoy');
  if (state.eden.shuttle.down.includes(c.id)) return t('ui.colony.job_shuttle');
  const hurt = injuredLeft(c, state.minute);
  if (hurt > 0) return t('ui.colony.job_injured', { span: spanText(hurt) });
  if (isStriking(c)) return t('ui.colony.job_strike');
  if (!room) return t('ui.colony.job_idle');
  return t(c.building ? 'ui.colony.job_building' : 'ui.colony.job_working', {
    room: roomName(room),
  });
}

export interface MoraleWhy {
  /** Where morale is heading (0..100). */
  target: number;
  /** Each part of the target, as a string key and a signed amount ("Fed +10"). */
  parts: { key: string; amount: number }[];
}

/** The colony's morale target for one colonist and why (mirrors the simulation's step 5). */
export function moraleWhy(state: ColonyState, colonistId: string): MoraleWhy | null {
  const idx = state.colonists.findIndex((c) => c.id === colonistId);
  if (idx < 0) return null;
  const colonist = state.colonists[idx] as Colonist;
  if (colonist.settlementId !== null) {
    // On Eden: the settlement's hunger and housing; the ship's Mess Hall and beds do not reach.
    const home = state.eden.settlements.find((x) => x.id === colonist.settlementId);
    const crowded = !edenBedHolders(state).has(colonist.id);
    const parts = [
      { key: 'ui.colony.people.why_base', amount: MORALE_TARGET_BASE },
      home?.hungry
        ? { key: 'ui.colony.people.why_hungry', amount: MORALE_HUNGRY }
        : { key: 'ui.colony.people.why_fed', amount: MORALE_FED },
      crowded
        ? { key: 'ui.colony.people.why_no_bed', amount: MORALE_NO_BED }
        : { key: 'ui.colony.people.why_bed', amount: MORALE_BED },
    ];
    const sum = parts.reduce((n, p) => n + p.amount, 0);
    return { target: Math.min(MORALE_MAX, Math.max(0, sum)), parts };
  }
  let mess = 0;
  let rec = 0; // the Rec Deck counts on top of the Mess Hall (M4f)
  for (const rt of buildRuntime(state)) {
    const bonus = rt.def.moraleBonus;
    if (!bonus || rt.room.construction || !rt.room.powered) continue;
    const active = rt.workers.filter((w) => !isStriking(w)).length;
    if (active * 2 >= slotsOf(rt.def, rt.room.cells)) {
      const gain = bonus[rt.room.tier - 1] as number;
      if (rt.def.id === 'rec_deck') rec = Math.max(rec, gain);
      else mess = Math.max(mess, gain);
    }
  }
  const shipSeat = state.colonists.slice(0, idx).filter((c) => c.settlementId === null).length;
  const bed = shipSeat < bedCount(state.rooms);
  const parts = [
    { key: 'ui.colony.people.why_base', amount: MORALE_TARGET_BASE },
    state.hungry
      ? { key: 'ui.colony.people.why_hungry', amount: MORALE_HUNGRY }
      : { key: 'ui.colony.people.why_fed', amount: MORALE_FED },
    bed
      ? { key: 'ui.colony.people.why_bed', amount: MORALE_BED }
      : { key: 'ui.colony.people.why_no_bed', amount: MORALE_NO_BED },
  ];
  if (mess > 0) parts.push({ key: 'ui.colony.people.why_mess', amount: mess });
  if (rec > 0) parts.push({ key: 'ui.colony.people.why_rec', amount: rec });
  const sum = parts.reduce((n, p) => n + p.amount, 0);
  return { target: Math.min(MORALE_MAX, Math.max(0, sum)), parts };
}

/** Read-only sheet rows for a colonist, or null when they no longer exist. */
export function colonistRows(state: ColonyState, colonistId: string): Row[] | null {
  const c = state.colonists.find((x) => x.id === colonistId);
  if (!c) return null;
  const room = c.roomId ? state.rooms.find((r) => r.id === c.roomId) : undefined;
  const hereSkill = room && !c.building ? getRoomDef(room.type).skill : undefined;
  const why = moraleWhy(state, c.id)!;
  const rows: Row[] = [
    { kind: 'title', text: fullName(c) },
    { kind: 'kv', text: t('ui.colony.age'), value: String(c.age) },
    { kind: 'kv', text: t('ui.colony.job'), value: jobText(state, c) },
    ...(injuredLeft(c, state.minute) > 0
      ? ([
          {
            kind: 'warn',
            text: t('ui.colony.injured', { span: spanText(injuredLeft(c, state.minute)) }),
          },
        ] as Row[])
      : []),
    {
      kind: 'kv',
      text: t('ui.colony.morale'),
      value: t('ui.colony.morale_value', { value: Math.round(c.morale) }),
    },
    { kind: 'bar', text: '', frac: c.morale / 100 },
    {
      kind: isStriking(c) ? 'warn' : 'dim',
      text: t(isStriking(c) ? 'ui.colony.people.morale_strike' : 'ui.colony.people.morale_why', {
        target: Math.round(why.target),
        why: why.parts.map((p) => t(p.key, { amount: signed(p.amount) })).join(' · '),
      }),
    },
  ];
  if (c.locked) rows.push({ kind: 'dim', text: t('ui.colony.locked') });
  rows.push({ kind: 'head', text: t('ui.colony.traits') });
  for (const id of c.traits) {
    const def = TRAITS.find((x) => x.id === id);
    if (!def) continue;
    rows.push({ kind: 'text', text: t(def.nameKey) });
    rows.push({ kind: 'dim', text: t(def.descKey) });
  }
  rows.push({ kind: 'head', text: t('ui.colony.skills') });
  for (const id of SKILL_IDS) {
    rows.push({
      kind: 'kv',
      text: t(`skill.${id}.name`),
      value:
        id === hereSkill
          ? t('ui.colony.people.skill_here', { level: c.skills[id] })
          : String(c.skills[id]),
    });
  }
  return rows;
}

const signed = (n: number): string => (n >= 0 ? `+${n}` : `\u2212${Math.abs(n)}`);

const missionPlace = (state: ColonyState, id: string): string => {
  const hex =
    state.missions.find((m) => m.id === id)?.hex ??
    state.aegis.attacks.find((a) => a.id === id)?.hex;
  return hex ? placeLabel(state, hex) : '?';
};

/** What a message calls an escort: K-01, or a Flint. */
export const craftName = (no: number | null | undefined): string =>
  no == null ? t('ui.hangar.a_flint') : `K-0${no}`;

/** One line for a colony event (the report in M2e is built from the same events). */
export function eventText(e: ColonyEvent, state: ColonyState): string {
  const room = (id: string): string => {
    const r = state.rooms.find((x) => x.id === id);
    return r ? roomName(r) : '?';
  };
  const colonist = (id: string): string => {
    const c = state.colonists.find((x) => x.id === id);
    return c ? fullName(c) : '?';
  };
  switch (e.type) {
    case 'tray_full':
      return t('colony.event.tray_full', { room: room(e.roomId) });
    case 'build_done':
      return t('colony.event.build_done', { room: room(e.roomId) });
    case 'upgrade_done':
      return t('colony.event.upgrade_done', { room: room(e.roomId) });
    case 'section_opened':
      return t('colony.event.section_opened', { section: t(`ship.section.${e.section}`) });
    case 'dig_done':
      return t('colony.event.dig_done', { layer: e.layer });
    case 'power_shortage':
      return t('colony.event.power_shortage', { rooms: e.roomIds.map(room).join(', ') });
    case 'power_restored':
      return t('colony.event.power_restored');
    case 'hungry':
      return t('colony.event.hungry');
    case 'fed':
      return t('colony.event.fed');
    case 'strike':
      return t('colony.event.strike', { name: colonist(e.colonistId) });
    case 'strike_end':
      return t('colony.event.strike_end', { name: colonist(e.colonistId) });
    case 'cryo_gift':
      return t('colony.event.cryo_gift', { amount: e.amount });
    case 'eden_hungry':
      return t('colony.event.eden_hungry', {
        settlement: settlementName(e.settlementId, state.eden.settlements),
      });
    case 'eden_fed':
      return t('colony.event.eden_fed', {
        settlement: settlementName(e.settlementId, state.eden.settlements),
      });
    case 'improve_done':
      return t('colony.event.improve_done', {
        improvement: t(getImprovementDef(e.improvement).nameKey),
        settlement: settlementName(e.settlementId, state.eden.settlements),
      });
    case 'shuttle_run':
      return t('colony.event.shuttle_run', {
        down: e.down.length,
        up: e.up.length,
        list:
          RESOURCE_IDS.filter((id) => e.delivered[id] > 0)
            .map((id) =>
              t('colony.report.made', { amount: e.delivered[id], resource: resourceName(id) }),
            )
            .join(', ') || t('colony.event.shuttle_empty'),
      });
    case 'mission_launched':
      return t('colony.event.mission_launched', {
        kind: kindName(e),
        place: placeLabel(state, e.hex),
      });
    case 'mission_contact':
      return t('colony.event.mission_contact', { place: missionPlace(state, e.missionId) });
    case 'mission_resolved':
      if (e.extracted) {
        return t('colony.event.mission_extracted', {
          kind: kindName(e),
          place: placeLabel(state, e.hex),
        });
      }
      return t('colony.event.mission_resolved', {
        kind: kindName(e),
        place: placeLabel(state, e.hex),
        outcome: t(`mission.outcome.${e.outcome}`),
        injured: e.injured.length,
        dead: e.dead.length,
      });
    case 'mission_returned':
      if (e.extracted) return t('colony.event.mission_returned_extracted');
      return t('colony.event.mission_returned', {
        xp: e.xp,
        list:
          RESOURCE_IDS.filter((id) => (e.loot[id] ?? 0) > 0)
            .map((id) =>
              t('colony.report.made', { amount: e.loot[id], resource: resourceName(id) }),
            )
            .join(', ') || t('colony.event.shuttle_empty'),
      });
    case 'alert_changed':
      return t('colony.event.alert_changed', {
        tierName: t(`aegis.tier.${e.to}`),
        tier: e.to,
        value: e.footprint,
      });
    case 'counterattack_warning':
      return t('colony.event.counterattack_warning', {
        place: placeLabel(state, e.hex),
        minutes: Math.max(0, e.landAt - e.minute),
      });
    case 'counterattack_resolved':
      return t(`colony.event.counterattack_resolved.${e.result}`, {
        place: placeLabel(state, e.hex),
        injured: e.injured.length,
        dead: e.dead.length,
      });
    case 'hex_contest_ended':
      return t(`colony.event.hex_contest_ended.${e.held ? 'held' : 'lost'}`, {
        place: placeLabel(state, e.hex),
      });
    case 'settlement_lost':
      return t('colony.event.settlement_lost', {
        settlement: settlementNameAt(e.ordinal),
        count: e.colonists,
      });
    case 'shuttle_intercepted':
      return t(`colony.event.shuttle_intercepted.${e.outcome}`, {
        amount: Math.round(e.cargoLost * 100),
        injured: e.injured.length,
        dead: e.dead.length,
      });
    case 'shuttle_grounded':
      return t('colony.event.shuttle_grounded');
    case 'shuttle_rebuilt':
      return t('colony.event.shuttle_rebuilt');
    case 'incident_started':
      return t(`colony.event.incident_started.${e.kind}`, { room: room(e.roomId) });
    case 'incident_resolved':
      return t(e.wrecked ? 'colony.event.incident_wrecked' : 'colony.event.incident_resolved', {
        kind: t(`incident.kind.${e.kind}`),
        room: room(e.roomId),
      });
    case 'incident_spread':
      return t('colony.event.incident_spread', { from: room(e.fromRoomId), room: room(e.roomId) });
    case 'surge_to_fire':
      return t('colony.event.surge_to_fire', { room: room(e.roomId) });
    case 'crew_sent':
      return t(e.auto ? 'colony.event.crew_sent_auto' : 'colony.event.crew_sent', {
        count: e.colonistIds.length,
        room: room(e.roomId),
      });
    case 'boarding_launched':
      return e.roomId === null
        ? t(e.by === 'watch' ? 'colony.event.watch_stopped' : 'colony.event.boarding_stopped')
        : t('colony.event.boarding_launched', { room: room(e.roomId) });
    case 'boarders_advanced':
      return t('colony.event.boarders_advanced', {
        from: room(e.fromRoomId),
        room: room(e.roomId),
      });
    case 'crew_died':
      return t('colony.event.crew_died', { name: colonist(e.colonistId), room: room(e.roomId) });
    case 'covering_fire':
      return t('colony.event.covering_fire', { minutes: Math.max(0, e.until - e.minute) });
    case 'lance_hit':
      return t(e.blocked ? 'colony.event.lance_blocked' : 'colony.event.lance_hit', {
        room: room(e.roomId),
      });
    case 'lance_warning':
      return t('colony.event.lance_warning', {
        room: room(e.roomId),
        minutes: Math.max(0, e.strikeAt - e.minute),
      });
    case 'room_wrecked':
      return t('colony.event.room_wrecked', { room: room(e.roomId) });
    case 'room_repaired':
      return t('colony.event.room_repaired', { room: room(e.roomId) });
    case 'crew_injured':
      return t('colony.event.crew_injured', { name: colonist(e.colonistId), room: room(e.roomId) });
    case 'story':
      return t(`colony.report.story.${e.what}`, storyVars(e));
    case 'crew_healed':
      return t('colony.event.crew_healed', { name: colonist(e.colonistId) });
    case 'research_started':
      return t('colony.event.research_started', { node: t(`research.node.${e.nodeId}.name`) });
    case 'research_done':
      return t(
        e.breakthrough ? 'colony.event.research_breakthrough' : 'colony.event.research_done',
        { node: t(`research.node.${e.nodeId}.name`) },
      );
    case 'kindling_ready':
      return t('colony.event.kindling_ready', { no: e.no });
    case 'escort_damaged':
      return t('colony.event.escort_damaged', { craft: craftName(e.no) });
    case 'escort_lost':
      return e.craft === 'kindling'
        ? t('colony.event.kindling_lost', { no: e.no! })
        : t('colony.event.escort_lost', { craft: craftName(e.no) });
    case 'craft_done':
      if (isSmallCraft(e.item))
        return t('colony.event.craft_built', { item: t(`gear.${e.item}.name`) });
      return t('colony.event.craft_done', {
        item: `${t(getGear(e.item)?.nameKey ?? `gear.${e.item}.name`)} Mk ${'I'.repeat(e.mark)}`,
      });
    case 'hull_upgraded':
      return t('colony.event.hull_upgraded', { room: t(`room.${e.room}.name`), tier: e.tier });
    case 'soldier_promoted':
      return t('colony.event.soldier_promoted', {
        name: colonist(e.colonistId),
        rank: t(`rank.${e.rank}.name`),
      });
    case 'salvage_found':
      return t('colony.event.salvage_found', { amount: whole(e.amount) });
    case 'trust_changed':
      return t('colony.event.trust_changed', {
        who: t(`research.officer.${e.who}.name`),
        change: signed(e.to - e.from),
      });
    case 'kindling_located':
      return t('colony.event.kindling_located');
    case 'kindling_heard':
      return t('colony.event.kindling_heard');
    case 'kindling_recovered':
      return t(`colony.event.kindling_recovered.${e.fate}`, {
        survivors: e.survivors,
        officers: e.officers.length,
      });
    case 'mid_event':
      return t('colony.event.mid_event', {
        place: missionPlace(state, e.missionId),
        event: t(`event.${e.kind}.name`),
      });
    case 'mid_event_done':
      return t(`colony.event.mid_event_${e.how}`, {
        place: missionPlace(state, e.missionId),
        event: t(`event.${e.kind}.name`),
        choice:
          e.choice === 'command' ? t('event.command') : t(`event.${e.kind}.choice${e.choice}`),
      });
    case 'support_called':
      return t('colony.event.support_called', {
        place: missionPlace(state, e.missionId),
        option: t(`support.option.${e.option}`),
      });
    case 'charge_gained':
      return t('colony.event.charge_gained', { n: e.charge });
    case 'cinder_trained':
      return t('colony.event.cinder_trained', { name: colonist(e.colonistId) });
    case 'cinder_defense':
      return t('colony.event.cinder_defense', {
        place: placeLabel(state, e.hex),
        strength: e.strength,
      });
    case 'support_repaired':
      return t('colony.event.support_repaired', { item: t(`support.unit.${e.item}`) });
    case 'kindling_freed':
      return t('colony.event.kindling_freed', { survivors: e.survivors });
    case 'pods_found':
      return t('colony.event.pods_found');
    case 'pods_home':
      return t('colony.event.pods_home', { people: e.people });
    case 'free_wake':
      return t('colony.event.free_wake', { n: e.n });
    case 'wake_done':
      return t('colony.event.wake_done', { n: e.n });
    case 'hex_restored':
      return t('colony.event.hex_restored');
    case 'vigil_silenced':
      return t('colony.event.vigil_silenced', { region: t(regionName(e.region)) });
    case 'call_opened':
      return t('colony.event.call_opened', { call: t(`call.${e.archetype}.name`) });
    case 'call_closed':
      return t(`colony.event.call_${e.result}`, { call: t(`call.${e.archetype}.name`) });
    case 'signal_spike':
      // At the act's cap nothing more is added: say so instead of "Detection +0".
      if (Math.round(e.added * 10) / 10 === 0) {
        return t('colony.event.signal_spike_capped', { source: t(`signal.spike.${e.source}`) });
      }
      return t('colony.event.signal_spike', {
        added: Math.round(e.added * 10) / 10,
        source: t(`signal.spike.${e.source}`),
      });
    case 'sweep_started':
      return t('colony.event.sweep_started');
    case 'sweep_ended':
      return t('colony.event.sweep_ended');
    case 'aegis_riled':
      return t('colony.event.aegis_riled', { region: t(regionName(e.region)) });
    case 'signal_noticed':
      return t('colony.event.signal_noticed');
    case 'collected':
      return t('colony.event.collected', {
        amount: whole(e.amount),
        resource: resourceName(e.resource),
        room: room(e.roomId),
      });
  }
}

/** The workable fit of a colonist for a room type (exported for the Assign list in M2d). */
export const fitFor = (c: Colonist, type: Room['type']): number =>
  workerContribution(c, getRoomDef(type));
