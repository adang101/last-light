/**
 * A pretend provider and server ledger for the dev switch (see `devStore.ts`), loaded only there. Purchases and ad
 * views run through the server's own handlers, so what the screens show follows the real rules; nothing is paid,
 * shown or kept beyond the page.
 */
import type { CryoPack } from '../../data/store';
import { handleAdView, handleReceipt } from '../../shared/store';
import type { Grant, ServerStore, StoreHandlerEnv, StoreReply } from '../../shared/store';
import type { StoreClient, StoreResult } from './client';
import type { DevStoreMode } from './devStore';

export const DEMO_PACKS: readonly CryoPack[] = [
  { id: 'demo.1', nameKey: 'ui.store.pack.demo1', cryo: 50 },
  { id: 'demo.2', nameKey: 'ui.store.pack.demo2', cryo: 150 },
  { id: 'demo.3', nameKey: 'ui.store.pack.demo3', cryo: 350 },
  { id: 'demo.4', nameKey: 'ui.store.pack.demo4', cryo: 800 },
];

export interface FakeStore {
  /** What the server would tell the rules on the next sync. */
  server(): ServerStore;
  /** The colony holding these grants is stored. */
  stored(): void;
  client: StoreClient | null;
}

export function fakeStore(
  mode: DevStoreMode,
  now: () => number = Date.now,
  delayMs = 600,
): FakeStore {
  const pending: Grant[] = [];
  const marked: string[] = [];
  const receipts = new Set<string>();
  const views = new Set<string>();
  const places = new Set<string>();
  let n = 0;
  const day = () => Math.floor(now() / 86_400_000);
  const env: StoreHandlerEnv = {
    enabled: true,
    packs: DEMO_PACKS,
    verifier: {
      provider: 'dev',
      verifyReceipt: async (r) => JSON.parse(r.body),
      verifyAdView: async (r) => JSON.parse(r.body),
    },
    db: {
      insertUnmatched: async () => 'ok',
      insertReceipt: async (row) => {
        if (receipts.has(row.receiptId)) return 'duplicate';
        receipts.add(row.receiptId);
        pending.push({ id: row.receiptId, kind: 'cryo', cryo: row.cryo });
        return 'ok';
      },
      insertAdView: async (row) => {
        if (views.has(row.viewId)) return 'duplicate';
        if (places.has(`${row.day}.${row.n}`)) return 'slot_taken';
        views.add(row.viewId);
        places.add(`${row.day}.${row.n}`);
        pending.push(
          row.timer === null
            ? { id: row.viewId, kind: 'cryo', cryo: row.cryo }
            : { id: row.viewId, kind: 'ad_speed', cryo: 0, timer: row.timer },
        );
        return 'ok';
      },
    },
  };
  const send = async (
    handle: (body: string) => Promise<StoreReply>,
    facts: object,
  ): Promise<StoreResult> => {
    await new Promise((r) => setTimeout(r, delayMs));
    const reply = await handle(JSON.stringify(facts));
    if (reply.body.granted || reply.body.duplicate) return { status: 'granted' };
    if (reply.body.held) return { status: 'pending' };
    return { status: 'failed', error: reply.body.error ?? 'colony.error.store_unverified' };
  };
  const request = (body: string) => ({
    method: 'POST',
    url: '',
    headers: {},
    body,
    userId: 'dev',
  });
  const id = () => `dev-${now()}-${++n}`;
  const client: StoreClient = {
    demoPacks: DEMO_PACKS,
    buy: (slot, packId) =>
      send((body) => handleReceipt(env, request(body)), {
        userId: 'dev',
        slot,
        receiptId: id(),
        productId: packId,
      }),
    watchAd: (slot, timer) =>
      send((body) => handleAdView(env, request(body), now()), {
        userId: 'dev',
        slot,
        viewId: id(),
        ...(timer === undefined ? {} : { timer }),
      }),
  };
  return {
    server: () => {
      const today = [...places].filter((p) => p.startsWith(`${day()}.`)).length;
      return {
        on: true,
        ...(mode === 'fake' ? { buy: true, ads: true } : {}),
        adsUsed: today,
        grants: [...pending],
        marked: [...marked],
      };
    },
    stored: () => {
      marked.splice(0, marked.length, ...pending.splice(0).map((g) => g.id));
    },
    client: mode === 'fake' ? client : null,
  };
}
