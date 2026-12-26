/**
 * What the store's screens show (M4i, pure): whether there is a store at all right now, which timers belong to which
 * sheet, and the rows and buttons of the Store sheet and the speed-up sheet. With the switch off there is nothing:
 * `storeShown` is false, so no control, word or picture of the store is made anywhere.
 */
import { AD_CRYO, AD_DAILY_CAP } from '../../data/store';
import type { CryoPack } from '../../data/store';
import { getNode } from '../../data/research';
import { t } from '../../i18n';
import type { ColonyAction, ColonyState } from '../../shared/colony';
import { adOffer, adRefusal, speedQuote, speedTimers, storeView } from '../../shared/store';
import type { Timer } from '../../shared/store';
import { fullName, roomName, type Row } from '../colony/colonyText';
import { settlementName } from '../colony/placeText';
import { unitName } from '../ground/groundModel';
import { gearName } from '../soldiers/gearText';
import { spanText } from '../squads/squadText';
import { packStep, storeKeys, STORE_HEADER } from './art';
import type { StoreClient } from './client';

/**
 * Is there a store to be seen? Not with the switch off (which includes being offline), and never in the prologue, the
 * first session, a battle, an incident or while a story choice waits: the rules that keep ads away, without the two
 * that are only about ads.
 */
export function storeShown(state: ColonyState, minute: number = state.minute): boolean {
  if (!state.store?.on) return false;
  const quiet: ColonyState = { ...state, store: { on: true, adsOn: true } };
  return adRefusal(quiet, minute) === null;
}

/** The thing a sheet is about, as far as its timers go. */
export type SheetSubject =
  | { kind: 'room'; roomId: string }
  | { kind: 'colonist'; colonistId: string }
  | { kind: 'hullBay'; bay: 'shuttle_bay' | 'cryo_bay' }
  /** The war table's Shuttle Bay sheet: the shuttles and the bay's tier. */
  | { kind: 'shuttleBay' }
  | { kind: 'dig' }
  | { kind: 'settlement'; settlementId: string }
  | { kind: 'research'; nodeId: string }
  | { kind: 'mission'; missionId: string };

/** The keys of the running timers on a sheet, in the rules' order. */
export function sheetTimers(state: ColonyState, subject: SheetSubject): Timer[] {
  const wanted = new Set<string>();
  switch (subject.kind) {
    case 'room': {
      const room = state.rooms.find((r) => r.id === subject.roomId);
      if (!room) break;
      wanted.add(`room:${room.id}`);
      for (const j of state.military.queue) if (j.room === room.type) wanted.add(`craft:${j.id}`);
      if (room.type === 'hangar') {
        for (const r of state.ground.repair) wanted.add(`hangar:${r.item}:${r.readyAt}`);
      }
      break;
    }
    case 'colonist': {
      const c = state.colonists.find((x) => x.id === subject.colonistId);
      if (!c) break;
      wanted.add(`heal:${c.id}`);
      // a dropped team walks home together: its one timer is named for the first of them
      const homeAt = c.soldier?.homeAt;
      if (homeAt !== undefined) {
        const first = state.colonists.find((x) => x.soldier?.homeAt === homeAt)!;
        wanted.add(`drop:${first.id}`);
      }
      break;
    }
    case 'hullBay':
      wanted.add(`hull:${subject.bay}`);
      if (subject.bay === 'cryo_bay') wanted.add('thaw');
      else wanted.add('shuttle:1').add('shuttle:2');
      break;
    case 'shuttleBay':
      wanted.add('shuttle:1').add('shuttle:2').add('hull:shuttle_bay');
      break;
    case 'dig':
      wanted.add('dig');
      break;
    case 'settlement':
      wanted.add(`eden:${subject.settlementId}`);
      break;
    case 'research':
      wanted.add(`research:${subject.nodeId}`);
      break;
    case 'mission':
      wanted.add(`squad:${subject.missionId}`);
      break;
  }
  return speedTimers(state).filter((x) => wanted.has(x.key));
}

