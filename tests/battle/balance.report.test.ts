import { it } from 'vitest';
import { BOTS, formatTable, runBalance, seedRange } from './balance';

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
