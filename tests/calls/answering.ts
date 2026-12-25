/**
 * A sensible player of the calls (M4k). They answer twice over, as a person would: at the start of a session while the
 * story has no site open (the story waits), and at its end, when the story has had its pick of the squads and one is
 * still free (a second squad, or a story that could not go). They send one only where the odds are fair. It rides on the
 * scripted Act II player through its `before` and `after` hooks, so it plays by the same public rules, and everything
 * else is that player's.
 */
import { MAX_SQUAD, MIN_SQUAD } from '../../src/data/missions/balance';
import { storySites } from '../../src/shared/campaign';
import { callBriefing, callCards } from '../../src/shared/calls';
import { applyAction } from '../../src/shared/colony/actions';
import { isAboard } from '../../src/shared/colony/colonists';
import type { ColonyAction, ColonyEvent, ColonyState } from '../../src/shared/colony/types';
import { soldierStrength } from '../../src/shared/missions/squad';
import { isLeader, needsLeader, notReady } from '../../src/shared/soldiers/readiness';

/** The player sends a squad when auto gives at least this: fair odds for a call. */
export const ANSWER_CHANCE = 60;

/** Apply an action to the state the scripted player holds (the hook hands us the object itself). */
export function actInPlace(s: ColonyState, action: ColonyAction, events?: ColonyEvent[]): boolean {
  const r = applyAction(s, action, s.minute);
  if (!r.ok) return false;
  events?.push(...r.events);
  for (const k of Object.keys(s)) delete (s as unknown as Record<string, unknown>)[k];
  Object.assign(s, r.state);
  return true;
}

/**
 * The squad a sensible player would send: the story keeps its best, so Eden gets the least seasoned rested soldiers that
 * still do the job, with the Engineer or leader the call needs. `strongest` turns that round.
 */
export function squadFor(s: ColonyState, callId: string, strongest = false): string[] | null {
  const call = s.calls?.open.find((c) => c.id === callId);
  const card = callCards(s).find((c) => c.id === callId);
  if (!call || !card) return null;
  const ready = s.colonists
    .filter(
      (c) =>
        c.soldier?.active &&
        isAboard(s, c) &&
        c.named === undefined &&
        c.soldier.woundedUntil <= s.minute &&
        (c.injuredUntil ?? 0) <= s.minute &&
        notReady(c.soldier, s.minute) === null &&
        !call.spent?.includes(c.id),
    )
    .sort(
      (a, b) =>
        (soldierStrength(a.soldier!, s.minute) - soldierStrength(b.soldier!, s.minute)) *
          (strongest ? -1 : 1) || (a.id < b.id ? -1 : 1),
    );
  if (ready.length < MIN_SQUAD) return null;
  const squad = ready.slice(0, strongest ? MAX_SQUAD : MIN_SQUAD);
  const need = (ok: (c: (typeof ready)[number]) => boolean): void => {
    if (squad.some(ok)) return;
    const extra = ready.find(ok);
    if (extra) squad[squad.length - 1] = extra;
  };
  if (card.kind === 'capture') need((c) => c.soldier!.classId === 'engineer');
  if (needsLeader(s)) need((c) => isLeader(c.soldier!));
  return squad.map((c) => c.id);
}

/** Answer what can be answered sensibly. Returns how many squads left. `when`: the start or the end of a session. */
export function answerCalls(
  s: ColonyState,
  events?: ColonyEvent[],
  when: 'before' | 'after' = 'after',
): number {
  if (s.campaign.mode !== 'story') return 0;
  // The finale takes everyone: Eden can wait.
  if (s.campaign.phase === 'convoy' || s.campaign.phase === 'plough') return 0;
  if (when === 'before' && storySites(s).some((x) => x.open)) return 0;
  let sent = 0;
  for (const card of callCards(s)) {
    if (card.refusal) continue;
    for (const strongest of [false, true]) {
      const squad = squadFor(s, card.id, strongest);
      if (!squad) continue;
      const brief = callBriefing(s, card.id, squad);
      if (!brief || brief.refusal || brief.chance < ANSWER_CHANCE) continue;
      const ok = actInPlace(
        s,
        {
          type: 'launchMission',
          kind: card.kind,
          hex: card.hex,
          soldierIds: squad,
          mode: 'auto',
          doctrine: card.silentOnly ? 'silent' : 'standard',
          callId: card.id,
        },
        events,
      );
      if (ok) sent++;
      break;
    }
  }
  return sent;
}
