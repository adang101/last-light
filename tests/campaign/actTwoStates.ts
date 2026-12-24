/** Act II states for the rules tests: the scripted player's own colony, caught at each step of the story. */
import { startActTwo } from '../../src/shared/campaign';
import { markSeen } from '../../src/shared/aegis/online';
import { applyAction } from '../../src/shared/colony/actions';
import { simulate } from '../../src/shared/colony/sim';
import { cloneState } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';
import { actOneEnd, runActTwo } from './actTwoPlayer';

const marks: Record<string, (s: ColonyState) => boolean> = {
  ch5: (s) => s.campaign.phase === 'chapter' && s.campaign.chapter === 5,
  ch6: (s) => s.campaign.phase === 'chapter' && s.campaign.chapter === 6,
  ch7: (s) => s.campaign.phase === 'chapter' && s.campaign.chapter === 7,
  ch8: (s) => s.campaign.phase === 'chapter' && s.campaign.chapter === 8,
  convoy: (s) => s.campaign.phase === 'convoy' && s.campaign.act2?.convoy?.status === 'ready',
  done: (s) => s.campaign.act === 2 && s.campaign.phase === 'complete',
};
export const PHASES = [...Object.keys(marks), 'plough'];

/**
 * The Plough waiting: the player reaches it and sends a squad in one visit, so it is built from the column, sent out
 * and walked to its last minute.
 */
function arrived(seed: number): ColonyState {
  const s = at('convoy', seed);
  s.missions = [];
  const squad = s.colonists.filter((c) => c.soldier?.active).slice(0, 5);
  for (const c of squad) {
    Object.assign(c.soldier!, {
      woundedUntil: 0,
      fatigueUntil: 0,
      stationedAt: null,
      missionId: null,
    });
    delete c.soldier!.homeAt;
    delete c.injuredUntil;
  }
  const r = applyAction(
    s,
    { type: 'startConvoy', route: 'river', soldierIds: squad.map((c) => c.id) },
    s.minute,
  );
  if (!r.ok) throw new Error(r.error);
  const column = r.state.campaign.act2!.convoy!;
  column.passed = column.ambushAt.length;
  column.progress = column.total - 1;
  const next = simulate(markSeen(r.state, r.state.minute + 1), r.state.minute + 1).state;
  if (next.campaign.phase !== 'plough') throw new Error('the column did not arrive');
  return next;
}

const seen = new Map<number, Map<string, ColonyState>>();
/** The colony as the player found it on first reaching `phase` (a copy, with the player marked here). */
export function at(phase: string, seed = 3): ColonyState {
  if (phase === 'plough') return arrived(seed);
  let states = seen.get(seed);
  if (!states) {
    const caught = new Map<string, ColonyState>();
    seen.set(seed, (states = caught));
    const take = (s: ColonyState): void => {
      for (const [name, is] of Object.entries(marks)) {
        if (!caught.has(name) && is(s)) caught.set(name, cloneState(s));
      }
    };
    const run = runActTwo(seed, { before: (s) => (take(s), false) });
    take(run.state);
  }
  const s = states.get(phase);
  if (!s) throw new Error(`seed ${seed} never stood at ${phase}`);
  return markSeen(cloneState(s), s.minute);
}

/** Act II just begun on the Act I end state. */
export function begun(seed = 3): ColonyState {
  const s = actOneEnd(seed);
  startActTwo(s, s.minute);
  return markSeen(s, s.minute);
}
