/**
 * The server's store: its switch, and the two request handlers behind the edge functions (a purchase receipt, a
 * rewarded ad's callback). Provider neutral: a `StoreVerifier` turns a provider's request into facts, and with none
 * configured every request is refused. All I/O goes through `StoreDb`, whose inserts must be atomic unique-key
 * inserts: that, not a check before a write, is what makes a receipt or a view count once.
 */
import { AD_CRYO, AD_DAILY_CAP, CRYO_PACKS } from '../../data/store';
import type { CryoPack } from '../../data/store';
import { MINUTES_PER_DAY } from '../colony/state';
import type { ColonyState } from '../colony/types';
import type { Grant } from './types';

/** What the server tells the rules about the store. Everything is off unless it says otherwise. */
export interface ServerStore {
  /** The switch. */
  on: boolean;
  /** A purchase verifier is configured. */
  buy?: boolean;
  /** An ad verifier is configured. */
  ads?: boolean;
  /** Verified ad views of this user on the server's day. */
  adsUsed?: number;
  /** This colony's grants not yet marked applied, oldest first and at most a page of them. */
  grants?: readonly Grant[];
  /** Grant ids the colony still holds whose mark the database has confirmed. */
  marked?: readonly string[];
}

/** Write the server's switch into the colony (in place). Off leaves a colony that never had the store untouched. */
export function setStore(s: ColonyState, server: ServerStore | undefined, minute: number): void {
  if (server?.on) {
    const next = { ...s.store, on: true as const };
    if (server.buy) next.buy = true;
    else delete next.buy;
    if (server.ads) next.adsOn = true;
    else delete next.adsOn;
    if (server.adsUsed !== undefined) {
      next.ads = { day: Math.floor(minute / MINUTES_PER_DAY), used: server.adsUsed };
    }
    s.store = next;
  } else if (s.store) {
    delete s.store.on;
    delete s.store.buy;
    delete s.store.adsOn;
    delete s.store.ads;
    if (Object.keys(s.store).length === 0) delete s.store;
  }
}

/** A provider's request as it arrived. */
export interface ProviderRequest {
  method: string;
  url: string;
  headers: Readonly<Record<string, string>>;
  body: string;
  /** The signed-in player, when the request carried their session. */
  userId: string | null;
}

export interface VerifiedReceipt {
  userId: string;
  slot: number;
  /** The provider's own id for this purchase: granted once. */
  receiptId: string;
  /** A `CryoPack.id`. */
  productId: string;
}

export interface VerifiedAdView {
  userId: string;
  slot: number;
  /** The provider's own id for this view: rewarded once. */
  viewId: string;
  /** What the player chose before watching; absent: Cryo-stock. */
  timer?: string;
}

/**
 * The one thing a payment or ad provider must supply. It must check the provider's proof itself (signature or a call
 * back to the provider) and resolve null for anything it cannot prove. There is no implementation in the product.
 */
export interface StoreVerifier {
  readonly provider: string;
  verifyReceipt(request: ProviderRequest): Promise<VerifiedReceipt | null>;
  verifyAdView(request: ProviderRequest): Promise<VerifiedAdView | null>;
}

export interface ReceiptRow extends VerifiedReceipt {
  provider: string;
  cryo: number;
}

export interface AdViewRow {
  provider: string;
  viewId: string;
  userId: string;
  slot: number;
  /** The server's (UTC) day, and which of the day's views this is (1 to the cap): together unique per user. */
  day: number;
  n: number;
  timer: string | null;
  cryo: number;
}

/** A verified receipt that cannot be turned into a grant: kept for someone to settle by hand. */
export interface UnmatchedReceiptRow {
  provider: string;
  receiptId: string;
  userId: string;
  slot: number;
  productId: string;
}

export interface StoreDb {
  insertUnmatched(row: UnmatchedReceiptRow): Promise<'ok' | 'duplicate'>;
  /** `duplicate`: this provider and receipt id are already there (nothing written). */
  insertReceipt(row: ReceiptRow): Promise<'ok' | 'duplicate'>;
  /** `duplicate`: this view is already there; `slot_taken`: (user, day, n) is. Nothing written either way. */
  insertAdView(row: AdViewRow): Promise<'ok' | 'duplicate' | 'slot_taken'>;
}

