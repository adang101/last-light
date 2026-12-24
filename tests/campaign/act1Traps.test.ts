/**
 * Act I's traps (the M3e gate's player met each): a story colony with nothing mining is told where Alloys come from and
 * is not left broke by the shuttle's full rebuild, and Hold the Landfall can still be won by a colony that has lost
 * night after night with nothing but what costs nothing to give.
 */
import { describe, expect, it } from 'vitest';
import { HOLD_WAVES } from '../../src/data/campaign/balance';
import { REBUILD_ALLOYS, SALVAGE_REBUILD_ALLOYS } from '../../src/data/eden/shuttle';
import { getImprovementDef } from '../../src/data/eden/improvements';
import { alloysDry, TIPS } from '../../src/game/colony/tips';
import { shuttleBayModel } from '../../src/game/eden/shuttleBay';
import { applyAction } from '../../src/shared/colony/actions';
import { canPerform } from '../../src/shared/colony';
import { simulate } from '../../src/shared/colony/sim';
import { markSeen } from '../../src/shared/aegis/online';
import { builderRules } from '../colony/newPlayer';
import { runActOne } from './actOnePlayer';
import { cloneState, createColony } from '../../src/shared/colony/state';
import type { ColonyState } from '../../src/shared/colony/types';

const MINE = getImprovementDef('mine').cost;

/** A story colony whose first shuttle has just been shot down, with `alloys` aboard and no Mine anywhere. */
function wrecked(alloys: number): ColonyState {
  const s = createColony(2, 0);
  s.campaign.mode = 'story';
  s.campaign.phase = 'chapter';
  s.campaign.chapter = 2;
  s.campaign.unlocks = ['missions'];
  s.eden.shuttle.destroyed = true;
  s.resources.alloys = alloys;
  return s;
}

const salvageOk = (s: ColonyState): boolean =>
  canPerform(s, { type: 'rebuildShuttle', salvage: true }, s.minute).ok;

describe('the shuttle rebuild does not strand a story colony', () => {
  it('offers the salvage rebuild while paying in full would leave less than a Mine', () => {
    const s = wrecked(REBUILD_ALLOYS + MINE - 1);
    const r = applyAction(s, { type: 'rebuildShuttle', salvage: true }, 0);
    expect(r.ok).toBe(true);
    expect(r.state.resources.alloys).toBe(REBUILD_ALLOYS + MINE - 1 - SALVAGE_REBUILD_ALLOYS);
    expect(salvageOk(wrecked(REBUILD_ALLOYS + MINE))).toBe(false);
  });

  it('keeps the old rule once something is mining, and outside the story', () => {
    const shaft = wrecked(REBUILD_ALLOYS + 20);
    shaft.rooms.push({ ...shaft.rooms[0]!, id: 'shaft', type: 'mine_shaft' });
    expect(salvageOk(shaft)).toBe(false);
    const sandbox = wrecked(REBUILD_ALLOYS + 20);
    sandbox.campaign.mode = 'sandbox';
    expect(salvageOk(sandbox)).toBe(false);
  });

  it('the Bay offers it, and says why', () => {
    const s = wrecked(REBUILD_ALLOYS + 20);
    const model = shuttleBayModel(s, s.minute);
    expect(model.actions.find((a) => a.id === 'salvage_rebuild')!.enabled).toBe(true);
    expect(JSON.stringify(model.rows)).toContain('Nothing is mining Alloys');
  });
});

describe('the colony tip for a ship with no Alloys coming in', () => {
  const tip = TIPS.find((t) => t.id === 'alloys')!;
  const calm = { busy: false, elapsedMs: 5000, hasSelected: true, builtSomething: false };

  it('shows with less than a Mine aboard and nothing mining, once missions are open', () => {
    const s = wrecked(MINE - 1);
    expect(tip.when(s, calm)).toBe(true);
    s.resources.alloys = MINE;
    expect(alloysDry(s)).toBe(false);
  });

  it('is quiet before missions open (there is no Gather yet) and once a Mine Shaft is aboard', () => {
    const early = wrecked(0);
    early.campaign.unlocks = [];
    expect(alloysDry(early)).toBe(false);
    const shaft = cloneState(wrecked(0));
    shaft.rooms.push({ ...shaft.rooms[0]!, id: 'shaft', type: 'mine_shaft' });
    expect(alloysDry(shaft)).toBe(false);
  });
});

/**
 * Play one night online, answering every warning on Auto, and red-line the Reactor once the last wave is in the air:
 * before answering it, or only after it has been fought (when the sacrifice has to turn a broken line back).
 */
function night(from: ColonyState, give: 'before the answer' | 'after the answer'): ColonyState {
  let s = from;
  const act = (action: Parameters<typeof applyAction>[1]): void => {
    const r = applyAction(s, action, s.minute);
    expect(r.error, action.type).toBeUndefined();
    s = r.state;
  };
  const sacrifice = (): void => {
    const h = s.campaign.hold;
    if (h?.status === 'running' && h.waves === HOLD_WAVES.length && !h.sacrifice) {
      act({ type: 'holdSacrifice', kind: 'overclock' });
    }
  };
  act({ type: 'startHold' });
  for (let i = 0; i < 100 && s.campaign.hold?.status === 'running'; i++) {
    const next = cloneState(s);
    markSeen(next, s.minute + 5);
    s = simulate(next, s.minute + 5).state;
    if (give === 'before the answer') sacrifice();
    for (const a of s.aegis.attacks) {
      if (a.status === 'warning') act({ type: 'respond', attackId: a.id, response: 'auto' });
    }
    sacrifice();
  }
  return s;
}

describe('Hold the Landfall can always still be won', () => {
  it('after 25 lost nights, with nobody enlisted: one sacrifice that costs nothing is enough', () => {
    for (const seed of [1, 7, 13]) {
      const found = runActOne(seed, {
        before: (x) => x.campaign.phase === 'hold',
        maxSessions: 40,
      }).state;
      expect(found.campaign.phase, `seed ${seed}`).toBe('hold');
      found.campaign.hold!.attempts = 25;
      for (const c of found.colonists) if (c.soldier) c.soldier.active = false;
      for (const give of ['before the answer', 'after the answer'] as const) {
        const end = night(cloneState(found), give);
        expect(end.campaign.hold?.status, `seed ${seed}, ${give}`).toBe('won');
        expect(end.eden.settlements.length, `seed ${seed}, ${give}`).toBeGreaterThan(0);
      }
    }
  }, 60_000);
});

describe('the Act I player', () => {
  it('plays a seed the same way whatever rule an earlier test left behind', () => {
    const play = (strict: boolean) => {
      builderRules.strict = strict;
      try {
        return runActOne(2, { maxSessions: 12 });
      } finally {
        builderRules.strict = false;
      }
    };
    const loose = play(false);
    const strict = play(true);
    expect(strict.state).toEqual(loose.state);
    expect(strict.log.failures).toEqual(loose.log.failures);
  }, 60_000);
});
