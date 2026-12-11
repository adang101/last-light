import { it } from 'vitest';
import { M1_SKIRMISH } from '../../src/data';
import { applyAction, createBattle, exploredCount } from '../../src/shared/battle';
import { BOTS } from './balance';
const botName = (process.env.BOT ?? 'tactical') as 'crude' | 'tactical';
it('dbg', { timeout: 120000 }, () => {
  const seed = Number(process.env.SEED ?? 1);
  const keep = (process.env.KEEP ?? '').split(',').filter(Boolean);
  const map = keep.length
    ? { ...M1_SKIRMISH, pods: M1_SKIRMISH.pods.filter((p) => keep.includes(p.id)) }
    : M1_SKIRMISH;
  let state = createBattle({ seed, map });
  let lastTurn = 0;
  for (let i = 0; i < 3000 && state.outcome === 'ongoing' && state.turn <= 40; i++) {
    if (state.turn !== lastTurn) {
      lastTurn = state.turn;
      const sol = state.units
        .filter((u) => u.team === 'player')
        .map((u) => `${u.callsign}${u.status[0]}${u.hp}@${u.pos.x},${u.pos.y}`)
        .join(' ');
      const pods = state.pods
        .map(
          (p) =>
            `${p.id.slice(0, 6)}:${p.active ? 'A' : p.revealed ? 'r' : '-'}${p.unitIds.filter((id) => state.units.find((u) => u.id === id)!.status !== 'dead').length}`,
        )
        .join(' ');
      console.log(`T${state.turn} expl=${exploredCount(state)} ${sol} | ${pods}`);
    }
    const a = BOTS[botName](state) ?? { type: 'endTurn' as const };
    const r = applyAction(state, a);
    if (!r.ok) throw new Error(JSON.stringify(a) + r.error?.key);
    state = r.state;
  }
  console.log(state.outcome, state.turn);
});
