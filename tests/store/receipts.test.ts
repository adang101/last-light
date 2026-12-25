import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CRYO_PACKS } from '../../src/data/store';
import { createColony, serializeColony } from '../../src/shared/colony/state';
import { processSync } from '../../src/shared/colony/sync';
import type { ColonyRow } from '../../src/shared/colony/sync';
import { handleReceipt } from '../../src/shared/store/server';
import type { StoreHandlerEnv } from '../../src/shared/store/server';
import type { Grant } from '../../src/shared/store/types';
import { purchaseVerifier, adVerifier } from '../../supabase/functions/_shared/verifier';
import { markApplied, pendingGrants, storeDb } from '../../supabase/functions/_shared/storeDb';
import { fakeVerifier, memoryDb, signed, START, unsigned } from './helpers';

const PACKS = [{ id: 'test_pack', nameKey: 'test', cryo: 100 }];
const MS = 60_000;
const receipt = (id: string) =>
  signed({ userId: 'u1', slot: 0, receiptId: id, productId: 'test_pack' });
const env = (over: Partial<StoreHandlerEnv> = {}) => {
  const mem = memoryDb();
  const e: StoreHandlerEnv = {
    enabled: true,
    verifier: fakeVerifier,
    db: mem.db,
    packs: PACKS,
    ...over,
  };
  return { e, mem };
};

const colony = (): ColonyRow => {
  const s = createColony(1, START);
  return { state: serializeColony(s), minute: START, seq: 0, version: s.version };
};
const sync = (row: ColonyRow, grants: Grant[]) =>
  processSync(row, { slot: 0, op: 'load' }, START * MS, 1, { on: true, grants });

describe('purchase receipts', () => {
  it('has nothing for sale and no provider until both are configured', async () => {
    expect(CRYO_PACKS).toEqual([]);
    expect(purchaseVerifier).toBeNull();
    expect(adVerifier).toBeNull();
    const none = env({ verifier: purchaseVerifier as null });
    expect((await handleReceipt(none.e, receipt('r1'))).body.error).toBe(
      'colony.error.store_no_provider',
    );
    const unsold = env({ packs: undefined });
    expect((await handleReceipt(unsold.e, receipt('r1'))).body.error).toBe(
      'colony.error.store_unknown_pack',
    );
    expect(none.mem.receipts.size + unsold.mem.receipts.size).toBe(0);
  });

  it('is refused with the switch off, unverified, or for a bad slot, and writes nothing', async () => {
    const off = env({ enabled: false });
    expect(await handleReceipt(off.e, receipt('r1'))).toMatchObject({ status: 403 });
    const { e, mem } = env();
    for (const bad of [
      unsigned({ userId: 'u1', slot: 0, receiptId: 'r1', productId: 'test_pack' }),
      signed({ userId: 'u1', slot: 7, receiptId: 'r1', productId: 'test_pack' }),
      signed({ userId: 'u1', slot: 0, productId: 'test_pack' }),
      { ...receipt('r1'), body: 'not json' },
    ]) {
      expect((await handleReceipt(e, bad)).body.error).toBe('colony.error.store_unverified');
    }
    expect(off.mem.receipts.size + mem.receipts.size).toBe(0);
  });

  it('records a receipt once, replayed or sent twice at the same moment', async () => {
    const { e, mem } = env();
    const together = await Promise.all(
      Array.from({ length: 8 }, () => handleReceipt(e, receipt('r1'))),
    );
    expect(together.filter((r) => r.body.granted)).toHaveLength(1);
    expect(together.every((r) => r.status === 200)).toBe(true);
    expect((await handleReceipt(e, receipt('r1'))).body).toEqual({
      granted: false,
      duplicate: true,
    });
    expect(mem.receipts.size).toBe(1);
    // the amount is the pack's, never the request's
    await handleReceipt(
      e,
      signed({ userId: 'u1', slot: 0, receiptId: 'r2', productId: 'test_pack', cryo: 9999 }),
    );
    expect([...mem.receipts.values()].map((r) => r.cryo)).toEqual([100, 100]);
  });

  it('adds the Cryo-stock to the colony once, even when the mark is lost', () => {
    const g: Grant = { id: 'g1', kind: 'cryo', cryo: 100 };
    const first = sync(colony(), [g, g]);
    expect(first.response.state.resources.cryo).toBe(125);
    // the mark was lost: the grant comes back, and again
    const second = sync(first.row, [g]);
    const third = sync(second.row, [g, { id: 'g2', kind: 'cryo', cryo: 100 }]);
    expect(second.response.state.resources.cryo).toBe(125);
    expect(third.response.state.resources.cryo).toBe(225);
    // once marked it stops coming, and the colony forgets the id
    expect(sync(third.row, []).response.state.store?.applied).toBeUndefined();
    // a sync without the store's list forgets nothing
    const quiet = processSync(third.row, { slot: 0, op: 'load' }, START * MS, 1);
    expect(quiet.response.state.store?.applied).toEqual(['g1', 'g2']);
  });

  it('adds a purchase in full above the storage cap', () => {
    const res = sync(colony(), [{ id: 'big', kind: 'cryo', cryo: 600 }]);
    expect(res.response.state.resources.cryo).toBe(625);
  });
});

