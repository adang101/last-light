/**
 * The armory and crafting screens (pure): what each crafting room can make and what it would cost or why it cannot,
 * the queues with their progress, the shared stock, the Foundry's salvage conversion, and the fixed rooms' upgrades
 * (the Bridge's tier, the Shuttle Bay and the Cryo Bay). Rows and actions are drawn on the room sheets.
 */
import { GEAR } from '../../data/gear/items';
import type { GearKind } from '../../data/gear/items';
import { SALVAGE_TO_ALLOYS } from '../../data/soldiers/balance';
import { t } from '../../i18n';
import type { ColonyState, CraftJob, Room } from '../../shared/colony';
import {
  armoryCount,
  attachmentSlots,
  bridgeTier,
  craftRefusal,
  fixedUpgrade,
  isRunning,
  queuesOf,
  rangeCapacity,
  squadSlots,
  stockEntries,
} from '../../shared/soldiers';
import { CRAFT_WAITING } from '../../data/soldiers/balance';
import type { Row } from '../colony/colonyText';
import { pickBuilder } from '../colony/buildPlan';
import { availability } from '../eden/sheetModel';
import type { SheetAction } from '../eden/sheetModel';
import { spanText } from '../squads/squadText';
import { costText, gearIcon, gearName, upgradeCost } from './gearText';

export type CraftRoom = CraftJob['room'];
export const CRAFT_ROOMS: readonly CraftRoom[] = ['fabricator', 'foundry'];

/** The kinds a crafting room lists, in tab order. */
export const CRAFT_KINDS: Readonly<Record<CraftRoom, readonly GearKind[]>> = {
  fabricator: ['weapon', 'gadget', 'utility', 'attachment', 'support', 'craft'],
  foundry: ['armor'],
};

export interface CraftEntry {
  item: string;
  mark: number;
  kind: GearKind;
  name: string;
  art: string;
  /** "300 Alloys, 10 salvage, 2 h". */
  cost: string;
  /** Why it cannot be queued now (an error key), or null. */
  refusal: string | null;
  stock: number;
  queued: number;
}

/** Every item and mark a room could make, of one kind when given, with what stops it now. */
export function craftCatalog(state: ColonyState, room: CraftRoom, kind?: GearKind): CraftEntry[] {
  const out: CraftEntry[] = [];
  for (const def of GEAR) {
    if (def.room !== room || (kind && def.kind !== kind)) continue;
    for (let mark = 1; mark <= def.marks; mark++) {
      // What cannot be made at all (free Mk I gear, items with no battle effect yet) is not offered.
      if (craftRefusal(state, def.id, mark) === 'colony.error.gear_unknown') continue;
      out.push({
        item: def.id,
        mark,
        kind: def.kind,
        name: gearName(def.id, mark),
        art: gearIcon(def.id, mark),
        cost: costText(state, def.id, mark),
        refusal: craftRefusal(state, def.id, mark),
        stock: armoryCount(state, def.id, mark),
        queued: state.military.queue.filter((j) => j.item === def.id && j.mark === mark).length,
      });
    }
  }
  return out;
}

// --- queues ------------------------------------------------------------------------------------------------------

export const jobsOf = (state: ColonyState, room: CraftRoom): CraftJob[] =>
  state.military.queue.filter((j) => j.room === room);

/** The queue's rows: the places, then a line and a bar for each job (being made, or waiting). */
export function queueRows(state: ColonyState, room: CraftRoom): Row[] {
  const places = queuesOf(state, room);
  const jobs = jobsOf(state, room);
  const rows: Row[] = [
    { kind: 'head', text: t('ui.craft.queue') },
    {
      kind: 'kv',
      text: t('ui.craft.places'),
      value: t('ui.craft.places_value', {
        busy: Math.min(places, jobs.length),
        max: places,
        waiting: Math.max(0, jobs.length - places),
        cap: CRAFT_WAITING,
      }),
    },
  ];
  if (places === 0) {
    rows.push({ kind: 'warn', text: t('colony.error.gear_no_room') });
    return rows;
  }
  if (jobs.length === 0) rows.push({ kind: 'dim', text: t('ui.craft.idle') });
  for (const j of jobs) {
    const running = isRunning(state, j);
    rows.push({
      kind: 'text',
      text: t(running ? 'ui.craft.job_running' : 'ui.craft.job_waiting', {
        name: gearName(j.item, j.mark),
        left: spanText(j.remaining),
      }),
      art: { key: gearIcon(j.item, j.mark), dim: !running },
    });
    rows.push({
      kind: 'bar',
      text: '',
      frac: j.total > 0 ? 1 - j.remaining / j.total : 1,
      tone: running ? 'good' : 'mid',
    });
  }
  return rows;
}

