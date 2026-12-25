/** One call fought by hand through the real rules: launched, walked to contact, built and played by the bot. */
import { buildMissionBattle } from '../../src/game/battle/missionBattle';
import type { ArchetypeId, TwistId } from '../../src/data/calls';
import { missionBattleSpec } from '../../src/shared/missions';
import type { BattleSpec } from '../../src/shared/missions';
import { fight } from './bot';
import { launchCall, must, run, squad, stageOf, STAGE_GEAR, withCall } from './helpers';
import type { Gear, Stage } from './helpers';

export function contact(
  archetype: ArchetypeId,
  twist: TwistId,
  stage: Stage = stageOf(archetype),
  gear: Gear = STAGE_GEAR[stage],
  from = 1,
): BattleSpec {
  const { s, call } = withCall(stage, archetype, twist, from);
  // The worst a call can be: a false call that is bait.
  if (twist === 'false_call') s.calls!.open[0]!.trap = true;
  const ids = squad(s, gear);
  let out = must(s, launchCall(s, call, ids, { mode: 'manual' }));
  out = run(out, out.missions[0]!.arriveAt).s;
  const spec = missionBattleSpec(out, out.missions[0]!.id);
  if (!spec) throw new Error('no battle at contact');
  return spec;
}

/** Fight the spec with the battle seeded `seed`. */
export function fightCall(spec: BattleSpec, seed: number) {
  return fight(buildMissionBattle({ ...spec, battleSeed: seed }, {}));
}
