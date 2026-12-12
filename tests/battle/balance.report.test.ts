import { it } from 'vitest';
import { BOTS, OBJECTIVE_BOTS, formatTable, genMapFor, runBalance, seedRange } from './balance';

/** `npm run balance` (BALANCE_REPORT=1) prints the table; otherwise this file is skipped. */
const enabled = !!process.env.BALANCE_REPORT;
const count = Number(process.env.BALANCE_SEEDS ?? 200);

it.skipIf(!enabled)('balance table', { timeout: 600_000 }, () => {
  const seeds = seedRange(1, count);
  const only = process.env.BALANCE_BOT;
  const rows = (Object.keys(BOTS) as (keyof typeof BOTS)[])
    .filter((n) => !only || n === only)
    .map((name) => ({ name, summary: runBalance(BOTS[name], seeds) }));
  console.log(`\n${formatTable(rows)}\n`);
});

/** BALANCE_GEN=eliminate|hack_relay (and BALANCE_DIFFICULTY, BALANCE_BIOME) tables the bots on generated maps instead. */
const gen = process.env.BALANCE_GEN;
it.skipIf(!enabled || !gen)('generated-map balance table', { timeout: 3_600_000 }, () => {
  const seeds = seedRange(1, Number(process.env.BALANCE_SEEDS ?? 40));
  const mapFor = genMapFor(gen as string, Number(process.env.BALANCE_DIFFICULTY ?? 1));
  const rows = (Object.keys(OBJECTIVE_BOTS) as (keyof typeof OBJECTIVE_BOTS)[]).map((name) => ({
    name: `${name} ${gen}`,
    summary: runBalance(OBJECTIVE_BOTS[name], seeds, mapFor),
  }));
  console.log(`\n${formatTable(rows)}\n`);
});
