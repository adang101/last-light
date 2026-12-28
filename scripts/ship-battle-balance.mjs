// The ship-battle balance table (bible: M4k part 2): each enemy against a weak, normal and strong ship, fought by the
// plain captain, a beginner (one order every ten seconds), a captain who does nothing, one who never moves crew
// and one who never moves Power. "quiet" is the longest stretch with nothing to notice and no order (average battle),
// "worst" the longest in any battle. Runs on up to three worker threads.
//   npm run balance:battle                     the whole table (under a minute)
//   npm run balance:battle -- --n=500          more battles a line
//   npm run balance:battle -- --only=aegis_harrier
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

if (!isMainThread) {
  const { tally } = await import(workerData.bundle);
  parentPort.on('message', ({ id, job }) => {
    parentPort.postMessage({ id, tally: tally(job.enemy, job.ship, job.captain, job.from, job.n) });
  });
} else {
  const arg = (name, def) => {
    const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
    return hit ? hit.slice(hit.indexOf('=') + 1) : def;
  };
  const dir = mkdtempSync(join(tmpdir(), 'shipbattle-'));
  const out = join(dir, 'measure.mjs');
  try {
    await build({
      entryPoints: ['tests/shipbattle/measure.ts'],
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile: out,
      logLevel: 'error',
    });
    const bundle = pathToFileURL(out).href;
    const m = await import(bundle);
    const started = Date.now();
    const only = arg('only', undefined);
    const table = m.jobs(Number(arg('n', 60)), only);
    // The one target stated as a number, on enough battles to read it.
    const main = { enemy: 'aegis_harrier', ship: 'normal', captain: 'plain' };
    const extra = Array.from({ length: 6 }, (_, i) => ({ ...main, from: i * 100, n: 100 }));
    const all = [...table, ...extra];
    const results = new Array(all.length);
    let next = 0;
    const size = Math.max(1, Math.min(3, availableParallelism() - 1));
    // One listener a worker for its whole life: each answer hands it the next job.
    const run = () =>
      new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { bundle } });
        const feed = () => {
          if (next >= all.length) return void worker.terminate().then(resolve, reject);
          const id = next++;
          worker.postMessage({ id, job: all[id] });
        };
        worker.on('message', ({ id, tally }) => {
          results[id] = tally;
          feed();
        });
        worker.on('error', reject);
        feed();
      });
    await Promise.all(Array.from({ length: size }, run));
    console.log(m.HEADER);
    table.forEach((j, i) => console.log(m.line(m.row(j.enemy, j.ship, j.captain, results[i]))));
    const sum = results.slice(table.length).reduce(m.addTally, m.emptyTally());
    console.log(
      `\nraider, normal ship, plain captain, ${sum.n} battles: ${m.row(main.enemy, main.ship, main.captain, sum).win}% won`,
    );
    console.log(`${((Date.now() - started) / 1000).toFixed(1)} s on ${size} threads`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
