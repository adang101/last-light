/**
 * A scripted opening player (M4k): plays The Last Burn end to end through `applyAction` alone, so it can never do
 * anything the rules refuse. `startedStory` is what every story test starts from: a new colony taken through the
 * slip, both ship battles (fought by the plain captain and sent as their logs), the hangar and the three lances.
 */
import { PROLOGUE_ROOMS, VIGIL_GRACE_MINUTES, VIGIL_ID } from '../../src/data/campaign/balance';
import { MAX_RESPONDERS } from '../../src/data/vault/balance';
import { openingBattleSetup, openingSeed } from '../../src/shared/campaign/opening';
import { pickSites } from '../../src/shared/campaign/sites';
import { generateKindlings } from '../../src/shared/kindlings/generate';
import { autoShipBattle } from '../../src/shared/shipbattle';
import { strikePrologue } from '../../src/shared/vault/prologue';
import { activateVigil } from '../../src/shared/vault/selectors';
import { applyAction } from '../../src/shared/colony/actions';
import { createColony } from '../../src/shared/colony/state';
import type { ColonyAction, ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { canRespond } from '../../src/shared/vault/incidents';

export interface PrologueOptions {
  /** Which of the three struck rooms the crew are sent into (0 Hydroponics, 1 the Reactor, 2 Quarters). */
  save?: number;
  /** Nobody chooses a room: the Bridge does, after three minutes. */
  bridge?: boolean;
  /** Stop when this returns true (checked before every action): the state as the player finds it then. */
  until?: (s: ColonyState) => boolean;
}

export interface PrologueRun {
  state: ColonyState;
  events: ColonyEvent[];
  actions: ColonyAction[];
}

export function playPrologue(
  s0: ColonyState,
  minute: number,
  opts: PrologueOptions = {},
): PrologueRun {
  let s = s0;
  const events: ColonyEvent[] = [];
  const actions: ColonyAction[] = [];
  const act = (a: ColonyAction): void => {
    const r = applyAction(s, a, minute);
    if (!r.ok) throw new Error(`opening: ${a.type} refused: ${r.error}`);
    s = r.state;
    events.push(...r.events);
    actions.push(a);
  };
  const done = (): boolean => s.campaign.mode === 'story' || (opts.until?.(s) ?? false);
  const idle = (): ColonyState['colonists'] =>
    s.colonists.filter((x) => x.roomId === null && !x.building && canRespond(s, x.id, s.minute));
  if (s.campaign.mode === 'unstarted' && !s.campaign.opening) act({ type: 'beginPrologue' });
  for (let guard = 0; guard < 400 && !done(); guard++) {
    const op = s.campaign.opening;
    if (!op) break;
    if (op.step === 'slip') {
      if (op.stage === 0) {
        const hydro = s.rooms.find((r) => r.type === 'hydroponics')!;
        act({ type: 'assign', colonistId: idle()[0]!.id, roomId: hydro.id });
      } else if (op.stage === 1) {
        const taken = new Set<number>();
        for (const r of s.rooms.filter((q) => q.layer === 1)) {
          for (let i = 0; i < r.cells; i++) taken.add(r.x + i);
        }
        const x = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].find((v) => !taken.has(v))!;
        act({
          type: 'build',
          roomType: 'reactor',
          layer: 1,
          x,
          cells: 1,
          builderId: idle()[0]!.id,
        });
      } else if (op.stage === 2) {
        const fire = s.vault.incidents.find((i) => i.source === 'drill')!;
        const ids = idle().slice(0, 2);
        if (ids.length > 0 && s.vault.responders.length < 2) {
          act({ type: 'sendCrew', roomId: fire.roomId, colonistIds: ids.map((c) => c.id) });
        } else act({ type: 'openingTick' });
      } else act({ type: 'continueOpening' });
    } else if (op.step === 'escape' || op.step === 'eden') {
      const seed = openingSeed(s, op.step);
      const { log } = autoShipBattle(openingBattleSetup(s, op.step), seed);
      act({ type: 'reportOpeningBattle', battle: op.step, seed, log });
    } else if (op.step === 'hangar') {
      act({ type: 'leaveHangar' });
    } else if (op.step === 'lances') {
      const p = s.vault.prologue!;
      if (p.saved === null && !opts.bridge) {
        const room = p.roomIds[opts.save ?? 0]!;
        const ids = s.colonists
          .filter((c) => canRespond(s, c.id, s.minute))
          .slice(0, MAX_RESPONDERS)
          .map((c) => c.id);
        act({ type: 'sendCrew', roomId: room, colonistIds: ids });
      } else act({ type: 'openingTick' });
    } else act({ type: 'continueOpening' });
  }
  return { state: s, events, actions };
}

/** A new story colony taken through the opening: the story has begun (chapter 1) at `minute`. */
export function startedStory(seed: number, minute = 0, opts: PrologueOptions = {}): ColonyState {
  const run = playPrologue(createColony(seed, minute), minute, opts);
  if (run.state.campaign.mode !== 'story') throw new Error('the opening did not finish');
  return run.state;
}

/**
 * A story colony of the oldest opening (a version 8 save made before the prologue was rebuilt): the story has begun,
 * the three lances are in flight and the crew have not chosen. The campaign step still finishes it.
 */
export function legacyPrologue(seed: number, minute = 0): ColonyState {
  const s = createColony(seed, minute);
  const c = s.campaign;
  c.mode = 'story';
  c.act = 1;
  c.startedAt = minute;
  c.phase = 'prologue';
  c.chapter = 0;
  c.sites = pickSites(s.seed, s.eden);
  s.aegis.act = 1;
  s.kindlings = generateKindlings(s.seed, s.eden, minute);
  activateVigil(s, VIGIL_ID, minute + VIGIL_GRACE_MINUTES);
  const ids = PROLOGUE_ROOMS.map((type) => s.rooms.find((r) => r.type === type)!.id);
  strikePrologue(s, ids, minute);
  return s;
}
