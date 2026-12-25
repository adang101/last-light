// The M4 balance report for Acts I and II (bible: M4h). It plays the existing test players through the same rules the
// server and the app use, prints the numbers beside the bible's bands and writes docs/balance-report.md.
//   npm run balance:act2                    everything (about 25 minutes on two processes)
//   npm run balance:act2 -- --quick         about a minute: few seeds, a smoke test of the numbers, writes nothing
//   npm run balance:act2 -- --only=call     only the jobs whose name starts so (comma separated); writes nothing
//   npm run balance:act2 -- --offset=500    move every seed, to check a tuned number on seeds it was not tuned on
//   npm run balance:act2 -- --n=48          trials of each hand-fought job (writes nothing)
//   npm run balance:act2 -- --json=r.json    also save the raw results
//   npm run balance:act2 -- --from=r.json    write the report from saved results, running only the jobs --only names
//   npm run balance:act2 -- --jobs=1        processes at once (at most 2)
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (name, def) => {
  const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return def;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : true;
};
const quick = arg('quick', false) === true;
const only = arg('only', '');
const offset = Number(arg('offset', 0));
const trials = Number(arg('n', 0));
const parallel = Math.max(1, Math.min(2, Number(arg('jobs', 2))));
const OUT = resolve('docs/balance-report.md');

const dir = mkdtempSync(join(tmpdir(), 'balance-'));
/** The test players read their save fixtures beside themselves, and only need vitest's names to exist. */
const stub = join(dir, 'vitest.mjs');
writeFileSync(
  stub,
  'const f = () => {}; f.each = () => f; export const describe = f, it = f, expect = f, beforeAll = f; export const vi = { setConfig: f };',
);
const bundle = join(dir, 'measure.mjs');
await build({
  entryPoints: ['tests/balance/measure.ts'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outfile: bundle,
  logLevel: 'error',
  alias: { vitest: stub },
  // The committed server bundle and other packages load from where they are.
  plugins: [
    {
      name: 'here',
      setup(b) {
        b.onLoad({ filter: /[\\/]tests[\\/].*\.ts$/ }, (a) => ({
          loader: 'ts',
          contents: readFileSync(a.path, 'utf8').replaceAll(
            'import.meta.url',
            JSON.stringify(pathToFileURL(a.path).href),
          ),
        }));
      },
    },
  ],
});
const worker = join(dir, 'worker.mjs');
writeFileSync(
  worker,
  `import { job } from './measure.mjs';
const [id, n, offset, out] = process.argv.slice(2);
const { writeFileSync } = await import('node:fs');
writeFileSync(out, JSON.stringify(job(id, Number(n), Number(offset))));`,
);

const lib = await import(pathToFileURL(bundle).href);
const bands = await (async () => {
  const out = join(dir, 'bands.mjs');
  await build({ entryPoints: ['tests/balance/bands.ts'], format: 'esm', outfile: out });
  return import(pathToFileURL(out).href);
})();

// ------------------------------------------------------------------------------------------------ the jobs

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
/** Trials of each job. A call kind has 4 to 6 twists, so 16 a pairing is 64 to 96 a kind. */
const N = quick
  ? { call: 1, plough: 2, kelvas: 2, convoy: 2, plain: 2 }
  : { call: 16, plough: 48, kelvas: 8, convoy: 8, plain: 48 };
const jobs = [];
const want = (id, n = 0) => {
  if (only && !only.split(',').some((p) => id.startsWith(p))) return;
  jobs.push({ id, n: n && trials ? trials : n });
};
for (const seed of range(quick ? 1 : 24)) want(`campaign:${seed}`);
for (const [a, t] of quick ? lib.callPairings.filter((_, i) => i % 5 === 0) : lib.callPairings) {
  want(`call:${a}:${t}`, N.call);
}
want('callauto');
for (const v of quick ? ['prepared'] : Object.keys(lib.PLOUGH_SQUADS)) {
  want(`plough:${v}`, N.plough);
}
for (const seed of range(quick ? 1 : 8)) want(`kelvas:${seed}`, N.kelvas);
for (const seed of range(quick ? 1 : 6)) want(`convoy:${seed}`, N.convoy);
for (const stage of ['act1', 'act2']) {
  for (const kind of lib.KINDS[stage]) {
    if (!quick || kind === 'assault') want(`plain:${stage}:${kind}`, N.plain);
  }
}

const from = arg('from', '');
const results = new Map(from ? JSON.parse(readFileSync(String(from), 'utf8')) : []);
if (from && !only) jobs.length = 0;
const failed = [];
let finished = 0;
let next = 0;
const started = Date.now();
const one = () =>
  new Promise((done) => {
    const j = jobs[next++];
    if (!j) return done(false);
    const out = join(dir, `${next}.json`);
    const child = spawn(process.execPath, [worker, j.id, j.n, offset, out], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let err = '';
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      if (code === 0) results.set(j.id, JSON.parse(readFileSync(out, 'utf8')));
      else failed.push(`${j.id}: ${err.split('\n').find((l) => /Error/.test(l)) ?? code}`);
      process.stderr.write(
        `[${++finished}/${jobs.length}] ${j.id} ${((Date.now() - started) / 1000).toFixed(0)} s\n`,
      );
      done(true);
    });
  });