/** A stand-in for the two tables behind the edge adapter: enough of the query builder, with the unique keys. */
function fakeClient() {
  const tables: Record<string, Record<string, unknown>[]> = { purchase_receipts: [], ad_views: [] };
  const clash = (table: string, row: Record<string, unknown>) =>
    tables[table]!.some((x) =>
      table === 'purchase_receipts'
        ? x.provider === row.provider && x.receipt_id === row.receipt_id
        : (x.provider === row.provider && x.view_id === row.view_id) ||
          (x.user_id === row.user_id && x.day === row.day && x.n === row.n),
    );
  const from = (table: string) => {
    const filters: [string, unknown][] = [];
    let patch: object | null = null;
    const rows = () =>
      tables[table]!.filter((r) => filters.every(([k, v]) => (r[k] ?? null) === v));
    const q = {
      insert: async (row: Record<string, unknown>) => {
        if (clash(table, row)) return { error: { code: '23505' } };
        tables[table]!.push({ ...row });
        return { error: null };
      },
      select: () => q,
      update: (p: object) => ((patch = p), q),
      eq: (k: string, v: unknown) => (filters.push([k, v]), q),
      is: (k: string, v: unknown) => (filters.push([k, v]), q),
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (done: (v: unknown) => unknown) => {
        const found = rows();
        if (patch) for (const r of found) Object.assign(r, patch);
        return done({ data: found, error: null });
      },
    };
    return q;
  };
  return { from };
}

describe('the edge adapter and the tables', () => {
  it('turns unique violations into duplicates and places, and marks grants applied', async () => {
    const client = fakeClient();
    const db = storeDb(client);
    const e: StoreHandlerEnv = { enabled: true, verifier: fakeVerifier, db, packs: PACKS };
    expect((await handleReceipt(e, receipt('r1'))).body.granted).toBe(true);
    expect((await handleReceipt(e, receipt('r1'))).body.duplicate).toBe(true);
    const view = {
      provider: 'fake',
      viewId: 'v1',
      userId: 'u1',
      slot: 0,
      day: 1,
      n: 1,
      timer: null,
      cryo: 5,
    };
    expect(await db.insertAdView(view)).toBe('ok');
    expect(await db.insertAdView({ ...view, n: 2 })).toBe('duplicate');
    expect(await db.insertAdView({ ...view, viewId: 'v2' })).toBe('slot_taken');
    const grants = await pendingGrants(client, 'u1', 0);
    expect(grants.map((g) => [g.kind, g.cryo])).toEqual([
      ['cryo', 100],
      ['cryo', 5],
    ]);
    await markApplied(client, grants);
    expect(await pendingGrants(client, 'u1', 0)).toEqual([]);
  });

  it('gives clients no write access and keys every receipt and view uniquely', () => {
    const dir = 'supabase/migrations';
    const file = readdirSync(dir).find((f) => f.includes('m4i'))!;
    const sql = readFileSync(`${dir}/${file}`, 'utf8').replace(/--.*$/gm, '').toLowerCase();
    expect(sql).toContain('primary key (provider, receipt_id)');
    expect(sql).toContain('primary key (provider, view_id)');
    expect(sql).toContain('unique (user_id, day, n)');
    expect(sql).toContain('check (n between 1 and 5)');
    for (const t of ['purchase_receipts', 'ad_views']) {
      expect(sql).toContain(`alter table public.${t} enable row level security`);
      expect(sql).toContain(`revoke all on public.${t} from anon, authenticated`);
    }
    expect(sql).not.toMatch(/\bgrant\b|create policy|disable row level/);
  });

  it('cannot reach the fake verifier from anything that is deployed', () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
        d.isDirectory() ? walk(`${dir}/${d.name}`) : [`${dir}/${d.name}`],
      );
    for (const file of [...walk('supabase/functions'), ...walk('src')]) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/fakeVerifier|from '[^']*tests\//);
    }
  });
});
