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

/** A colony's grants not yet marked applied. Call after reading the colony, never before. */
export async function pendingGrants(db: Client, userId: string, slot: number): Promise<GrantRow[]> {
  const receipts = await db
    .from('purchase_receipts')
    .select('provider, receipt_id, cryo')
    .eq('user_id', userId)
    .eq('slot', slot)
    .is('applied_at', null);
  if (receipts.error) throw receipts.error;
  const views = await db
    .from('ad_views')
    .select('provider, view_id, cryo, timer')
    .eq('user_id', userId)
    .eq('slot', slot)
    .is('applied_at', null);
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

/** Mark grants applied, after the colony that holds them has been stored. */
export async function markApplied(db: Client, grants: readonly GrantRow[]): Promise<void> {
  const at = new Date().toISOString();
  for (const g of grants) {
    const [type, provider, id] = JSON.parse(g.id) as [string, string, string];
    const table = type === 'r' ? 'purchase_receipts' : 'ad_views';
    const key = type === 'r' ? 'receipt_id' : 'view_id';
    const { error } = await db
      .from(table)
      .update({ applied_at: at })
      .eq('provider', provider)
      .eq(key, id);
    // Not fatal: the colony records the id, so it is not applied twice, and it is marked next time.
    if (error) console.error('mark grant failed', error);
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
