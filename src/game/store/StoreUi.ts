/**
 * The store's screens (M4i): the Store sheet, the speed-up sheet and the buttons other sheets carry for their timers.
 * The words and numbers come from `model.ts`; a purchase or an ad view goes to the provider's `StoreClient`, and what
 * it gave arrives from the server with the next sync.
 */
import { t } from '../../i18n';
import type { ColonyAction, ColonyErrorKey, ColonyState } from '../../shared/colony';
import { speedTimers } from '../../shared/store';
import type { PanelAction } from '../colony/interaction';
import type { AfterAction } from '../squads/afterAction';
import { DPR } from '../ui/display';
import { packStep, storeKeys, PACK_STEPS } from './art';
import { ensureStoreArt, releaseStoreArt } from './artSource';
import { storeClient, type StoreResult } from './client';
import {
  packsOnSale,
  sheetTimers,
  speedSheet,
  storeSheet,
  storeShown,
  timerName,
  type FlowStatus,
  type SheetSubject,
  type StoreButton,
  type StoreSheet,
} from './model';

export interface StoreHost {
  scene: Phaser.Scene;
  slot: number;
  state(): ColonyState;
  nowMinute(): number;
  openInfo(after: AfterAction): void;
  refreshSheet(): void;
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  /** Ask the server now: a grant arrives with a sync. */
  sync(): Promise<void>;
  say(line: string): void;
}

export class StoreUi {
  private status: FlowStatus = { kind: 'idle' };
  /** A purchase or an ad is with the provider: it outlives the sheet it was asked from. */
  private inFlight = false;
  /** What the open sheet is: the Store, or a timer's key. */
  private open: 'store' | { timer: string } | null = null;

  constructor(private readonly host: StoreHost) {}

  shown(): boolean {
    return storeShown(this.host.state(), this.host.nowMinute());
  }

  /** The sheet on screen (dev hook). */
  get debug(): { open: 'store' | { timer: string } | null; status: FlowStatus['kind'] } {
    return { open: this.open, status: this.status.kind };
  }

  openStore(): void {
    this.present('store');
  }

  openSpeed(timer: string): void {
    this.present({ timer });
  }

  /** The speed-up buttons of a sheet about `subject`: one per running timer, none with no store to show. */
  buttons(subject: SheetSubject): PanelAction[] {
    if (!this.shown()) return [];
    const state = this.host.state();
    const timers = sheetTimers(state, subject);
    return timers.map((timer) => {
      ensureStoreArt(this.host.scene, storeKeys.speed, DPR);
      return {
        id: `speed:${timer.key}`,
        ...(timers.length === 1
          ? { labelKey: 'ui.store.speed.button' }
          : {
              labelKey: 'ui.store.speed.button_named',
              vars: { name: timerName(state, timer) },
            }),
        enabled: true,
        small: true,
        icon: storeKeys.speed,
        onClick: () => this.openSpeed(timer.key),
      };
    });
  }

  private sheet(): StoreSheet | null {
    const state = this.host.state();
    const minute = this.host.nowMinute();
    const scene = this.host.scene;
    if (this.open === null) return null;
    if (this.open === 'store') {
      const sheet = storeSheet(state, minute, storeClient(), this.status);
      if (!sheet) return null;
      const count = packsOnSale(state, storeClient()).length;
      ensureStoreArt(scene, storeKeys.header, DPR);
      for (let i = 0; i < Math.min(count, PACK_STEPS.length * 2); i++) {
        ensureStoreArt(scene, storeKeys.pack(packStep(i, count)), DPR);
      }
      ensureStoreArt(scene, storeKeys.ad, DPR);
      return sheet;
    }
    ensureStoreArt(scene, storeKeys.speed, DPR);
    return speedSheet(state, minute, this.open.timer, storeClient(), this.status);
  }

  private present(what: 'store' | { timer: string }): void {
    if (!this.shown()) return;
    this.status = this.inFlight ? { kind: 'waiting' } : { kind: 'idle' };
    this.open = what;
    const after: AfterAction = {
      missionId: '',
      toast: '',
      tone: 'dim',
      opens: 'store',
      rows: [],
      live: () => this.sheet()?.rows ?? [],
      actions: () => (this.sheet()?.actions ?? []).map((a) => this.toAction(a)),
      onClose: () => {
        // another store sheet may be taking this one's place: what it draws is made again
        releaseStoreArt(this.host.scene);
      },
    };
    const first = this.sheet();
    this.host.openInfo({
      ...after,
      rows: first?.rows ?? [],
      ...(first?.actionsFirst ? { actionsFirst: true } : {}),
    });
  }

  private toAction(a: StoreButton): PanelAction {
    const { command, ...rest } = a;
    return { ...rest, onClick: () => this.run(command) };
  }

  private run(command: StoreButton['command']): void {
    const client = storeClient();
    switch (command.kind) {
      case 'dispatch': {
        if (command.action.type !== 'speedUp' || typeof this.open !== 'object' || !this.open)
          return;
        const timer = sheetTimerName(this.host.state(), command.action.timer);
        if (this.host.dispatch(command.action) === null) {
          this.host.say(t('ui.store.speed.done', { name: timer }));
        }
        this.host.refreshSheet();
        return;
      }
      case 'buy':
        if (client) void this.ask(() => client.buy(this.host.slot, command.packId));
        return;
      case 'ad':
        if (client) void this.ask(() => client.watchAd(this.host.slot, command.timer));
        return;
    }
  }

  private async ask(request: () => Promise<StoreResult>): Promise<void> {
    if (this.inFlight) return;
    this.inFlight = true;
    this.status = { kind: 'waiting' };
    this.host.refreshSheet();
    let result: StoreResult;
    try {
      result = await request();
      if (result.status === 'granted') await this.host.sync();
    } catch (err) {
      console.warn('[store] the request failed', err);
      result = { status: 'failed', error: 'colony.error.store_unverified' };
    }
    this.inFlight = false;
    this.status =
      result.status === 'failed'
        ? { kind: 'failed', error: result.error }
        : { kind: result.status };
    if (this.open !== null) this.host.refreshSheet();
  }
}

/** A timer's name before it is sped up (it may finish with the press). */
function sheetTimerName(state: ColonyState, key: string): string {
  const timer = speedTimers(state).find((x) => x.key === key);
  return timer ? timerName(state, timer) : '';
}
