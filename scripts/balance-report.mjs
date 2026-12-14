// Prints the colony economy as played by the scripted players (tests/colony/newPlayer.ts and idlePlayer.ts):
// per-session stores, tray fill, power, beds, morale, strikes, rooms, Alloys in hand and spent, for 1 and
// 3 days, and a summary over many seeds. Used for the M2f balance pass (bible: "M2f Flow and balance").
//   node scripts/balance-report.mjs            (or: npm run balance:colony)
//   node scripts/balance-report.mjs --seeds=12 (seeds in the summary; default 24)
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (name, def) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? Number(hit.split('=')[1]) : def;
};
const SUMMARY_SEEDS = arg('seeds', 24);
const DETAIL_SEEDS = [1, 2, 3];

const dir = mkdtempSync(join(tmpdir(), 'balance-'));
const out = join(dir, 'players.mjs');
await build({
  entryPoints: ['tests/colony/newPlayer.ts'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outfile: out,
  logLevel: 'silent',
});
const { runPlayer } = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });

const pad = (v, n) => String(v).padStart(n);
const clock = (minute) => {
  const m = ((minute % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
const hrs = (min) => `${(min / 60).toFixed(1)}h`;
const startOf = (seed) => 1440 * (seed % 4) + ((seed * 197) % 1440);

function printRun(r, startMinute) {
  console.log(
    `${r.kind} player, seed ${r.seed}, starts ${clock(startMinute)}: ` +
      `first Quarters ${r.untilQuarters === null ? 'never' : hrs(r.untilQuarters) + ' after the start'}, ` +
      `hungry ${r.minutesHungry} min, shut ${r.minutesShut} min, strike ${r.minutesStriking} min, ` +
      `lowest Rations ${r.minRations}`,
  );
  console.log(
    '  day sess clock  rations alloys(in hand/spent/left) tray% power(sup/dem) beds/col morale strike rooms built/upg cap',
  );
  for (const x of r.sessions) {
    console.log(
      `   ${x.day}   ${(x.index % 3) + 1}   ${clock(x.minute)} ${pad(x.rations, 7)} ` +
        `${pad(x.available, 6)}/${pad(x.spent, 4)}/${pad(x.alloys, 4)}          ${pad(Math.round(x.trayFill * 100), 4)} ` +
        `${pad(x.supply, 6)}/${pad(x.demand, 3)}      ${pad(x.beds, 3)}/${x.colonists} ${pad(Math.round(x.meanMorale), 6)} ` +
        `${pad(x.striking, 6)} ${pad(x.rooms, 5)} ${pad(x.built, 4)}/${x.upgrades}  ${x.storageFull ? 'FULL' : ''}`,
    );
  }
}

for (const days of [1, 3]) {
  console.log(
    `\n=== ${days} day${days > 1 ? 's' : ''}, detail (sessions every day; the run ends the next morning) ===`,
  );
  for (const kind of ['new', 'idle']) {
    for (const seed of DETAIL_SEEDS) {
      const startMinute = kind === 'idle' ? 8 * 60 : 8 * 60 + 30 * (seed - 1);
      printRun(runPlayer(kind, seed, days, { startMinute }), startMinute);
    }
  }
}

console.log(`\n=== summary over ${SUMMARY_SEEDS} seeds and start times of day ===`);
const seeds = Array.from({ length: SUMMARY_SEEDS }, (_, i) => i + 1);
for (const days of [1, 3]) {
  for (const kind of ['new', 'idle']) {
    const runs = seeds.map((seed) => runPlayer(kind, seed, days, { startMinute: startOf(seed) }));
    const sum = (f) => runs.reduce((a, r) => a + f(r), 0);
    const worst = (f) => Math.max(...runs.map(f));
    const best = (f) => Math.min(...runs.map(f));
    const last = (r) => r.sessions[r.sessions.length - 1];
    const dayOneSessions = runs.flatMap((r) => r.sessions.filter((x) => x.day === 0));
    const capped = runs.filter((r) => r.sessions.some((x) => x.day <= 1 && x.storageFull)).length;
    const full = (day) =>
      runs.filter((r) => r.sessions.filter((x) => x.day === day).some((x) => x.storageFull)).length;
    const q = runs.map((r) => r.untilQuarters).filter((v) => v !== null);
    console.log(
      `${kind} ${days}d: ` +
        `hungry min (worst) ${worst((r) => r.minutesHungry)}, shut ${worst((r) => r.minutesShut)}, ` +
        `strike ${worst((r) => r.minutesStriking)}, lowest Rations ${best((r) => r.minRations)}; ` +
        `first Quarters after ${q.length ? hrs(Math.min(...q)) + ' to ' + hrs(Math.max(...q)) : 'n/a'}; ` +
        `day-one Alloys in hand ${Math.min(...dayOneSessions.map((x) => x.available))} to ${Math.max(...dayOneSessions.map((x) => x.available))}, ` +
        `spent per session ${(dayOneSessions.reduce((a, x) => a + x.spent, 0) / dayOneSessions.length).toFixed(0)}; ` +
        `end: rooms +${(sum((r) => last(r).rooms - 4) / runs.length).toFixed(1)}, ` +
        `Rations ${Math.round(sum((r) => last(r).rations) / runs.length)}, ` +
        `Alloys ${Math.round(sum((r) => last(r).alloys) / runs.length)}, ` +
        `capped (Rations or Alloys full) on day 0: ${full(0)}, day 1: ${full(1)}, day 2: ${full(2)} of ${runs.length}`,
    );
    void capped;
  }
}
console.log('\n=== casual players (new player, 5 days, 12 seeds) ===');
for (const [name, attend] of [
  ['one session a day', (_d, i) => i === 0],
  ['two sessions a day', (_d, i) => i !== 1],
  ['away on days 1 and 2', (d) => d === 0 || d >= 3],
]) {
  const runs = seeds
    .slice(0, 12)
    .map((seed) => runPlayer('new', seed, 5, { startMinute: 480, attend }));
  console.log(
    `${name}: longest hungry spell ${hrs(Math.max(...runs.map((r) => r.longestHungry)))}, ` +
      `longest strike ${hrs(Math.max(...runs.map((r) => r.longestStrike)))}, ` +
      `hungry at the end in ${runs.filter((r) => r.state.hungry).length} of ${runs.length}`,
  );
}
