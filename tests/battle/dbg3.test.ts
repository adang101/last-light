import { it } from 'vitest';
import { M1_SKIRMISH } from '../../src/data';
import { applyAction, createBattle } from '../../src/shared/battle';
import type { MapDef } from '../../src/shared/battle';
import { BOTS } from './balance';
const bot = (process.env.BOT ?? 'tactical') as 'crude' | 'tactical';
it('dbg3', { timeout: 600000 }, () => {
  const ids =
    (...x: string[]) =>
    (id: string) =>
      x.includes(id);
  const variants: Record<string, (id: string) => boolean> = {
    'all 6 (4 mote, 2 WK)': () => true,
  };
  for (const [name, keep] of Object.entries(variants)) {
    const map: MapDef = { ...M1_SKIRMISH, pods: M1_SKIRMISH.pods.filter((p) => keep(p.id)) };
    let wins = 0,
      hurt = 0,
      turns = 0,
      to = 0;
    const N = 60;
    for (let seed = 1; seed <= N; seed++) {
      let state = createBattle({ seed, map });
      for (let i = 0; i < 4000 && state.outcome === 'ongoing' && state.turn <= 40; i++) {
        const r = applyAction(state, BOTS[bot](state) ?? { type: 'endTurn' });
        state = r.state;
      }
      if (state.outcome === 'victory') wins++;
      if (state.outcome === 'ongoing') to++;
      hurt += state.units.filter((u) => u.team === 'player' && u.status !== 'active').length;
      turns += state.turn;
    }
    console.log(
      `${name}: win ${((wins / N) * 100).toFixed(0)}% timeout ${to} hurt/soldier-battle ${(hurt / N).toFixed(2)} turns ${(turns / N).toFixed(1)}`,
    );
  }
});
