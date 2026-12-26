/**
 * The vault incidents in words and numbers (pure, M3e part 4): the rows a struck room's sheet adds (integrity, Wrecked
 * and repair, each incident's strength bar with the crew's answer per minute and the minutes left), the Send crew
 * list, the warning markers over the cutaway (a lance inbound, an incident nobody answers), the Medbay's beds, the
 * Shield Array's charges and the Overclock note. Every number comes from the shared rules; nothing here changes the
 * state.
 */
import { getRoomDef } from '../../data/colony/rooms';
import {
  INCIDENTS,
  MAX_INTEGRITY,
  MAX_RESPONDERS,
  OVERCLOCK_COOLDOWN_MINUTES,
  OVERCLOCK_RISK_PERCENT,
  PROLOGUE_AUTO_MINUTES,
  SHIELD_CHARGES,
  SHIELD_RECHARGE_MINUTES,
} from '../../data/vault/balance';
import { t } from '../../i18n';
import {
  canPerform,
  canRepair,
  incidentView,
  medbayStatus,
  repairCost,
  roomIncidentView,
  shieldCapacity,
} from '../../shared/colony';
import type { Colonist, ColonyState, IncidentKind, Room } from '../../shared/colony';
import { trayResource } from '../../shared/colony/core';
import { answerOf, bridgeBonus } from '../../shared/vault/answer';
import { canRespond } from '../../shared/vault/incidents';
import { repairMinutes } from '../../shared/vault/actions';
import { isInjured } from '../../shared/vault/rooms';
import { medbayBeds, shieldCapacitors, type ShieldCharge } from './art';
import { colonyKeys } from './art';
import type { IncidentIcon } from './art';
import { fullName, jobText, roomName } from './colonyText';
import type { Row } from './colonyText';
import type { PanelAction } from './interaction';
import { spanText } from '../squads/squadText';
import { boarderRows } from './boardersModel';

const oneDecimal = (n: number): string => (Math.round(n * 10) / 10).toString();

/** Minutes left of an incident's clock before it spreads or turns (null when it never does or already has). */
function escalationMinutes(
  inc: {
    kind: IncidentKind;
    startedAt: number;
    spread?: boolean;
    contained?: boolean;
    source: string;
  },
  now: number,
): number | null {
  const after = INCIDENTS[inc.kind].spreadAfter;
  if (after <= 0 || inc.contained || inc.source === 'prologue') return null;
  if (inc.kind === 'fire' && inc.spread) return null;
  return Math.max(0, after - (now - inc.startedAt));
}

/** The sentence that says what the incident is doing to the room. */
function incidentLines(
  state: ColonyState,
  inc: ReturnType<typeof incidentView>[number],
  raw: ColonyState['vault']['incidents'][number],
  now: number,
): Row[] {
  const rows: Row[] = [];
  const def = INCIDENTS[inc.kind];
  rows.push({
    kind: 'kv',
    text: t(`incident.kind.${inc.kind}`),
    value: t('ui.colony.incident.strength', { cur: Math.ceil(inc.strength), max: inc.max }),
    art: { key: colonyKeys.incident(inc.kind) },
  });
  rows.push({ kind: 'bar', text: '', frac: inc.max > 0 ? inc.strength / inc.max : 0, tone: 'bad' });
  // the prologue's other rooms burn only once the player has picked the one to save
  const saved = state.vault.prologue?.saved ?? null;
  const cutOff =
    inc.source === 'prologue' && !inc.contained && saved !== null && saved !== raw.roomId;
  if (inc.contained) {
    rows.push({ kind: 'text', text: t('ui.colony.incident.held') });
  } else if (cutOff && inc.answerPerMinute <= 0) {
    rows.push({ kind: 'warn', text: t('ui.colony.incident.cut_off') });
  } else if (inc.minutesLeft === null) {
    rows.push({ kind: 'warn', text: t('ui.colony.incident.nobody') });
  } else {
    rows.push({
      kind: 'text',
      text: t('ui.colony.incident.answer', {
        rate: oneDecimal(inc.answerPerMinute),
        span: spanText(inc.minutesLeft),
      }),
    });
  }
  if (def.integrityPerMinute > 0 && !inc.contained) {
    rows.push({
      kind: 'dim',
      text: t('ui.colony.incident.burning', { n: def.integrityPerMinute }),
    });
  }
  const turn = escalationMinutes(raw, now);
  if (turn !== null && turn > 0) {
    rows.push({
      kind: 'dim',
      text: t(
        inc.kind === 'surge' ? 'ui.colony.incident.spread_surge' : 'ui.colony.incident.spread_fire',
        { span: spanText(turn) },
      ),
    });
  }
  return rows;
}

