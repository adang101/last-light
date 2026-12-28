/**
 * The Signal on screen (M4d, pure): the top bar's Signature meter with Detection under it, the Signal sheet it opens
 * (sources, the floor, the rate a day, the cap, the next sweep) and the buttons on it (tight-beam, the production
 * priorities with Quiet, Go quiet), and which rooms of the cutaway are working. The numbers come from the rules'
 * read models (`src/shared/signal/view.ts`); this only words them. Every model is null (or empty) in Act I: nothing
 * about the Signal is shown there.
 */
import { gesture } from '../ui/pointer';
import { MAX_PRIORITIES, PRIORITY_FROM_ACT, PRIORITY_IDS } from '../../data/signal/priorities';
import { SWEEP_FROM_DETECTION } from '../../data/signal/balance';
import { regionName } from '../../data/eden/regions';
import { t } from '../../i18n';
import type { MessageVars } from '../../i18n';
import type { ColonyAction, ColonyState } from '../../shared/colony';
import { kindlingLog } from '../../shared/kindlings/log';
import { coreDampening } from '../../shared/signal/signature';
import { actOfState, signalOn } from '../../shared/signal/state';
import { signalMeter, signalSheet } from '../../shared/signal/view';
import { colonyKeys, SIGNAL_SOURCE_IDS } from '../colony/art';
import type { CommsMode, SignalIcon } from '../colony/art';
import type { Row } from '../colony/colonyText';
import { formatClock } from '../colony/reportText';
import { spanText } from '../squads/squadText';

/** Whole numbers stay whole; the rest shows one decimal ("12", "13.5"). */
export const signalNumber = (n: number): string => String(Math.round(n * 10) / 10);

/** The warning window before a sweep (Wren's hour, plus the Sensor Suite's lead) is open. */
export interface SignalChipModel {
  /** "Signature 14". */
  signature: string;
  /** "Detection 34". */
  detection: string;
  /** Detection's share of the act's cap, 0 to 1 (the thin bar along the chip's foot). */
  detectionFrac: number;
  /** Signature is above the floor: Detection is rising (the number is amber). */
  loud: boolean;
  /** Detection's band, 0 to 4. */
  band: number;
  /** A sweep is passing, or its warning is open: the chip is drawn red. */
  hot: boolean;
  signatureIcon: string;
}

/** The chip in the top bar, or null in Act I (nothing there counts). */
export function signalChipModel(state: ColonyState, compact = false): SignalChipModel | null {
  const m = signalMeter(state);
  if (!m) return null;
  const sheet = signalSheet(state);
  const warning =
    sheet !== null && !sheet.sweep.active && sheet.sweep.coming && sheetWarning(state, sheet.sweep);
  return {
    signature: t(compact ? 'ui.signal.chip.signature_short' : 'ui.signal.chip.signature', {
      value: signalNumber(m.signature),
    }),
    detection: t(compact ? 'ui.signal.chip.detection_short' : 'ui.signal.chip.detection', {
      value: Math.floor(m.detection + 1e-9),
    }),
    detectionFrac: m.cap > 0 ? Math.max(0, Math.min(1, m.detection / m.cap)) : 0,
    loud: m.loud,
    band: m.band,
    hot: m.sweeping || warning,
    signatureIcon: colonyKeys.signalIcon('signature'),
  };
}

/** Is the sweep's warning open (an hour ahead, and the Sensor Suite's lead) and the sweep not yet here? */
function sheetWarning(
  state: Pick<ColonyState, 'minute'>,
  sweep: { at: number; warnAt: number; active: boolean },
  now: number = state.minute,
): boolean {
  return !sweep.active && now >= sweep.warnAt && now < sweep.at;
}

/** Wren's warning is open now: the recon craft is closing on Harrow. */
export function sweepWarning(state: ColonyState, now: number = state.minute): boolean {
  const sheet = signalSheet(state);
  return sheet !== null && sheet.sweep.coming && sheetWarning(state, sheet.sweep, now);
}

const isSourceIcon = (id: string): boolean => (SIGNAL_SOURCE_IDS as readonly string[]).includes(id);
const sourceIcon = (id: string): string | undefined =>
  isSourceIcon(id) ? colonyKeys.signalIcon(`source.${id}` as SignalIcon) : undefined;

const signedPoints = (n: number): string =>
  n > 0 ? `+${signalNumber(n)}` : `\u2212${signalNumber(-n)}`;

