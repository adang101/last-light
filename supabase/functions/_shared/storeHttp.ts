// What the two store callbacks share: the request as the verifier sees it, the player's session if there is one, and
// the JSON answer.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { storeDb, storeEnabled } from './storeDb.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const MAX_BODY = 64 * 1024;

// deno-lint-ignore no-explicit-any
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export function serveStore(
  name: string,
  verifier: object | null,
  handle: (env: Any, request: Any) => Promise<{ status: number; body: unknown }>,
): void {
  const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });

  Deno.serve(async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
    if (req.method !== 'POST' && req.method !== 'GET') {
      return json({ error: 'method not allowed' }, 405);
    }
    try {
      const url = Deno.env.get('SUPABASE_URL')!;
      const body = await req.text();
      if (body.length > MAX_BODY) return json({ error: 'too large' }, 413);
      // Only a verifier needs the session, so nothing is looked up without one.
      let userId: string | null = null;
      if (verifier && storeEnabled()) {
        const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
          global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
          auth: { persistSession: false },
        });
        userId = (await caller.auth.getUser()).data.user?.id ?? null;
      }
      const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
        auth: { persistSession: false },
      });
      const reply = await handle(
        { enabled: storeEnabled(), verifier, db: storeDb(db) },
        {
          method: req.method,
          url: req.url,
          headers: Object.fromEntries(req.headers),
          body,
          userId,
        },
      );
      return json(reply.body, reply.status);
    } catch (err) {
      console.error(`${name} failed`, err);
      return json({ error: 'internal error' }, 500);
    }
  });
}