/** Cancel buttons for the jobs that wait (refunded); a job being made cannot be cancelled. */
export function cancelActions(state: ColonyState, room: CraftRoom, minute: number): SheetAction[] {
  return jobsOf(state, room)
    .filter((j) => !isRunning(state, j))
    .map((j): SheetAction => {
      const action = { type: 'cancelCraft', jobId: j.id } as const;
      return {
        id: `cancel_${j.id}`,
        labelKey: 'ui.craft.action.cancel',
        vars: { name: gearName(j.item, j.mark) },
        ...availability(state, action, minute),
        command: { kind: 'dispatch', action },
      };
    });
}

// --- the shared stock ------------------------------------------------------------------------------------------

export interface StockLine {
  item: string;
  mark: number;
  count: number;
  kind: GearKind;
  name: string;
  art: string;
}

const KIND_ORDER: readonly GearKind[] = [
  'weapon',
  'armor',
  'gadget',
  'utility',
  'attachment',
  'support',
  'craft',
];

/** What the armory holds, by kind and name. */
export function stockLines(state: ColonyState): StockLine[] {
  return stockEntries(state)
    .flatMap((e) => {
      const def = GEAR.find((g) => g.id === e.id);
      return def
        ? [
            {
              item: e.id,
              mark: e.mark,
              count: e.count,
              kind: def.kind,
              name: gearName(e.id, e.mark),
              art: gearIcon(e.id, e.mark),
            },
          ]
        : [];
    })
    .sort(
      (a, b) =>
        KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
        a.name.localeCompare(b.name) ||
        a.mark - b.mark,
    );
}

export function stockRows(state: ColonyState): Row[] {
  const lines = stockLines(state);
  const rows: Row[] = [{ kind: 'head', text: t('ui.armory.stock') }];
  if (lines.length === 0) rows.push({ kind: 'dim', text: t('ui.armory.stock_empty') });
  for (const l of lines) {
    rows.push({
      kind: 'text',
      text: t('ui.armory.stock_line', { name: l.name, count: l.count }),
      art: { key: l.art },
    });
  }
  return rows;
}

// --- room sheets ------------------------------------------------------------------------------------------------

/** The Bridge's upgrade button: 500 Alloys to tier 2, 1,500 Alloys and 20 salvage to tier 3 (no research). */
export function bridgeUpgrade(state: ColonyState, room: Room, minute: number): SheetAction {
  const next = fixedUpgrade(room.tier);
  const builderId = pickBuilder(state);
  const action = { type: 'upgrade', roomId: room.id, builderId: builderId ?? '' } as const;
  let avail: { enabled: boolean; reasonKey?: string; reasonVars?: Record<string, number | string> };
  if (!next) avail = { enabled: false, reasonKey: 'colony.error.max_tier' };
  else if (builderId === null) avail = { enabled: false, reasonKey: 'ui.colony.build.no_builder' };
  else avail = availability(state, action, minute);
  if (next && !avail.enabled && avail.reasonKey === 'colony.error.cannot_afford') {
    avail = {
      enabled: false,
      reasonKey: 'ui.armory.upgrade_short',
      reasonVars: { cost: upgradeCost(next), have: Math.floor(state.resources.alloys) },
    };
  }
  return {
    id: 'upgrade',
    labelKey: next ? 'ui.armory.upgrade_bridge' : 'ui.colony.action.upgrade',
    vars: next ? { tier: room.tier + 1, cost: upgradeCost(next) } : {},
    ...avail,
    command: { kind: 'dispatch', action },
  };
}

type HullId = 'shuttle_bay' | 'cryo_bay';

/** The rows of a hull room (tier, the effect by tier, an upgrade under way). */
export function hullRows(state: ColonyState, id: HullId): Row[] {
  const hull = state.military.hull[id];
  const rows: Row[] = [
    { kind: 'head', text: t(`room.${id}.name`) },
    { kind: 'kv', text: t('ui.hull.tier'), value: String(hull.tier) },
    { kind: 'dim', text: t(`ui.hull.${id}.effect`) },
  ];
  if (hull.upgrading) {
    const total = fixedUpgrade(hull.tier)?.minutes ?? hull.upgrading.remaining;
    rows.push({
      kind: 'text',
      text: t('ui.hull.upgrading', {
        time: spanText(hull.upgrading.remaining),
        tier: hull.tier + 1,
      }),
    });
    rows.push({ kind: 'bar', text: '', frac: 1 - hull.upgrading.remaining / total, tone: 'good' });
  }
  return rows;
}