/** The builder a repair would use by default: the best engineer not at a job, else the best there is (the rules' pick). */
export function repairBuilder(state: ColonyState, minute: number): Colonist | undefined {
  const able = state.colonists.filter((c) => canRepair(state, c, minute));
  return [...able].sort(
    (x, y) =>
      Number(x.roomId !== null) - Number(y.roomId !== null) ||
      y.skills.engineering - x.skills.engineering ||
      Number(x.id.slice(1)) - Number(y.id.slice(1)),
  )[0];
}

/** The rows a struck, damaged or Wrecked room adds to its sheet, and the rows of the Medbay and the Shield Array. */
export function incidentRows(state: ColonyState, room: Room, minute: number): Row[] {
  const view = roomIncidentView(state, room.id);
  if (!view) return [];
  const rows: Row[] = [];
  if (view.lanceAt !== null) {
    rows.push({
      kind: 'warn',
      text: t('ui.colony.incident.lance', { span: spanText(Math.max(1, view.lanceAt - minute)) }),
      art: { key: colonyKeys.incident('lance') },
    });
  }
  if (view.wrecked) {
    rows.push({ kind: 'head', text: t('ui.colony.incident.wrecked_head') });
    rows.push({ kind: 'warn', text: t('ui.colony.incident.wrecked') });
    if (view.repairing) {
      const con = room.construction;
      const frac = con ? Math.min(1, Math.max(0, 1 - con.remaining / repairMinutes(state))) : 0;
      rows.push({ kind: 'bar', text: '', frac, tone: 'good' });
      rows.push({
        kind: 'text',
        text: t('ui.colony.incident.repairing', {
          percent: Math.floor(frac * 100),
          span: spanText(con?.remaining ?? 0),
        }),
      });
    } else {
      rows.push({
        kind: 'text',
        text: t('ui.colony.incident.repair_cost', {
          alloys: view.repairCost,
          span: spanText(repairMinutes(state)),
        }),
      });
      const builder = repairBuilder(state, minute);
      rows.push({
        kind: 'kv',
        text: t('ui.colony.incident.repair_builder'),
        value: builder ? fullName(builder) : t('ui.colony.incident.repair_nobody'),
      });
    }
  } else if (view.integrity < MAX_INTEGRITY) {
    rows.push({
      kind: 'kv',
      text: t('ui.colony.incident.integrity'),
      value: t('ui.colony.incident.integrity_value', { cur: view.integrity, max: MAX_INTEGRITY }),
    });
    rows.push({
      kind: 'bar',
      text: '',
      frac: view.integrity / MAX_INTEGRITY,
      tone: view.integrity < 35 ? 'bad' : 'mid',
    });
    if (view.incidents.length === 0) {
      rows.push({ kind: 'dim', text: t('ui.colony.incident.patching') });
    }
  }
  if (view.incidents.length > 0) {
    rows.push({ kind: 'head', text: t('ui.colony.incident.head') });
    const raw = state.vault.incidents;
    for (const inc of view.incidents) {
      const source = raw.find((r) => r.id === inc.id);
      if (source) rows.push(...incidentLines(state, inc, source, minute));
    }
    rows.push({
      kind: 'kv',
      text: t('ui.colony.incident.responders'),
      value: t('ui.colony.incident.responders_value', {
        n: view.responders.length,
        max: MAX_RESPONDERS,
      }),
    });
    rows.push(...boarderRows(state, room, minute));
  }
  if (room.type === 'medbay' && !room.construction) rows.push(...medbayRows(state, minute));
  if (room.type === 'shield_array' && !room.construction) rows.push(...shieldRows(state));
  return rows;
}

// --- the Medbay ----------------------------------------------------------------------------------------------------