await Promise.all(
  range(parallel).map(async () => {
    while (await one());
  }),
);
if (arg('json', false)) writeFileSync(String(arg('json')), JSON.stringify([...results]));
rmSync(dir, { recursive: true, force: true });

// ------------------------------------------------------------------------------------------------ the report

const pct = (won, n) => (n ? Math.round((100 * won) / n) : 0);
const sum = (list) => list.reduce((a, b) => a + b, 0);
const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2;
};
const span = (list) =>
  list.length ? `${median(list)} (${Math.min(...list)} to ${Math.max(...list)})` : 'none finished';
const merge = (list) => ({
  won: sum(list.map((r) => r.won)),
  n: sum(list.map((r) => r.n)),
  auto: sum(list.map((r) => r.auto ?? 0)),
  autoN: sum(list.map((r) => r.autoN ?? 0)),
});
const of = (prefix) => [...results].filter(([id]) => id.startsWith(prefix)).map(([, r]) => r);
const lines = [];
const say = (...l) => lines.push(...l);
const table = (head, rows) =>
  say(
    `| ${head.join(' | ')} |`,
    `| ${head.map(() => '---').join(' | ')} |`,
    ...rows.map((r) => `| ${r.join(' | ')} |`),
    '',
  );
const rateRow = (name, r, band) => {
  const p = pct(r.won, r.n);
  return [
    name,
    `${p}%`,
    String(r.n),
    `±${bands.margin(p, r.n)}`,
    band ? `${band.least} to ${band.most} (${band.from})` : 'none given',
    band ? (bands.outside(p, r.n, band) ? '**out**' : 'in') : '',
    r.autoN ? `${Math.round(r.auto / r.autoN)}%` : '',
  ];
};
const RATE_HEAD = ['', 'by hand', 'seeds', 'margin', 'band', '', 'Auto'];

say(
  '# M4 balance report, Acts I and II',
  '',
  'Written by `npm run balance:act2`; do not edit by hand. Margins are 95%. **out** means outside the band by more than the margin.',
  offset ? `Seeds moved by ${offset}.` : '',
  '',
);