/** The Signal sheet's rows, or null in Act I. `now` is the minute the sheet is read at (default: the state's). */
export function signalSheetRows(state: ColonyState, now: number = state.minute): Row[] | null {
  const v = signalSheet(state);
  if (!v) return null;
  const rows: Row[] = [
    { kind: 'title', text: t('ui.signal.sheet.title') },
    {
      kind: 'sub',
      text: t('ui.signal.sheet.sub', {
        signature: signalNumber(v.signature),
        floor: signalNumber(v.floor),
        detection: Math.floor(v.detection + 1e-9),
        cap: v.cap,
      }),
    },
    { kind: 'dim', text: t('ui.signal.sheet.what') },
  ];

  // Detection first: the rate a day, the act's cap and what the Pale are doing about it.
  const rate = Math.round(v.perDay * 10) / 10;
  rows.push({
    kind: 'kv',
    text: t('ui.signal.sheet.rate'),
    value: t(rate >= 0 ? 'ui.signal.sheet.rate_up' : 'ui.signal.sheet.rate_down', {
      rate: signalNumber(rate),
    }),
    art: { key: colonyKeys.signalIcon('detection') },
  });
  if (v.grace) {
    rows.push({ kind: 'dim', text: t('ui.signal.sheet.grace', { span: spanText(v.graceLeft) }) });
  }
  rows.push({ kind: 'kv', text: t('ui.signal.sheet.cap'), value: String(v.cap) });
  rows.push({
    kind: 'bar',
    text: '',
    frac: v.cap > 0 ? v.detection / v.cap : 0,
    tone: v.band >= 3 ? 'bad' : v.band >= 1 ? 'mid' : 'good',
  });
  if (v.atCap) rows.push({ kind: 'dim', text: t('ui.signal.sheet.at_cap') });
  else if (v.daysToCap !== null) {
    rows.push({
      kind: 'dim',
      text: t('ui.signal.sheet.to_cap', { days: Math.max(0.1, Math.round(v.daysToCap * 10) / 10) }),
    });
  }
  rows.push({ kind: 'text', text: t(`signal.band.${v.band}`) });

  rows.push({ kind: 'head', text: t('ui.signal.sheet.sweeps') });
  const sw = v.sweep;
  if (sw.active && sw.endsAt !== null) {
    rows.push({
      kind: 'warn',
      text: t('ui.signal.sheet.sweep_now', {
        until: formatClock(sw.endsAt, sw.endsAt - now > 1440),
      }),
    });
  } else if (sw.coming) {
    const warning = sheetWarning(state, sw, now);
    rows.push({
      kind: 'kv',
      text: t('ui.signal.sheet.sweep_next'),
      value: t('ui.signal.sheet.sweep_next_value', { time: formatClock(sw.at, sw.at - now > 600) }),
    });
    rows.push({
      kind: warning ? 'warn' : 'dim',
      text: t(warning ? 'ui.signal.recon_warning' : 'ui.signal.sheet.sweep_warn', {
        time: formatClock(sw.warnAt),
      }),
    });
  } else {
    rows.push({
      kind: 'dim',
      text: t('ui.signal.sheet.sweep_none', { from: SWEEP_FROM_DETECTION }),
    });
    rows.push({ kind: 'dim', text: t('ui.signal.sheet.sweep_if', { from: SWEEP_FROM_DETECTION }) });
  }
  for (const r of v.riled) {
    rows.push({
      kind: 'warn',
      text: t('ui.signal.sheet.riled', {
        region: t(regionName(r.region)),
        until: formatClock(r.until, r.until - now > 600),
      }),
    });
  }

  // Then the Signature itself: every source, what the ship and Eden come to, and the floor.
  rows.push({ kind: 'head', text: t('ui.signal.sheet.sources') });
  for (const s of v.sources) {
    const label = t(s.labelKey);
    const art = sourceIcon(s.id);
    rows.push({
      kind: 'kv',
      text: s.count > 1 ? t('ui.signal.sheet.source_many', { label, count: s.count }) : label,
      value: signedPoints(s.amount),
      ...(art ? { art: { key: art } } : {}),
    });
  }
  rows.push({ kind: 'kv', text: t('ui.signal.sheet.ship'), value: signalNumber(v.ship) });
  rows.push({ kind: 'kv', text: t('ui.signal.sheet.eden'), value: signalNumber(v.eden) });
  if (v.eden > 0 || v.sources.some((x) => x.id === 'pylon' || x.id === 'dampener_node')) {
    rows.push({ kind: 'dim', text: t('ui.signal.sheet.eden_note') });
  }
  rows.push({
    kind: 'kv',
    text: t('ui.signal.sheet.total'),
    value: signalNumber(v.signature),
    art: { key: colonyKeys.signalIcon('signature') },
  });
  rows.push({ kind: 'kv', text: t('ui.signal.sheet.floor'), value: signalNumber(v.floor) });

  // What the buttons below do.
  const notes = signalSheetNotes(state);
  rows.push({ kind: 'head', text: t('ui.signal.sheet.actions') });
  if (notes.comms) rows.push({ kind: 'dim', text: gesture('ui.signal.action.comms_hint') });
  rows.push({ kind: 'dim', text: t('ui.signal.sheet.priorities_hint', { max: MAX_PRIORITIES }) });
  if (notes.quiet) {
    rows.push({
      kind: 'dim',
      text: t('ui.signal.action.go_quiet_hint'),
      art: { key: colonyKeys.signalIcon('go_quiet') },
    });
  }
  return rows;
}