/** What a timer is, in words. */
export function timerName(state: ColonyState, timer: Pick<Timer, 'key' | 'kind'>): string {
  const [, id = '', extra] = timer.key.split(':');
  switch (timer.kind) {
    case 'build':
    case 'upgrade':
    case 'repair': {
      const room = state.rooms.find((r) => r.id === id);
      return t(`ui.store.timer.${timer.kind}`, { name: room ? roomName(room) : '' });
    }
    case 'dig':
      return state.dig?.section !== undefined
        ? t('ui.store.timer.section', { section: t(`ship.section.${state.dig.section}`) })
        : t('ui.store.timer.dig', { layer: state.dig?.layer ?? 0 });
    case 'eden_build':
      return t('ui.store.timer.eden_build', {
        name: settlementName(id, state.eden.settlements),
      });
    case 'research': {
      const node = getNode(id);
      return t('ui.store.timer.research', { name: node ? t(node.nameKey) : id });
    }
    case 'craft': {
      const job = state.military.queue.find((j) => `craft:${j.id}` === timer.key);
      return t('ui.store.timer.craft', { name: job ? gearName(job.item, job.mark) : '' });
    }
    case 'hull_upgrade':
      return t('ui.store.timer.upgrade', { name: t(`room.${id}.name`) });
    case 'thaw':
      return t('ui.store.timer.thaw');
    case 'healing': {
      const c = state.colonists.find((x) => x.id === id);
      return t('ui.store.timer.healing', { name: c ? fullName(c) : '' });
    }
    case 'hangar_repair': {
      const unit = extra === undefined ? '' : unitName(id);
      return t('ui.store.timer.hangar_repair', { name: unit });
    }
    case 'shuttle_repair':
      return t('ui.store.timer.shuttle_repair', { n: Number(id) });
    case 'shuttle_rebuild':
      return t('ui.store.timer.shuttle_rebuild', { n: Number(id) });
    case 'squad_home':
      return t('ui.store.timer.squad_home');
  }
}

/** A button of a store sheet; `command` says what pressing it asks for. */
export interface StoreButton {
  id: string;
  labelKey: string;
  vars?: Record<string, string | number>;
  enabled: boolean;
  primary?: boolean;
  reasonKey?: string;
  reasonVars?: Record<string, string | number>;
  command:
    | { kind: 'buy'; packId: string }
    | { kind: 'ad'; timer?: string }
    | { kind: 'dispatch'; action: ColonyAction };
}

export interface StoreSheet {
  rows: Row[];
  actions: StoreButton[];
  /** The buttons stand above the figures, so the main one is in view on a small screen. */
  actionsFirst?: boolean;
}

/** Where a purchase or an ad view has got to. */
export type FlowStatus =
  | { kind: 'idle' }
  | { kind: 'waiting' }
  | { kind: 'granted' }
  | { kind: 'pending' }
  | { kind: 'failed'; error: string };

function statusRows(status: FlowStatus): Row[] {
  if (status.kind === 'idle') return [];
  const text = status.kind === 'failed' ? t(status.error) : t(`ui.store.status.${status.kind}`);
  return [{ kind: status.kind === 'failed' ? 'warn' : 'text', text }];
}

const reason = (key: string | undefined): Partial<StoreButton> & { enabled: boolean } =>
  key === undefined ? { enabled: true } : { enabled: false, reasonKey: key };

/** The packs on sale: the configured ones, or the dev provider's where the server says there is a seller. */
export function packsOnSale(state: ColonyState, client: StoreClient | null): readonly CryoPack[] {
  const view = storeView(state);
  if (view.packs.length > 0) return view.packs;
  return view.open && state.store?.buy ? (client?.demoPacks ?? []) : [];
}

/** The Store: null when there is none to show. */
export function storeSheet(
  state: ColonyState,
  minute: number,
  client: StoreClient | null,
  status: FlowStatus,
): StoreSheet | null {
  if (!storeShown(state, minute)) return null;
  const view = storeView(state, minute);
  const rows: Row[] = [
    {
      kind: 'card',
      text: '',
      art: { key: storeKeys.header, banner: true, w: STORE_HEADER.w, h: STORE_HEADER.h },
    },
    { kind: 'title', text: t('ui.store.title') },
    { kind: 'kv', text: t('resource.cryo.name'), value: String(view.cryo) },
    { kind: 'sub', text: t('ui.store.purpose') },
    ...statusRows(status),
    { kind: 'head', text: t('ui.store.packs') },
  ];
  const actions: StoreButton[] = [];
  const packs = packsOnSale(state, client);
  if (packs.length === 0) {
    rows.push({ kind: 'dim', text: t('ui.store.packs_none') });
  }
  packs.forEach((pack, i) => {
    rows.push({
      kind: 'kv',
      text: t(pack.nameKey),
      value: t('ui.store.amount', { n: pack.cryo }),
      art: { key: storeKeys.pack(packStep(i, packs.length)), w: 48, h: 48 },
    });
    const blocked =
      !client || !state.store?.buy
        ? 'colony.error.store_no_provider'
        : status.kind === 'waiting'
          ? 'ui.store.reason.waiting'
          : undefined;
    actions.push({
      id: `buy:${pack.id}`,
      labelKey: 'ui.store.buy',
      vars: { n: pack.cryo },
      ...reason(blocked),
      command: { kind: 'buy', packId: pack.id },
    });
  });

  rows.push({ kind: 'head', text: t('ui.store.free') });
  rows.push({ kind: 'text', text: t('ui.store.free_daily', { n: view.freePerDay }) });
  if (state.campaign.mode === 'story') {
    rows.push({ kind: 'text', text: t('ui.store.free_kindlings') });
  }

  rows.push({ kind: 'head', text: t('ui.store.ad') });
  rows.push({
    kind: 'text',
    text: t('ui.store.ad_text', { n: AD_CRYO }),
    art: { key: storeKeys.ad },
  });
  rows.push({ kind: 'dim', text: t('ui.store.ads_left', { n: view.ads.left, max: AD_DAILY_CAP }) });
  const adWhy =
    view.ads.cryo.refusal ??
    (!client
      ? 'colony.error.store_no_provider'
      : status.kind === 'waiting'
        ? 'ui.store.reason.waiting'
        : undefined);
  actions.push({
    id: 'ad',
    labelKey: 'ui.store.watch',
    vars: { n: AD_CRYO },
    ...reason(adWhy),
    command: { kind: 'ad' },
  });
  return { rows, actions };
}

