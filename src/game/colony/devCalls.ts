/**
 * Dev only (M4k): put chosen calls on a new colony's board, so their screens and battles can be looked at without
 * waiting for Eden to offer them. `?story=act2&calls=pod_beacon:guest,listening_post:hard_light` opens those calls;
 * `&fight=pod_beacon:guest` also sends a squad by hand to the first one and runs the clock to its landing. Never
 * reached in a production build.
 */
import { ARCHETYPES, getArchetype } from '../../data/calls';
import type { ArchetypeId, TwistId } from '../../data/calls';
import { openCall } from '../../shared/calls/draw';
import { newCalls } from '../../shared/calls/state';
import { applyAction } from '../../shared/colony/actions';
import { simulate } from '../../shared/colony/sim';
import { cloneState } from '../../shared/colony/state';
import type { Call, ColonyState } from '../../shared/colony';
import { launchAction, openingCallDraft } from '../squads/briefingModel';

/** How long before now the colony begins when a squad must have landed already. */
export const DEV_FIGHT_LEAD = 8 * 60;
/** How many rolls are tried for the twist asked for. */
const TRIES = 400;

export interface Pairing {
  archetype: ArchetypeId;
  twist: TwistId;
}

/** `a:twist,b:twist`, keeping only pairings the data allows. */
export function parsePairings(text: string | null): Pairing[] {
  return (text ?? '').split(',').flatMap((part) => {
    const [id, twist] = part.trim().split(':');
    const a = ARCHETYPES.find((x) => x.id === id);
    if (!a) return [];
    const t = a.twists.find((x) => x === twist) ?? (twist ? undefined : a.twists[0]);
    return t ? [{ archetype: a.id, twist: t }] : [];
  });
}

/** Open one call of a chosen pairing: rolls the call's number on until the twist comes up. Null if it never does. */
function openChosen(
  s: ColonyState,
  p: Pairing,
  apart: string | undefined,
): { state: ColonyState; call: Call } | null {
  const from = s.calls?.count ?? 0;
  for (let k = from; k < from + TRIES; k++) {
    const next = cloneState(s);
    const calls = (next.calls ??= newCalls());
    calls.count = k;
    calls.last = null;
    const call = openCall(next, next.minute, {
      archetype: p.archetype,
      ...(apart ? { apart } : {}),
    });
    if (call?.archetype === p.archetype && call.twist === p.twist) return { state: next, call };
  }
  return null;
}

/** The chosen calls on the board; two of them in a row are offered as a pair when they stand far enough apart. */
export function withCalls(state: ColonyState, wanted: readonly Pairing[]): ColonyState {
  let s = state;
  const made: string[] = [];
  for (const [i, p] of wanted.slice(0, 2).entries()) {
    const firstHex = i === 1 ? s.calls?.open.find((c) => c.id === made[0])?.hex : undefined;
    const got = openChosen(s, p, firstHex);
    if (!got) continue;
    s = got.state;
    made.push(got.call.id);
  }
  const calls = s.calls;
  if (!calls) return s;
  if (made.length === 2) {
    const [a, b] = made.map((id) => calls.open.find((c) => c.id === id)!);
    a!.pair = b!.id;
    b!.pair = a!.id;
  }
  // Nothing else is drawn on top of what was asked for.
  calls.nextAt = s.minute + 7 * 1440;
  calls.lead = null;
  return s;
}

/** Send the best squad by hand to the first open call and carry the colony to `now`. */
export function withLanding(state: ColonyState, now: number): ColonyState {
  const c = state.calls?.open[0];
  if (!c) return state;
  const draft = openingCallDraft(state, c.id, state.minute);
  if (!draft) return state;
  const sent = applyAction(
    state,
    launchAction(getArchetype(c.archetype).kind, c.hex, { ...draft, mode: 'manual' }),
    state.minute,
  );
  return sent.ok ? simulate(sent.state, now).state : state;
}