/** A button on the Signal sheet: the colony action it sends. */
export interface SignalButton {
  id: string;
  labelKey: string;
  vars?: MessageVars;
  enabled: boolean;
  reasonKey?: string;
  primary?: boolean;
  action: ColonyAction;
}

/** Comms Arrays standing in the ship, in room order. */
const commsRooms = (state: ColonyState) => state.rooms.filter((r) => r.type === 'comms_array');

/** The mode a Comms Array is set to. */
export const commsMode = (room: { tightBeam?: boolean }): CommsMode =>
  room.tightBeam === true ? 'tight' : 'broadcast';

/** The Signal sheet's rows that come before its buttons: the priorities' words and what Go quiet does. */
export function signalSheetNotes(state: ColonyState): { comms: boolean; quiet: boolean } {
  return {
    comms: commsRooms(state).length > 0,
    quiet: kindlingLog(state).rows.some((k) => k.canGoQuiet === true),
  };
}

/**
 * The buttons of the Signal sheet: one tight-beam toggle for each Comms Array, the production priorities (each toggles
 * in and out of the list, in the order they were chosen, at most three) and a Go quiet toggle for each located wreck.
 */
export function signalSheetButtons(state: ColonyState): SignalButton[] {
  if (!signalOn(state)) return [];
  const out: SignalButton[] = [];
  const arrays = commsRooms(state);
  arrays.forEach((room, i) => {
    const mode = commsMode(room);
    const many = arrays.length > 1;
    out.push({
      id: `comms:${room.id}`,
      labelKey: `ui.signal.action.${many ? 'comms_many_' : 'comms_'}${mode}`,
      ...(many ? { vars: { n: i + 1 } } : {}),
      enabled: true,
      action: { type: 'tightBeam', roomId: room.id, on: mode === 'broadcast' },
    });
  });
  const list = state.priorities ?? [];
  const act = actOfState(state);
  for (const id of PRIORITY_IDS) {
    if (act < PRIORITY_FROM_ACT[id]) continue;
    const at = list.indexOf(id);
    const next = at >= 0 ? list.filter((x) => x !== id) : [...list, id];
    const full = at < 0 && list.length >= MAX_PRIORITIES;
    out.push({
      id: `priority:${id}`,
      labelKey: at >= 0 ? 'ui.signal.action.priority_on' : 'ui.signal.action.priority',
      vars: { label: t(`signal.priority.${id}`), n: at + 1 },
      enabled: !full,
      ...(full ? { reasonKey: 'colony.error.signal_bad_priorities' } : {}),
      primary: at >= 0,
      action: { type: 'setPriorities', priorities: next },
    });
  }
  for (const k of kindlingLog(state).rows) {
    // Both orders are for a wreck that is still Located: going quiet, and the way back from it.
    if (k.canGoQuiet !== true) continue;
    out.push({
      id: `quiet:${k.id}`,
      labelKey: k.quiet ? 'ui.signal.action.stop_quiet' : 'ui.signal.action.go_quiet',
      vars: { no: String(k.no).padStart(2, '0') },
      enabled: true,
      primary: k.quiet === true,
      action: { type: 'goQuiet', kindlingId: k.id, on: k.quiet !== true },
    });
  }
  return out;
}

/** A room of the cutaway the Signal's working frames are drawn over. */
export type SignalRoomFx =
  { roomId: string; kind: 'core' } | { roomId: string; kind: 'comms'; mode: CommsMode };

/**
 * Which rooms show their working frames: a Dampener Core that is dampening (powered, standing and crewed) and a Comms
 * Array on the air (powered and standing), tight-beam or broadcast. Nothing in Act I.
 */
export function signalRoomFx(state: ColonyState): SignalRoomFx[] {
  if (!signalOn(state)) return [];
  const out: SignalRoomFx[] = [];
  for (const room of state.rooms) {
    if (room.type === 'dampener_core') {
      if (coreDampening(state, room) > 0) out.push({ roomId: room.id, kind: 'core' });
    } else if (room.type === 'comms_array') {
      if (!room.construction && !room.down && room.powered) {
        out.push({ roomId: room.id, kind: 'comms', mode: commsMode(room) });
      }
    }
  }
  return out;
}