/** Who lies in which bed: the patients the staffed Medbays treat, in the order the rules treat them. */
export function medbayBedAssignments(
  state: ColonyState,
): { roomId: string; colonistId: string; bed: number }[] {
  const status = medbayStatus(state);
  const out: { roomId: string; colonistId: string; bed: number }[] = [];
  let next = 0;
  for (const room of state.rooms) {
    if (room.type !== 'medbay' || room.construction || room.down) continue;
    const beds = medbayBeds(room.cells, room.tier).length;
    for (let bed = 0; bed < beds && next < status.treated.length; bed++) {
      out.push({ roomId: room.id, colonistId: status.treated[next++]!, bed });
    }
  }
  return out;
}

function medbayRows(state: ColonyState, minute: number): Row[] {
  const status = medbayStatus(state);
  const rows: Row[] = [{ kind: 'head', text: t('ui.colony.incident.medbay_head') }];
  rows.push({
    kind: 'kv',
    text: t('ui.colony.incident.medbay_beds'),
    value: t('ui.colony.incident.medbay_beds_value', {
      n: status.treated.length,
      max: status.capacity,
    }),
  });
  const byId = new Map(state.colonists.map((c) => [c.id, c]));
  for (const id of status.treated) {
    const c = byId.get(id);
    if (!c) continue;
    rows.push({
      kind: 'kv',
      text: fullName(c),
      value: spanText(Math.max(0, (c.injuredUntil ?? minute) - minute)),
      art: { key: colonyKeys.injured },
    });
  }
  if (status.waiting.length > 0) {
    rows.push({
      kind: 'dim',
      text: t(
        status.working ? 'ui.colony.incident.medbay_waiting' : 'ui.colony.incident.medbay_uncrewed',
        { n: status.waiting.length },
      ),
    });
  }
  if (status.treated.length === 0 && status.waiting.length === 0) {
    rows.push({ kind: 'dim', text: t('ui.colony.incident.medbay_empty') });
  }
  return rows;
}

// --- the Shield Array ----------------------------------------------------------------------------------------------

/**
 * Shield Array charge lights to draw (0 to 3): the charges held, capped by the capacitors the art shows (two below
 * tier 3, three on a finished tier 3 array).
 */
export function shieldLights(state: ColonyState): ShieldCharge {
  const t3 = state.rooms.some((r) => r.type === 'shield_array' && r.tier >= 3 && !r.construction);
  const max = shieldCapacitors(t3 ? 3 : 2).length;
  return Math.max(0, Math.min(max, state.vault.shield.charges)) as ShieldCharge;
}

function shieldRows(state: ColonyState): Row[] {
  const cap = shieldCapacity(state);
  const held = state.vault.shield.charges;
  const rows: Row[] = [{ kind: 'head', text: t('ui.colony.incident.shield_head') }];
  rows.push({
    kind: 'kv',
    text: t('ui.colony.incident.shield'),
    value: t('ui.colony.incident.shield_value', { n: held, max: Math.max(cap, held) }),
  });
  if (cap === 0) rows.push({ kind: 'warn', text: t('ui.colony.incident.shield_idle') });
  else if (held < cap) {
    rows.push({
      kind: 'dim',
      text: t('ui.colony.incident.shield_next', {
        span: spanText(SHIELD_RECHARGE_MINUTES - state.vault.shield.progress),
      }),
    });
  } else rows.push({ kind: 'dim', text: t('ui.colony.incident.shield_full') });
  return rows;
}

/** The most charges an array holds (a tier 3 array's art has three capacitors). */
export const MAX_SHIELD_LIGHTS = SHIELD_CHARGES[2];

// --- Overclock -----------------------------------------------------------------------------------------------------

/** Minutes of cooldown left on a room's Overclock (0 when ready). */
export function overclockWait(room: Room, minute: number): number {
  if (room.overclockedAt === undefined) return 0;
  return Math.max(0, room.overclockedAt + OVERCLOCK_COOLDOWN_MINUTES - minute);
}

/** The note under a producing room's rows: what Overclock does and what it risks. */
export function overclockRows(room: Room): Row[] {
  const def = getRoomDef(room.type);
  if (room.construction || trayResource(def) === undefined) return [];
  return [
    {
      kind: 'dim',
      text: t('ui.colony.incident.overclock_note', {
        risk: OVERCLOCK_RISK_PERCENT,
        span: spanText(OVERCLOCK_COOLDOWN_MINUTES),
      }),
    },
  ];
}