const camps = of('campaign:');
if (camps.length) {
  const done = (k) => camps.map((c) => c[k]).filter((v) => v !== null);
  say(
    `## The story (${camps.length} seeds)`,
    '',
    'Players: the Act I gate player (a first-time player, three short sessions a day, every fight on Auto but Kel-Vas, which it wins four times in five by a die roll) and the Act II gate player (from that end state; it prepares for the Plough and fights it in the engine). The answering player is the same, and also sends squads to calls where Auto offers 60% or more.',
    '',
  );
  table(
    ['', 'sessions: median (range)', 'finished', 'band'],
    [
      [
        'Act I',
        span(done('sessions1')),
        `${done('sessions1').length}/${camps.length}`,
        'every seed 20 or fewer, median 15 to 17',
      ],
      [
        'Act II, calls ignored',
        span(done('sessions2')),
        `${done('sessions2').length}/${camps.length}`,
        'every seed 32 or fewer, median 21 to 26',
      ],
      [
        'Act II, calls answered',
        span(done('sessions2Answering')),
        `${done('sessions2Answering').length}/${camps.length}`,
        'sooner or stronger, by no more than a quarter',
      ],
    ],
  );
  const blockers = camps.filter((c) => c.sessions1 === null || c.sessions2 === null);
  say(
    `- **Story blockers:** ${blockers.length === 0 ? 'none: every seed finishes both acts' : `seeds ${blockers.map((c) => c.seed).join(', ')} did not finish`}. The longest stay in one Act II chapter was ${Math.max(...camps.map((c) => c.chapterSessions))} sessions.`,
    `- **Hunger:** longest spell ${Math.max(...camps.map((c) => c.hungry1))} minutes in Act I, ${Math.max(...camps.map((c) => c.hungry2))} in Act II (limit 60). Detection at most ${Math.round(Math.max(...camps.map((c) => c.detection)))} (cap 50).`,
    `- **Resources at the end of Act II, median (range):** ${Object.keys(camps[0].end)
      .map((k) => `${k} ${span(camps.map((c) => Math.round(c.end[k])))}`)
      .join('; ')}.`,
    `- **Losses:** ${sum(camps.map((c) => c.lost.soldiers))} soldiers, all at the Plough (${sum(camps.map((c) => c.plough.won))} of ${sum(camps.map((c) => c.plough.fights))} battles won); ${sum(camps.map((c) => c.lost.hexes))} contested hexes lost over both acts.`,
    `- **Calls:** ${span(camps.map((c) => c.calls.opened))} a seed met in Act II when ignored; the answering player met ${sum(camps.map((c) => c.calls.openedAnswering))} and sent ${sum(camps.map((c) => c.calls.sent))} squads (Auto). Of the calls that closed in that run: ${['won', 'partial', 'failed', 'let_go'].map((k) => `${k.replace('_', ' ')} ${sum(camps.map((c) => c.calls.results[k] ?? 0))}`).join(', ')}.`,
    '',
  );
}

const callJobs = of('call:');
if (callJobs.length) {
  const auto = results.get('callauto') ?? {};
  const rows = [...results].filter(([id]) => id.startsWith('call:'));
  const autoOf = (ids) => {
    const list = ids.map((id) => auto[id]).filter((v) => v !== undefined);
    return list.length
      ? `${Math.round(sum(list) / list.length)}% (${Math.min(...list)} to ${Math.max(...list)})`
      : '';
  };
  say(
    '## Calls, by hand and on Auto',
    '',
    "Player: the calls' scripted battle player (`tests/calls/bot.ts`): the tactical bot, which knows only what a player sees, taught the objective, to fetch survivors and hold the way out for them, and to break a hard light's pylon; it uses no class abilities. The stage's squad of five (Act I: Privates in Mk I; Act II: Sergeants in Mk II), unscouted; each fight its own draw of the call; a false call is that draw, bait or not as fought by `contact` (bait). A people call won with nobody out counts as lost.",
    '',
  );
  table(
    RATE_HEAD,
    lib.callKinds
      .map((a) => {
        const mine = rows.filter(([id]) => id.startsWith(`call:${a}:`));
        if (!mine.length) return null;
        const row = rateRow(a, merge(mine.map(([, r]) => r)), bands.CALL_HAND);
        row[6] = autoOf(mine.map(([id]) => id.slice(5)));
        return row;
      })
      .filter(Boolean),
  );
  const rates = rows.map(([, r]) => pct(r.won, r.n));
  say(
    `By pairing (${rates.length}, ${callJobs[0].n} fights each): median ${median(rates)}%, ${Math.min(...rates)} to ${Math.max(...rates)}%; ${rates.filter((v) => v >= 55 && v <= 80).length} in 55 to 80, ${rates.filter((v) => v < 55).length} under, ${rates.filter((v) => v > 80).length} over.`,
    '',
  );
  table(
    ['pairing', 'by hand', 'Auto'],
    rows.map(([id, r]) => [
      id.slice(5).replace(':', ' + '),
      `${pct(r.won, r.n)}%`,
      auto[id.slice(5)] === undefined ? '' : `${auto[id.slice(5)]}%`,
    ]),
  );
}