export interface StoreHandlerEnv {
  enabled: boolean;
  verifier: StoreVerifier | null;
  db: StoreDb;
  packs?: readonly CryoPack[];
}

export interface StoreReply {
  status: number;
  body: { granted: boolean; duplicate?: true; held?: true; error?: string };
}

const refuse = (status: number, error: string): StoreReply => ({
  status,
  body: { granted: false, error },
});
const granted: StoreReply = { status: 200, body: { granted: true } };
/** A replay is answered as a success, so a provider stops retrying. */
const already: StoreReply = { status: 200, body: { granted: false, duplicate: true } };

const validId = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= 512;
const validSlot = (v: unknown): boolean => v === 0 || v === 1 || v === 2;

/**
 * A provider's receipt. The switch does not reach it: it stops selling and spending, and money already paid is always
 * recorded. A verifier that throws is a server error, so the provider sends it again. A verified receipt that names no
 * pack, player or slot we know is kept for manual handling.
 */
export async function handleReceipt(
  env: StoreHandlerEnv,
  request: ProviderRequest,
): Promise<StoreReply> {
  if (!env.verifier) return refuse(503, 'colony.error.store_no_provider');
  let v: VerifiedReceipt | null;
  try {
    v = await env.verifier.verifyReceipt(request);
  } catch (err) {
    console.error('receipt verifier failed', err);
    return refuse(502, 'colony.error.store_unverified');
  }
  if (!v || !validId(v.receiptId)) return refuse(400, 'colony.error.store_unverified');
  const provider = env.verifier.provider;
  const known = validId(v.userId) && validSlot(v.slot);
  const pack = known ? (env.packs ?? CRYO_PACKS).find((p) => p.id === v.productId) : undefined;
  if (!pack) {
    const result = await env.db.insertUnmatched({
      provider,
      receiptId: v.receiptId,
      userId: String(v.userId ?? '').slice(0, 512),
      slot: Number.isInteger(v.slot) ? v.slot : -1,
      productId: String(v.productId ?? '').slice(0, 512),
    });
    console.error('receipt held for manual handling', provider, v.receiptId);
    if (!known) return refuse(400, 'colony.error.store_unverified');
    // Recorded, so the provider may stop sending it.
    return {
      status: 200,
      body: {
        granted: false,
        held: true,
        error: 'colony.error.store_unknown_pack',
        ...(result === 'duplicate' ? { duplicate: true as const } : {}),
      },
    };
  }
  const result = await env.db.insertReceipt({
    provider,
    receiptId: v.receiptId,
    userId: v.userId,
    slot: v.slot,
    productId: pack.id,
    cryo: pack.cryo,
  });
  return result === 'ok' ? granted : already;
}

export async function handleAdView(
  env: StoreHandlerEnv,
  request: ProviderRequest,
  serverMs: number,
): Promise<StoreReply> {
  if (!env.enabled) return refuse(403, 'colony.error.store_off');
  if (!env.verifier) return refuse(503, 'colony.error.store_no_provider');
  let v: VerifiedAdView | null;
  try {
    v = await env.verifier.verifyAdView(request);
  } catch (err) {
    console.error('ad verifier failed', err);
    return refuse(502, 'colony.error.store_unverified');
  }
  if (!v || !validId(v.viewId) || !validId(v.userId) || !validSlot(v.slot)) {
    return refuse(400, 'colony.error.store_unverified');
  }
  const day = Math.floor(serverMs / 60_000 / MINUTES_PER_DAY);
  const timer = typeof v.timer === 'string' && v.timer.length <= 64 ? v.timer : null;
  // Take the first free place of the day's five; the unique key decides who gets it.
  for (let n = 1; n <= AD_DAILY_CAP; n++) {
    const result = await env.db.insertAdView({
      provider: env.verifier.provider,
      viewId: v.viewId,
      userId: v.userId,
      slot: v.slot,
      day,
      n,
      timer,
      cryo: AD_CRYO,
    });
    if (result === 'ok') return granted;
    if (result === 'duplicate') return already;
  }
  return refuse(429, 'colony.error.ad_cap');
}