// --- crew to send --------------------------------------------------------------------------------------------------

export interface CrewCandidate {
  id: string;
  name: string;
  /** What they are doing now ("Idle", "Works in Hydroponics"). */
  job: string;
  idle: boolean;
  /** Points per minute they would add to the answer, with the Bridge bonus. */
  answer: number;
  /** A trait that doubles their answer in this room. */
  doubled: boolean;
}

/** Who could be sent to the room's incidents: idle crew first, then the best answerers (never the ones already there). */
export function crewCandidates(
  state: ColonyState,
  roomId: string,
  minute: number,
): CrewCandidate[] {
  const room = state.rooms.find((r) => r.id === roomId);
  const first = state.vault.incidents.find((i) => i.roomId === roomId);
  if (!room || !first) return [];
  const skill = INCIDENTS[first.kind].skill;
  const bonus = 1 + bridgeBonus(state);
  const out: CrewCandidate[] = [];
  for (const c of state.colonists) {
    if (c.roomId === roomId || !canRespond(state, c.id, minute) || isInjured(c, minute)) continue;
    if (c.settlementId !== null) continue;
    const plain = answerOf(c, { type: 'quarters' } as Room, skill);
    const answer = answerOf(c, room, skill);
    out.push({
      id: c.id,
      name: fullName(c),
      job: jobText(state, c),
      idle: c.roomId === null,
      answer: answer * bonus,
      doubled: answer > plain,
    });
  }
  return out.sort(
    (a, b) => Number(b.idle) - Number(a.idle) || b.answer - a.answer || a.id.localeCompare(b.id),
  );
}

/** The error a Send crew would meet before anyone is picked, as a reason key (undefined when it can go). */
export function sendCrewBlock(
  state: ColonyState,
  roomId: string,
  minute: number,
): string | undefined {
  const view = roomIncidentView(state, roomId);
  if (!view || view.incidents.length === 0) return 'colony.error.no_incident';
  const p = state.vault.prologue;
  if (p && p.saved !== null && p.saved !== roomId && p.roomIds.includes(roomId)) {
    return 'colony.error.prologue_cut_off';
  }
  if (view.respondersFree === 0) return 'colony.error.incident_full';
  if (crewCandidates(state, roomId, minute).length === 0) return 'ui.colony.incident.no_crew';
  return undefined;
}

// --- the room sheet's buttons --------------------------------------------------------------------------------------

/** What the room sheet's incident buttons need from the scene. */
export interface IncidentHost {
  readonly state: ColonyState;
  dispatch(action: Parameters<typeof canPerform>[1]): string | null;
  /** Open the Send crew list for a room. */
  openCrewList(roomId: string): void;
}

/** Send crew, Repair and Overclock for a room, each with the reason it cannot go (the rules' own). */
export function incidentActions(host: IncidentHost, room: Room, minute: number): PanelAction[] {
  const state = host.state;
  const out: PanelAction[] = [];
  const view = roomIncidentView(state, room.id);
  if (!view) return out;
  if (view.incidents.length > 0) {
    const block = sendCrewBlock(state, room.id, minute);
    out.push({
      id: 'send_crew',
      labelKey: 'ui.colony.action.send_crew',
      vars: { n: view.respondersFree },
      enabled: block === undefined,
      ...(block ? { reasonKey: block } : {}),
      primary: true,
      onClick: () => host.openCrewList(room.id),
    });
  }
  if (view.wrecked && !view.repairing && !room.construction) {
    const builder = repairBuilder(state, minute);
    const cost = repairCost(room, state);
    const have = Math.floor(state.resources.alloys);
    let reason: Pick<PanelAction, 'reasonKey' | 'reasonVars'> | undefined;
    if (have < cost) {
      reason = { reasonKey: 'ui.colony.incident.reason_poor', reasonVars: { need: cost, have } };
    } else if (!builder) reason = { reasonKey: 'ui.colony.incident.reason_no_builder' };
    out.push({
      id: 'repair',
      labelKey: 'ui.colony.action.repair',
      vars: { alloys: cost },
      enabled: reason === undefined,
      ...(reason ?? {}),
      primary: true,
      onClick: () => {
        if (builder) host.dispatch({ type: 'repairRoom', roomId: room.id, builderId: builder.id });
      },
    });
  }
  const def = getRoomDef(room.type);
  if (!room.construction && !view.wrecked && trayResource(def) !== undefined) {
    const wait = overclockWait(room, minute);
    const check = canPerform(state, { type: 'overclock', roomId: room.id }, minute);
    const reason: Pick<PanelAction, 'reasonKey' | 'reasonVars'> | undefined =
      wait > 0
        ? {
            reasonKey: 'ui.colony.incident.overclock_cooling',
            reasonVars: { span: spanText(wait) },
          }
        : check.ok
          ? undefined
          : { reasonKey: check.error as string };
    out.push({
      id: 'overclock',
      labelKey: 'ui.colony.action.overclock',
      enabled: reason === undefined,
      ...(reason ?? {}),
      onClick: () => void host.dispatch({ type: 'overclock', roomId: room.id }),
    });
  }
  return out;
}