/** What Confirm would spend and give on a timer right now. */
export function speedOffer(
  state: ColonyState,
  timer: Timer,
): { cost: number; minutes: number; max: number } {
  const max = speedQuote(timer.removable, Number.MAX_SAFE_INTEGER).cost;
  const have = Math.floor(state.resources.cryo);
  const { cost, minutes } = speedQuote(timer.removable, have >= 1 ? Math.min(have, max) : max);
  return { cost, minutes, max };
}

/** The speed-up sheet of one timer: null when there is no store to show. */
export function speedSheet(
  state: ColonyState,
  minute: number,
  key: string,
  client: StoreClient | null,
  status: FlowStatus,
): StoreSheet | null {
  if (!storeShown(state, minute)) return null;
  const title: Row = {
    kind: 'title',
    text: t('ui.store.speed.title'),
    art: { key: storeKeys.speed },
  };
  const timer = speedTimers(state).find((x) => x.key === key);
  if (!timer) {
    return {
      rows: [title, ...statusRows(status), { kind: 'text', text: t('ui.store.speed.gone') }],
      actions: [],
    };
  }
  const offer = speedOffer(state, timer);
  const have = Math.floor(state.resources.cryo);
  const rows: Row[] = [
    title,
    { kind: 'sub', text: timerName(state, timer) },
    ...statusRows(status),
    { kind: 'kv', text: t('ui.store.speed.left'), value: spanText(timer.left), top: true },
  ];
  if (offer.cost > 0) {
    rows.push({
      kind: 'kv',
      text: t('ui.store.speed.becomes'),
      value: spanText(timer.left - offer.minutes),
      top: true,
    });
    rows.push({
      kind: 'kv',
      text: t('ui.store.speed.cost'),
      value: t('ui.store.amount', { n: offer.cost }),
      top: true,
    });
  }
  rows.push({
    kind: 'kv',
    text: t('ui.store.speed.have'),
    value: t('ui.store.amount', { n: have }),
    top: true,
  });
  rows.push({ kind: 'dim', text: t('ui.store.speed.floor') });

  const blocked =
    offer.cost < 1
      ? { enabled: false, reasonKey: 'colony.error.speed_floor' }
      : have < offer.cost
        ? {
            enabled: false,
            reasonKey: 'ui.store.reason.cryo',
            reasonVars: { cost: offer.cost, have },
          }
        : { enabled: true, primary: true };
  const actions: StoreButton[] = [
    {
      id: 'confirm',
      labelKey: offer.cost < 1 ? 'ui.store.speed.button' : 'ui.store.speed.confirm',
      vars: { cost: offer.cost },
      ...blocked,
      command: { kind: 'dispatch', action: { type: 'speedUp', timer: key, cryo: offer.cost } },
    },
  ];
  // a smaller step beside the full one: what a single Cryo-stock buys, where that is less than Confirm spends
  if (!blocked.reasonKey && offer.cost > 1) {
    actions.push({
      id: 'step',
      labelKey: 'ui.store.speed.step',
      vars: { minutes: speedQuote(timer.removable, 1).minutes },
      enabled: true,
      command: { kind: 'dispatch', action: { type: 'speedUp', timer: key, cryo: 1 } },
    });
  }
  const ad = adOffer(state, key, minute);
  const why =
    ad.speed!.refusal ??
    (!client
      ? 'colony.error.store_no_provider'
      : status.kind === 'waiting'
        ? 'ui.store.reason.waiting'
        : undefined);
  actions.push({
    id: 'ad',
    labelKey: ad.speed!.minutes > 0 ? 'ui.store.speed.watch' : 'ui.store.speed.watch_none',
    vars: { minutes: ad.speed!.minutes },
    ...reason(why),
    command: { kind: 'ad', timer: key },
  });
  rows.push({ kind: 'dim', text: t('ui.store.ads_left', { n: ad.left, max: AD_DAILY_CAP }) });
  return { rows, actions, actionsFirst: true };
}
