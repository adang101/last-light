// Edge function `colony-sync`: the server owns colony time. It authenticates the caller, loads their
// colony, runs the shared rules (bundled into ../_shared/colony.js) and stores the result.
// All logic lives in processSync; this file only does I/O.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SyncError, listSlots, parseColonyRequest, processSync } from '../_shared/colony.js';
import { colonyLock, markApplied, readStore, storeEnabled } from '../_shared/storeDb.ts';
import { adVerifier, purchaseVerifier } from '../_shared/verifier.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const authHeader = req.headers.get('Authorization') ?? '';
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: auth, error: authError } = await caller.auth.getUser();
    if (authError || !auth.user) return json({ error: 'not signed in' }, 401);
    const userId = auth.user.id;

    const request = parseColonyRequest(await req.json().catch(() => null));
    const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });
    if (request.op === 'list') {
      const { data: rows, error } = await db
        .from('colonies')
        .select('slot, state, minute, seq, version, updated_at')
        .eq('user_id', userId);
      if (error) throw error;
      const bySlot = new Map();
      for (const r of rows ?? []) bySlot.set(r.slot, { ...r, updatedMs: Date.parse(r.updated_at) });
      return json(listSlots(bySlot, Date.now()));
    }
    if (request.op === 'delete') {
      const { error } = await db
        .from('colonies')
        .delete()
        .eq('user_id', userId)
        .eq('slot', request.slot);
      if (error) throw error;
      return json({ deleted: true, slot: request.slot });
    }
    const { data: stored, error: readError } = await db
      .from('colonies')
      // Every column, so this works before the revision column exists too.
      .select('*')
      .eq('user_id', userId)
      .eq('slot', request.slot)
      .maybeSingle();
    if (readError) throw readError;

    const serverMs = Date.now();
    const seed = Math.floor(Math.random() * 0x7fffffff) + 1;
    // The store (M4i): the switch is this server's. Grants are read after the colony (the order `applyGrants`
    // relies on).
    const store = await readStore(
      db,
      {
        userId,
        slot: request.slot,
        day: Math.floor(serverMs / 86_400_000),
        state: stored?.state ?? null,
      },
      { on: storeEnabled(), buy: purchaseVerifier !== null, ads: adVerifier !== null },
    );
    const { row, response } = processSync(stored ?? null, request, serverMs, seed, store, () =>
      Date.now(),
    );
    const now = new Date(serverMs).toISOString();

    if (stored) {
      // Optimistic lock: a concurrent request that stored first makes this one fail with 409.
      const { data: updated, error } = await db
        .from('colonies')
        .update({ ...row, updated_at: now })
        .eq('user_id', userId)
        .eq('slot', request.slot)
        .eq(...colonyLock(stored))
        .select('id');
      if (error) throw error;
      if (!updated || updated.length === 0) return json({ error: 'conflict, retry' }, 409);
    } else {
      const { error } = await db
        .from('colonies')
        .insert({ ...row, user_id: userId, slot: request.slot, updated_at: now });
      if (error) {
        if (error.code === '23505') return json({ error: 'conflict, retry' }, 409);
        throw error;
      }
    }
    // Only now that the colony holding them is stored.
    if (store.grants) await markApplied(db, store.grants);
    if (response.battleFlags) {
      console.warn('unproven battle', userId, request.slot, JSON.stringify(response.battleFlags));
    }
    return json(response);
  } catch (err) {
    if (err instanceof SyncError) return json({ error: err.message }, err.status);
    console.error('colony-sync failed', err);
    return json({ error: 'internal error' }, 500);
  }
});