/** The rooms with an incident running (outlined in steady red under reduced motion, M4h). */
export const incidentRoomIds = (state: Pick<ColonyState, 'vault'>): string[] => [
  ...new Set(state.vault.incidents.flatMap((i) => (i.roomId === null ? [] : [i.roomId]))),
];

// --- warning markers -----------------------------------------------------------------------------------------------

export interface WarningMarker {
  roomId: string;
  icon: IncidentIcon;
  /** The countdown on the marker's plate ("12 min"); empty when the plate stays blank. */
  text: string;
  /** Minutes the countdown has left (sorting and tests); null when none. */
  minutes: number | null;
}

/**
 * The warning markers over the cutaway: a lance inbound (with its countdown), the prologue's three struck rooms (the
 * countdown is the Bridge's choice when nobody has chosen), and any incident nobody answers (the countdown is the time
 * before the room is lost, or before the incident spreads).
 */
export function warningMarkers(state: ColonyState, minute: number): WarningMarker[] {
  const out = new Map<string, WarningMarker>();
  const put = (m: WarningMarker): void => {
    if (!out.has(m.roomId)) out.set(m.roomId, m);
  };
  for (const p of state.vault.pending) {
    const left = Math.max(1, p.strikeAt - minute);
    put({ roomId: p.roomId, icon: 'lance', text: spanText(left), minutes: left });
  }
  const pro = state.vault.prologue;
  if (pro && pro.saved === null) {
    // in the opening no clock runs while the player chooses: a countdown would mean nothing
    const left = state.campaign.opening
      ? null
      : Math.max(1, pro.startedAt + PROLOGUE_AUTO_MINUTES - minute);
    for (const id of pro.roomIds) {
      put({ roomId: id, icon: 'lance', text: left === null ? '' : spanText(left), minutes: left });
    }
  }
  for (const inc of incidentView(state)) {
    if (inc.contained || inc.answerPerMinute > 0) continue;
    const room = state.rooms.find((r) => r.id === inc.roomId);
    if (!room) continue;
    const raw = state.vault.incidents.find((i) => i.id === inc.id);
    const burn = INCIDENTS[inc.kind].integrityPerMinute;
    const lost = burn > 0 ? Math.ceil((room.integrity ?? MAX_INTEGRITY) / burn) : null;
    const turn = raw ? escalationMinutes(raw, minute) : null;
    const left = lost !== null && turn !== null ? Math.min(lost, turn || lost) : (lost ?? turn);
    put({
      roomId: inc.roomId,
      icon: inc.kind,
      text: left !== null && left > 0 ? spanText(left) : '',
      minutes: left,
    });
  }
  return [...out.values()];
}

/** Which Vigil frame to draw: 0 watching, 1 charging (a lance is inbound or the prologue's lances are loosed). */
export function vigilFrame(state: ColonyState): 0 | 1 {
  const active = state.vault.vigils.some((v) => v.active);
  if (!active) return 0;
  return state.vault.pending.length > 0 || state.vault.prologue?.saved === null ? 1 : 0;
}

/** Is there a Vigil to draw at all (one is overhead once the story has begun)? */
export const vigilOverhead = (state: ColonyState): boolean =>
  state.vault.vigils.some((v) => v.active);

/** Rooms to name in the report line for a struck room. */
export const struckName = (state: ColonyState, roomId: string): string => {
  const room = state.rooms.find((r) => r.id === roomId);
  return room ? roomName(room) : '?';
};
