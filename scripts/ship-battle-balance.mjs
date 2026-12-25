// The ship-battle balance table (bible: M4k part 2): each enemy against a weak, normal and strong ship, fought by the
// plain captain, a captain who does nothing, one who never moves crew and one who never moves Power.
//   npm run balance:battle                     the whole table (under a minute)
//   npm run balance:battle -- --n=500          more battles a line
//   npm run balance:battle -- --only=aegis_harrier
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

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
  const { report, measure } = await import(pathToFileURL(out).href);
  const started = Date.now();
  console.log(report(Number(arg('n', 80)), arg('only', undefined)));
  // The one target stated as a number, on enough battles to read it.
  const r = measure('aegis_harrier', 'normal', 'plain', 600);
  console.log(`\nraider, normal ship, plain captain, 600 battles: ${r.win}% won`);
  console.log(`${((Date.now() - started) / 1000).toFixed(1)} s`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
