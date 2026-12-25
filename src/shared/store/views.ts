/** What the store's screens read (M4i). Pure views: they change nothing. */
import { AD_CRYO, AD_DAILY_CAP, AD_FIRST_SESSION_MINUTES, CRYO_PACKS } from '../../data/store';
import type { CryoPack } from '../../data/store';
import { CRYO_CAP, CRYO_PER_DAY } from '../../data/colony/balance';
import { pendingEvent } from '../campaign/selectors';
import { dayOf } from '../colony/state';
import type { ColonyErrorKey, ColonyState } from '../colony/types';
import { speedQuote } from './actions';
import { adSpeedMinutes } from './grants';
import { speedTimers } from './timers';
import type { Timer } from './timers';

export interface SpeedUpView extends Timer {
  /** Cryo-stock that would cut it to the floor. */
  maxCryo: number;
  /** Why no speed-up can be bought now; absent: it can, with at least 1 Cryo-stock. */
  refusal?: ColonyErrorKey;
}

/** Every timer a speed-up button may sit on. Empty while the store is off. */
export function speedUpViews(s: ColonyState): SpeedUpView[] {
  // The prologue's trials run on no clock: there is nothing to pay for.
  if (!s.store?.on || s.campaign.opening) return [];
  return speedTimers(s).map(({ key, kind, left, removable }) => {
    const view: SpeedUpView = {
      key,
      kind,
      left,
      removable,
      maxCryo: speedQuote(removable, Number.MAX_SAFE_INTEGER).cost,
    };
    if (removable < 1) view.refusal = 'colony.error.speed_floor';
    else if (s.resources.cryo < 1) view.refusal = 'colony.error.cannot_afford';
    return view;
  });
}

/** Why an ad may not be offered now, whatever it would give. Null: it may. */
export function adRefusal(s: ColonyState, minute: number = s.minute): ColonyErrorKey | null {
  if (!s.store?.on) return 'colony.error.store_off';
  if (!s.store.adsOn) return 'colony.error.store_no_provider';
  const c = s.campaign;
  const firstSession =
    c.mode === 'story' &&
    c.act === 1 &&
    c.chapter <= 1 &&
    minute - c.chapterStartedAt < AD_FIRST_SESSION_MINUTES;
  if (c.opening || c.mode === 'unstarted' || firstSession) return 'colony.error.ad_first_session';
  const fighting =
    s.missions.some((m) => m.status === 'in_battle') ||
    s.aegis.attacks.some((a) => a.status === 'in_battle');
  if (fighting) return 'colony.error.ad_battle';
  if (s.vault.incidents.length > 0) return 'colony.error.ad_incident';
  if (pendingEvent(s)) return 'colony.error.ad_story';
  if (adsLeft(s, minute) < 1) return 'colony.error.ad_cap';
  return null;
}

/** Ads left on the server's day of `minute`. */
export function adsLeft(s: ColonyState, minute: number = s.minute): number {
  const ads = s.store?.ads;
  return AD_DAILY_CAP - (ads && ads.day === dayOf(minute) ? ads.used : 0);
}

export interface AdOfferView {
  left: number;
  /** The Cryo-stock reward. */
  cryo: { amount: number; refusal?: ColonyErrorKey };
  /** The speed-up reward for the timer asked about. */
  speed?: { key: string; minutes: number; refusal?: ColonyErrorKey };
}

export function adOffer(s: ColonyState, timerKey?: string, minute: number = s.minute): AdOfferView {
  const why = adRefusal(s, minute);
  const out: AdOfferView = { left: adsLeft(s, minute), cryo: { amount: AD_CRYO } };
  if (why) out.cryo.refusal = why;
  else if (s.resources.cryo >= CRYO_CAP) out.cryo.refusal = 'colony.error.storage_full';
  if (timerKey !== undefined) {
    const timer = speedTimers(s).find((t) => t.key === timerKey);
    const minutes = timer ? adSpeedMinutes(timer) : 0;
    out.speed = { key: timerKey, minutes };
    if (why) out.speed.refusal = why;
    else if (!timer) out.speed.refusal = 'colony.error.speed_no_timer';
    else if (minutes < 1) out.speed.refusal = 'colony.error.speed_floor';
  }
  return out;
}

export interface StoreView {
  open: boolean;
  /** Why the store is shut. */
  refusal?: ColonyErrorKey;
  cryo: number;
  /** The free Cryo-stock a day the game gives anyway. */
  freePerDay: number;
  /** Packs for sale: none without a payment verifier, and none until packs are configured. */
  packs: readonly CryoPack[];
  ads: AdOfferView;
}

export function storeView(s: ColonyState, minute: number = s.minute): StoreView {
  const open = !!s.store?.on;
  const out: StoreView = {
    open,
    cryo: Math.floor(s.resources.cryo),
    freePerDay: CRYO_PER_DAY,
    packs: open && s.store?.buy ? CRYO_PACKS.filter((p) => !p.retired) : [],
    ads: adOffer(s, undefined, minute),
  };
  if (!open) out.refusal = 'colony.error.store_off';
  return out;
}