const bosses = [];
const kel = of('kelvas:');
if (kel.length)
  bosses.push(rateRow(`Kel-Vas (${kel.length} Act I colonies)`, merge(kel), bands.KEL_VAS));
const conv = of('convoy:');
if (conv.length)
  bosses.push(rateRow(`Long Convoy ambush (${conv.length} colonies)`, merge(conv), null));
for (const [id, r] of [...results].filter(([x]) => x.startsWith('plough:'))) {
  const v = id.slice(7);
  bosses.push(rateRow(`Plough, ${v}`, r, bands.PLOUGH[v]));
}
if (bosses.length) {
  say(
    '## Bosses and the convoy',
    '',
    "Kel-Vas: the squad, research and gear the Act I gate player brings on that seed (one Sergeant, three Corporals and a Private or Recruit, mostly in Mk I gear), fought by the calls' battle player (it does not single the boss out). The bible gives Kel-Vas no band; the one shown is the engine test's floor, set on a small map with the boss alone. In a probe (M4h), singling the boss out, using abilities or bringing five Sergeants in Mk II did not move the figure off zero, so it says more about this battle player than about a person, but nobody has shown the fight can be won by hand: it needs a human playtest. Auto is the briefing's figure, capped at 50. Convoy: the first ambush of that seed's column, the same battle player; Auto is the strike's odds. Plough: its own battle player (`tests/campaign/ploughBot.ts`), which knows where the core stands and shoots only what the squad sees, with High trust's Will. Auto on the Plough is capped at 50.",
    '',
  );
  table(RATE_HEAD, bosses);
}

const plainJobs = [...results].filter(([id]) => id.startsWith('plain:'));
if (plainJobs.length) {
  say(
    '## Plain missions, by kind',
    '',
    "The calls' battle player with the stage's squad of five, unscouted, against a hex's own garrison (defense: a counterattack on the settlement the squad guards, with whatever works the hex has). The bible gives no band by kind; the figures are for watching. A hex's garrison is four pods of about three, far heavier than a call's two, and this battle player does not survive it. Story sites other than the bosses were not measured by hand. Recovery and Rescue are met in the calls above.",
    '',
  );
  table(
    RATE_HEAD,
    plainJobs.map(([id, r]) => rateRow(id.slice(6).replace(':', ' '), r, null)),
  );
}
if (failed.length) say('## Jobs that failed', '', ...failed.map((f) => `- ${f}`), '');
const text = lines.join('\n') + '\n';
console.log(text);
console.log(
  `Took ${((Date.now() - started) / 60000).toFixed(1)} minutes on ${parallel} processes.`,
);
// Only a whole run (or saved results of one, brought up to date) is written down.
if (!quick && (!only || from) && !offset && !trials) {
  writeFileSync(OUT, text);
  const { execFileSync } = await import('node:child_process');
  execFileSync('npx', ['prettier', '--write', OUT], { stdio: 'ignore' });
  console.log(`written to ${OUT}`);
}
process.exit(failed.length ? 1 : 0);
