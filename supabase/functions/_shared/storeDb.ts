// The store's tables, through the service role. Inserts are single statements against unique keys.
// The shapes are those of `StoreDb` and `Grant` in src/shared/store (edge functions cannot import from src);
// tests/store/receipts.test.ts holds this file to them.

declare const Deno: { env: { get(name: string): string | undefined } };

export interface GrantRow {
  id: string;
  kind: 'cryo' | 'ad_speed';
  cryo: number;
  timer?: string;
}

interface Receipt {
  provider: string;
  receiptId: string;
  userId: string;
  slot: number;
  productId: string;
  cryo: number;
}

type Unmatched = Omit<Receipt, 'cryo'>;

interface AdView {
  provider: string;
  viewId: string;
  userId: string;
  slot: number;
  day: number;
  n: number;
  timer: string | null;
  cryo: number;
}

const UNIQUE_VIOLATION = '23505';

/** The switch: the server's own setting, off unless it is exactly "true". */
export const storeEnabled = (): boolean => Deno.env.get('STORE_ENABLED') === 'true';

// deno-lint-ignore no-explicit-any
type Client = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export function storeDb(db: Client) {
  return {
    async insertReceipt(r: Receipt): Promise<'ok' | 'duplicate'> {
      const { error } = await db.from('purchase_receipts').insert({
        provider: r.provider,
        receipt_id: r.receiptId,
        user_id: r.userId,
        slot: r.slot,
        product_id: r.productId,
        cryo: r.cryo,
      });
      if (!error) return 'ok';
      if (error.code === UNIQUE_VIOLATION) return 'duplicate';
      throw error;
    },
    async insertUnmatched(r: Unmatched): Promise<'ok' | 'duplicate'> {
      const { error } = await db.from('unmatched_receipts').insert({
        provider: r.provider,
        receipt_id: r.receiptId,
        user_id: r.userId,
        slot: r.slot,
        product_id: r.productId,
      });
      if (!error) return 'ok';
      if (error.code === UNIQUE_VIOLATION) return 'duplicate';
      throw error;
    },
    async insertAdView(v: AdView): Promise<'ok' | 'duplicate' | 'slot_taken'> {
      const { error } = await db.from('ad_views').insert({
        provider: v.provider,
        view_id: v.viewId,
        user_id: v.userId,
        slot: v.slot,
        day: v.day,
        n: v.n,
        timer: v.timer,
        cryo: v.cryo,
      });
      if (!error) return 'ok';
      if (error.code !== UNIQUE_VIOLATION) throw error;
      // Which key refused it? Nothing was written either way.
      const { data, error: readError } = await db
        .from('ad_views')
        .select('view_id')
        .eq('provider', v.provider)
        .eq('view_id', v.viewId)
        .maybeSingle();
      if (readError) throw readError;
      return data ? 'duplicate' : 'slot_taken';
    },
  };
}

/** Most grants of one table a sync takes; the rest follow at the next. */
export const GRANT_PAGE = 50;

/** A colony's oldest grants not yet marked applied. Call after reading the colony, never before. */
export async function pendingGrants(db: Client, userId: string, slot: number): Promise<GrantRow[]> {
  const page = (table: string, columns: string, key: string) =>
    db
      .from(table)
      .select(columns)
      .eq('user_id', userId)
      .eq('slot', slot)
      .is('applied_at', null)
      .order('created_at')
      .order(key)
      .limit(GRANT_PAGE);
  const receipts = await page('purchase_receipts', 'provider, receipt_id, cryo', 'receipt_id');
  if (receipts.error) throw receipts.error;
  const views = await page('ad_views', 'provider, view_id, cryo, timer', 'view_id');
  if (views.error) throw views.error;
  return [
    ...(receipts.data ?? []).map((r: Client) => ({
      id: JSON.stringify(['r', r.provider, r.receipt_id]),
      kind: 'cryo' as const,
      cryo: r.cryo,
    })),
    ...(views.data ?? []).map((v: Client) => ({
      id: JSON.stringify(['a', v.provider, v.view_id]),
      kind: v.timer ? ('ad_speed' as const) : ('cryo' as const),
      cryo: v.cryo,
      ...(v.timer ? { timer: v.timer } : {}),
    })),
  ];
}

/** Where a grant id's row is. */
function rowOf(id: string): { table: string; key: string; provider: string; value: string } {
  const [type, provider, value] = JSON.parse(id) as [string, string, string];
  return type === 'r'
    ? { table: 'purchase_receipts', key: 'receipt_id', provider, value }
    : { table: 'ad_views', key: 'view_id', provider, value };
}

/** Which of these grant ids the database holds as applied. */
export async function confirmedMarks(db: Client, ids: readonly string[]): Promise<string[]> {
  const out: string[] = [];
  for (const id of ids) {
    const r = rowOf(id);
    const { data, error } = await db
      .from(r.table)
      .select('applied_at')
      .eq('provider', r.provider)
      .eq(r.key, r.value)
      .maybeSingle();
    if (error) throw error;
    if (data?.applied_at) out.push(id);
  }
  return out;
}

/** Mark grants applied, after the colony that holds them has been stored. */
export async function markApplied(db: Client, grants: readonly GrantRow[]): Promise<void> {
  const at = new Date().toISOString();
  for (const g of grants) {
    const r = rowOf(g.id);
    try {
      const { error } = await db
        .from(r.table)
        .update({ applied_at: at })
        .eq('provider', r.provider)
        .eq(r.key, r.value);
      if (error) throw error;
    } catch (err) {
      // Not fatal: the colony records the id, so it is not applied twice, and it is marked next time.
      console.error('mark grant failed', err);
    }
  }
}

export async function adsUsed(db: Client, userId: string, day: number): Promise<number> {
  const { count, error } = await db
    .from('ad_views')
    .select('view_id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('day', day);
  if (error) throw error;
  return count ?? 0;
}

/** The grant ids a stored colony still holds. */
function heldGrants(state: string | null): string[] {
  if (!state) return [];
  const ids = (JSON.parse(state) as { store?: { applied?: unknown } }).store?.applied;
  return Array.isArray(ids) ? (ids as string[]) : [];
}

export interface StoreRead {
  on: boolean;
  buy: boolean;
  ads: boolean;
  adsUsed?: number;
  grants?: GrantRow[];
  marked?: string[];
}

/**
 * What a sync needs from the store. The switch stops selling and spending only, so paid and watched rewards are read
 * with it off too. A store that fails to answer never stops the sync: the grants wait for the next one.
 */
export async function readStore(
  db: Client,
  who: { userId: string; slot: number; day: number; state: string | null },
  flags: { on: boolean; buy: boolean; ads: boolean },
): Promise<StoreRead> {
  const out: StoreRead = { ...flags };
  try {
    if (flags.on) out.adsUsed = await adsUsed(db, who.userId, who.day);
    // Marks first: an id confirmed here cannot come back among the pending ones read after.
    out.marked = await confirmedMarks(db, heldGrants(who.state));
    out.grants = await pendingGrants(db, who.userId, who.slot);
  } catch (err) {
    console.error('store read failed', err);
  }
  return out;
}

/** The optimistic lock of a stored colony: its revision, or its time stamp before the migration has run. */
export const colonyLock = (stored: {
  revision?: number;
  updated_at: string;
}): [string, number | string] =>
  typeof stored.revision === 'number'
    ? ['revision', stored.revision]
    : ['updated_at', stored.updated_at];
