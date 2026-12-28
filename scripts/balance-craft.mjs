// Act II with and without the Hangar craft (bible: "Two Kindlings, never sixteen"), side by side.
//   npm run balance:craft                 12 seeds, about two minutes
//   npm run balance:craft -- --n=24
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const n = Number(process.argv.find((a) => a.startsWith('--n='))?.slice(4) ?? 12);
const dir = mkdtempSync(join(tmpdir(), 'craft-'));
const stub = join(dir, 'vitest.mjs');
writeFileSync(
  stub,
  'const f = () => {}; f.each = () => f; export const describe = f, it = f, expect = f, beforeAll = f; export const vi = { setConfig: f };',
);
const bundle = join(dir, 'craft.mjs');
await build({
  entryPoints: [resolve('tests/balance/craftPlayer.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outfile: bundle,
  logLevel: 'error',
  alias: { vitest: stub },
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
const { craftRun } = await import(pathToFileURL(bundle).href);
const mean = (list) => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const rows = {};
const results = {};
for (const [name, play] of [
  ['never builds', 'never'],
  ['builds craft', 'builds'],
  ['K-01 and 3 Flints given', 'given'],
  ['aims for a Kindling', 'aims'],
  ['aims, with a Dig Site', 'aimsDig'],
]) {
  const runs = Array.from({ length: n }, (_, i) => craftRun(i + 1, play));
  results[play] = runs;
  const all = (f) => Math.round(mean(runs.map(f)) * 10) / 10;
  rows[name] = {
    'Act II finished': `${runs.filter((r) => r.finished !== null).length}/${n}`,
    'Act II sessions': (() => {
      const done = runs.filter((r) => r.finished !== null).map((r) => r.finished);
      return Math.round(mean(done) * 10) / 10;
    })(),
    'unfinished seeds': runs
      .map((r, i) => (r.finished === null ? i + 1 : null))
      .filter((x) => x !== null)
      .join(' '),
    'interception % (mean)': all((r) => r.chance),
    'escort points (mean)': all((r) => r.escort),
    'shuttle runs': all((r) => r.runs),
    'runs damaged': all((r) => r.damaged),
    'runs lost': all((r) => r.lost),
    'Alloys shipped up': all((r) => r.delivered.alloys),
    'Data shipped up': all((r) => r.delivered.data),
    'Alloys at end': all((r) => r.end.alloys),
    'Data at end': all((r) => r.end.data),
    'salvage at end': all((r) => r.end.salvage),
    'seeds with a Hangar': runs.filter((r) => r.hangar).length,
    'Flints (most)': all((r) => r.flints),
    'Lanterns (most)': all((r) => r.lanterns),
    'Kindlings repaired': all((r) => r.kindlings),
  };
}
console.table(rows);
for (const [play, title] of [
  ['aims', 'The player who aims for a Kindling'],
  ['aimsDig', 'The same, as if a Dig Site worked from the start of Act II'],
]) {
  const aimed = results[play];
  console.log(
    '\nThe player who aims for a Kindling, by seed (the Act II session each step was first done; - never):',
  );
  console.table(
    aimed.map((r, i) => ({
      seed: i + 1,
      'Act II ends': r.finished ?? '-',
      Hangar: r.at.hangar ?? '-',
      Vault: r.at.vault ?? '-',
      Refit: r.at.refit ?? '-',
      'tier 2': r.at.tier2 ?? '-',
      'K-01 started': r.at.k1 ?? '-',
      'K-01 ready': r.at.k1Ready ?? '-',
      'K-02 started': r.at.k2 ?? '-',
      pilots: r.pilots,
      'most salvage': r.mostSalvage,
      'still needs': r.needs.join(', '),
    })),
  );
}
rmSync(dir, { recursive: true, force: true });
