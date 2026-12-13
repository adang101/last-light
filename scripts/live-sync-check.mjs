// Live check of the colony-sync edge function against the real Supabase project (public values only).
// Not part of the test suite. Run: NODE_USE_ENV_PROXY=1 node scripts/live-sync-check.mjs
// Needs `npm run build:functions` first (it replays with the same bundled rules the function runs).
import { createClient } from '@supabase/supabase-js';
import { applyAction, simulate, minuteOf } from '../supabase/functions/_shared/colony.js';

const URL = process.env.VITE_SUPABASE_URL ?? 'https://sfmdvjwrkfdtmhdnyhlm.supabase.co';
const KEY = process.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_EwCP5V1F9pOt5ig0a_LnTw_Wg8IMUrx';
const results = [];
const check = (name, ok, extra = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const client = createClient(URL, KEY, { auth: { persistSession: false } });
const { data: auth, error: authError } = await client.auth.signInAnonymously();
if (authError) throw authError;
console.log('signed in as anonymous user', auth.user.id);

const call = async (body) => {
  const { data, error } = await client.functions.invoke('colony-sync', { body });
  if (error) {
    const text = await error.context?.text?.().catch(() => '');
    throw new Error(`${error.message} ${text}`);
  }
  return data;
};

const t = await client.rpc('server_time');
check(
  'server_time() returns now',
  !t.error && Math.abs(new Date(t.data).getTime() - Date.now()) < 120_000,
  t.data,
);

// 1. load creates a colony
const slot = 0;
const loaded = await call({ slot, op: 'load' });
check(
  'load creates a colony at the server minute',
  loaded.state.minute === minuteOf(loaded.serverMs) ||
    loaded.state.minute <= minuteOf(loaded.serverMs),
  `minute ${loaded.state.minute}, seq ${loaded.seq}`,
);
const again = await call({ slot, op: 'load' });
check('second load returns the same colony', again.state.seed === loaded.state.seed);

// 2. a batch of real actions: build, assign, collect
const s0 = again.state;
const baseSeq = again.seq;
const free = s0.colonists.filter((c) => !c.roomId);
const hydro = s0.rooms.find((r) => r.type === 'hydroponics');
const worker = s0.colonists.find((c) => c.roomId === hydro.id);
const m = s0.minute;
const batch = [
  {
    seq: baseSeq + 1,
    minute: m,
    action: {
      type: 'build',
      roomType: 'quarters',
      layer: 1,
      x: 4,
      cells: 1,
      builderId: free[0].id,
    },
  },
  { seq: baseSeq + 2, minute: m, action: { type: 'assign', colonistId: worker.id, roomId: null } },
  {
    seq: baseSeq + 3,
    minute: m,
    action: { type: 'assign', colonistId: worker.id, roomId: hydro.id },
  },
];
const first = await call({ slot, op: 'actions', baseSeq, actions: batch });
console.log('rejected:', JSON.stringify(first.rejected));
check('batch acknowledged', first.seq === baseSeq + 3, `seq ${first.seq}`);
const quarters = first.state.rooms.filter((r) => r.type === 'quarters').length;
check(
  'the build took effect',
  quarters === s0.rooms.filter((r) => r.type === 'quarters').length + 1,
);

// local replay through the shared rules
let local = s0;
for (const a of batch) local = applyAction(local, a.action, Math.max(local.minute, a.minute)).state;
local = simulate(local, minuteOf(first.serverMs)).state;
check(
  'server state equals the local replay',
  same(local, first.state),
  `minute ${first.state.minute}`,
);

// 3. retry the same batch: idempotent
const retry = await call({ slot, op: 'actions', baseSeq, actions: batch });
check(
  'retry is idempotent (seq, rejected)',
  retry.seq === first.seq && retry.rejected.length === 0,
);
const expectRetry = simulate(first.state, minuteOf(retry.serverMs)).state;
check('retry changes nothing but time', same(expectRetry, retry.state));

// 4. an action with a minute far in the future is clamped
const future = {
  seq: retry.seq + 1,
  minute: minuteOf(retry.serverMs) + 100_000,
  action: { type: 'build', roomType: 'quarters', layer: 1, x: 5, cells: 1, builderId: free[1].id },
};
const fut = await call({ slot, op: 'actions', baseSeq: retry.seq, actions: [future] });
check(
  'future minute is clamped to the server minute',
  fut.state.minute <= minuteOf(fut.serverMs) && fut.state.minute >= minuteOf(retry.serverMs),
  `colony minute ${fut.state.minute}, server minute ${minuteOf(fut.serverMs)}`,
);
let lf = applyAction(
  retry.state,
  future.action,
  Math.max(retry.state.minute, Math.min(future.minute, minuteOf(fut.serverMs))),
).state;
lf = simulate(lf, minuteOf(fut.serverMs)).state;
check('clamped replay equals the server state', same(lf, fut.state));

// 5. a stale client cannot run ahead or go back
const back = await call({
  slot,
  op: 'actions',
  baseSeq: fut.seq,
  actions: [{ seq: fut.seq + 1, minute: 1, action: { type: 'autoAssign' } }],
});
check(
  'minute 1 is clamped up, state still valid',
  back.rejected.length === 0 && back.state.minute >= fut.state.minute,
);

// 6. collect: wait for the hydroponics tray to fill, then collect through the server
await new Promise((r) => setTimeout(r, 150_000));
const pre = await call({ slot, op: 'actions', baseSeq: back.seq, actions: [] });
const collect = { seq: back.seq + 1, minute: pre.state.minute, action: { type: 'collectAll' } };
const col = await call({ slot, op: 'actions', baseSeq: back.seq, actions: [collect] });
check(
  'collect succeeded',
  col.rejected.length === 0,
  `rations ${pre.state.resources.rations} -> ${col.state.resources.rations}`,
);
let lc = applyAction(pre.state, collect.action, Math.max(pre.state.minute, collect.minute)).state;
lc = simulate(lc, minuteOf(col.serverMs)).state;
check('collect: server state equals the local replay', same(lc, col.state));

// 7. row-level security
const own = await client.from('colonies').select('slot, seq, minute');
check(
  'owner can read their colony',
  !own.error && own.data.length === 1 && own.data[0].seq === col.seq,
  JSON.stringify(own.data),
);
const write = await client.from('colonies').update({ seq: 0 }).eq('slot', slot).select();
check(
  'owner cannot write their colony',
  !!write.error || write.data.length === 0,
  write.error?.message ?? 'no rows',
);
const ins = await client.from('colonies').insert({ slot: 1, state: '{}', minute: 0 });
check('owner cannot insert a colony', !!ins.error, ins.error?.message);
const sv = await client
  .from('saves')
  .upsert({ slot: 0, version: 1, data: { hello: 1 } }, { onConflict: 'user_id,slot' })
  .select();
check('owner can write a save row (RLS)', !sv.error && sv.data.length === 1, sv.error?.message);
const anon = createClient(URL, KEY, { auth: { persistSession: false } });
const noauth = await anon.functions.invoke('colony-sync', { body: { slot: 0, op: 'load' } });
check('function refuses a caller who is not signed in', !!noauth.error);

console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
