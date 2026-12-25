/**
 * The migrations on a real PostgreSQL, applied as the deploy applies them: every file, in name order, each as one
 * query, again on every run. Skipped on a machine with no PostgreSQL server installed (GitHub's runners have one).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const DIR = 'supabase/migrations';
const files = readdirSync(DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort();
/** What main already had applied to the live project. */
const ON_MAIN = ['20261213000000_m2b_sync.sql', '20261215000000_m3c_battle_keys.sql'];

const bin = [
  process.env.PG_BIN,
  ...(existsSync('/usr/lib/postgresql')
    ? readdirSync('/usr/lib/postgresql').map((v) => `/usr/lib/postgresql/${v}/bin`)
    : []),
].find((dir) => dir && existsSync(`${dir}/initdb`));

/** A server refuses to run as root; then it runs as the `postgres` user. */
const asRoot = process.getuid?.() === 0;
const run = (cmd: string, args: string[]): string =>
  execFileSync(asRoot ? 'runuser' : cmd, asRoot ? ['-u', 'postgres', '--', cmd, ...args] : args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    cwd: tmpdir(),
  });

/** What a Supabase project already has, without the default grants to the server's role on new tables. */
const PROJECT = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated;
`;

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';

describe.runIf(process.env.CI)('the migration test in CI', () => {
  it('has a PostgreSQL to run on', () => expect(bin).toBeTruthy());
});

describe.skipIf(!bin)('the migrations on PostgreSQL', () => {
  let dir = '';
  const sql = (query: string): string =>
    run(`${bin}/psql`, [
      '-h',
      dir,
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-qtAX',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      query,
    ]).trim();
  const apply = (names: string[]) => names.forEach((f) => sql(readFileSync(`${DIR}/${f}`, 'utf8')));

  beforeAll(() => {
    dir = mkdtempSync(`${tmpdir()}/ll-pg-`);
    if (asRoot) execFileSync('chown', ['postgres', dir]);
    run(`${bin}/initdb`, ['-D', `${dir}/data`, '-U', 'postgres', '-A', 'trust', '--no-sync']);
    run(`${bin}/pg_ctl`, [
      '-D',
      `${dir}/data`,
      '-l',
      `${dir}/log`,
      '-w',
      '-o',
      `-c listen_addresses='' -k ${dir} -c fsync=off`,
      'start',
    ]);
    sql(PROJECT);
    // The live project as main left it, with two players.
    apply(ON_MAIN);
    sql(`insert into auth.users values ('${A}'), ('${B}')`);
    for (const user of [A, B]) {
      sql(`insert into public.colonies (user_id, slot, state, minute, seq, version)
        values ('${user}', 0, 'old colony', 10, 3, 6)`);
      sql(`insert into public.battles (user_id, slot, key, data)
        values ('${user}', 0, 'mission.0.m1', '{"kind":"battle"}')`);
    }
    apply(files);
    // The new server plays on, and the next deploy runs every file again.
    sql(`update public.colonies set state = 'new colony', minute = 20, seq = 9, version = 13`);
    sql(`delete from public.battles`);
    apply(files);
  }, 120_000);

  afterAll(() => {
    if (!dir) return;
    try {
      run(`${bin}/pg_ctl`, ['-D', `${dir}/data`, '-m', 'immediate', 'stop']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('keeps the colonies and open battles as they were before the first run', () => {
    expect(
      sql(`select state, seq, version from backup.colonies_pre_v13 order by user_id`).split('\n'),
    ).toEqual(['old colony|3|6', 'old colony|3|6']);
    expect(sql(`select count(*) from backup.battles_pre_v13`)).toBe('2');
  });

  it('shows a client nothing of the copy', () => {
    for (const role of ['anon', 'authenticated']) {
      for (const table of ['colonies_pre_v13', 'saves_pre_v13', 'battles_pre_v13']) {
        expect(() => sql(`set role ${role}; select * from backup.${table}`)).toThrow(
          /permission denied/,
        );
      }
    }
  });

  it("lets the server's role, and no client, use the store's tables", () => {
    for (const table of ['purchase_receipts', 'ad_views', 'unmatched_receipts']) {
      expect(
        sql(`set role service_role; select count(*) from public.${table};
          update public.${table} set slot = 0; delete from public.${table}`),
      ).toBe('0');
      expect(() => sql(`set role authenticated; select * from public.${table}`)).toThrow(
        /permission denied/,
      );
    }
    sql(`set role service_role; insert into public.purchase_receipts
      (provider, receipt_id, user_id, slot, product_id, cryo) values ('p', 'r', '${A}', 0, 'x', 1)`);
  });

  it('restores by the statements written in the file', () => {
    const text = readFileSync(`${DIR}/20261227000000_m4_backup.sql`, 'utf8');
    const restore = /-- restore:begin\n([\s\S]*?)-- restore:end/.exec(text)![1]!;
    sql(restore.replace(/^-- ?/gm, ''));
    expect(sql(`select state, minute, seq, version from public.colonies limit 1`)).toBe(
      'old colony|10|3|6',
    );
    expect(sql(`select count(*) from public.battles`)).toBe('2');
  });

  it('drops a player from the copy with their account', () => {
    sql(`delete from auth.users where id = '${B}'`);
    for (const table of ['colonies_pre_v13', 'battles_pre_v13']) {
      expect(sql(`select user_id from backup.${table}`)).toBe(A);
    }
  });
});