export function hullAction(state: ColonyState, id: HullId, minute: number): SheetAction {
  const hull = state.military.hull[id];
  const next = fixedUpgrade(hull.tier);
  const action = { type: 'upgradeHull', room: id } as const;
  let avail: {
    enabled: boolean;
    reasonKey?: string;
    reasonVars?: Record<string, number | string>;
  } = availability(state, action, minute);
  if (next && !avail.enabled && avail.reasonKey === 'colony.error.cannot_afford') {
    avail = {
      enabled: false,
      reasonKey: 'ui.armory.upgrade_short',
      reasonVars: { cost: upgradeCost(next), have: Math.floor(state.resources.alloys) },
    };
  }
  return {
    id: `hull_${id}`,
    labelKey: 'ui.hull.action',
    vars: {
      room: t(`room.${id}.name`),
      tier: hull.tier + 1,
      cost: next ? upgradeCost(next) : '',
    },
    ...avail,
    command: { kind: 'dispatch', action },
  };
}

/** The Foundry converts salvage to Alloys: 5 at a time, or all of it when there is more. */
export function convertActions(state: ColonyState, minute: number): SheetAction[] {
  const have = Math.floor(state.resources.salvage);
  const make = (id: string, amount: number): SheetAction => {
    const action = { type: 'convertSalvage', amount } as const;
    return {
      id,
      labelKey: 'ui.armory.convert',
      vars: { salvage: amount, alloys: amount * SALVAGE_TO_ALLOYS },
      ...availability(state, action, minute),
      command: { kind: 'dispatch', action },
    };
  };
  return have > 5 ? [make('convert_5', 5), make('convert_all', have)] : [make('convert_5', 5)];
}

/** What a soldier-related room adds to its sheet: rows (after the room's own) and action buttons. */
export function soldierRoomSheet(
  state: ColonyState,
  room: Room,
  minute: number,
): { rows: Row[]; actions: SheetAction[] } | null {
  if (room.construction) return null;
  switch (room.type) {
    case 'fabricator':
    case 'foundry': {
      const id = room.type;
      const places = queuesOf(state, id);
      const craft: SheetAction = {
        id: 'craft',
        labelKey: id === 'foundry' ? 'ui.craft.action.craft_armor' : 'ui.craft.action.craft',
        enabled: places > 0,
        ...(places === 0 ? { reasonKey: 'colony.error.gear_no_room' } : {}),
        primary: true,
        command: { kind: 'ui', id: 'craft', arg: id },
      };
      const rows = [...queueRows(state, id)];
      const actions: SheetAction[] = [craft, ...cancelActions(state, id, minute)];
      if (id === 'foundry') {
        rows.push(
          { kind: 'head', text: t('ui.armory.convert_head') },
          {
            kind: 'dim',
            text: t('ui.armory.convert_note', {
              rate: SALVAGE_TO_ALLOYS,
              have: Math.floor(state.resources.salvage),
            }),
          },
        );
        actions.push(...convertActions(state, minute));
      }
      return { rows, actions };
    }
    case 'armory': {
      const slots = attachmentSlots(state);
      return {
        rows: [
          {
            kind: 'kv',
            text: t('ui.armory.attach_slots'),
            value: String(slots),
          },
          { kind: 'dim', text: t('ui.armory.marks_note') },
          ...stockRows(state),
        ],
        actions: [],
      };
    }
    case 'training_range': {
      const trainees = state.colonists.filter((c) => c.soldier?.training && c.soldier.active);
      return {
        rows: [
          {
            kind: 'kv',
            text: t('ui.soldier.range_places'),
            value: t('ui.soldier.range_places_value', {
              used: trainees.length,
              max: rangeCapacity(state),
            }),
          },
          { kind: 'dim', text: t('ui.range.note') },
        ],
        actions: [
          {
            id: 'trainees',
            labelKey: 'ui.range.action.manage',
            enabled: true,
            primary: true,
            command: { kind: 'ui', id: 'trainees' },
          },
        ],
      };
    }
    case 'command_bunker': {
      const slots = squadSlots(state);
      return {
        rows: [
          { kind: 'head', text: t('ui.armory.bridge_squads') },
          {
            kind: 'kv',
            text: t('ui.armory.squad_slots'),
            value: t('ui.armory.squad_slots_value', { n: slots, tier: bridgeTier(state) }),
          },
          { kind: 'dim', text: t('ui.armory.bridge_note') },
          ...hullRows(state, 'cryo_bay'),
        ],
        actions: [bridgeUpgrade(state, room, minute), hullAction(state, 'cryo_bay', minute)],
      };
    }
    default:
      return null;
  }
}
