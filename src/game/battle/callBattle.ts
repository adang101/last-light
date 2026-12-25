/**
 * A call's part of a hand-played battle's looks and words (M4k, pure): the board's theme, its pieces on their sockets,
 * the guest's and the courier's marks, what the objective line adds for the twist, and what is announced. The rules
 * put the twist on the battle (`shared/battle/twists`); this only reads it.
 */
import { getArchetype } from '../../data/calls';
import { t } from '../../i18n';
import {
  applyAction,
  evacZone,
  getVisibleEnemies,
  parseMap,
  survivorsSaved,
} from '../../shared/battle';
import type { Action, BattleState, MapDef, Pos } from '../../shared/battle';
import { callOutcome, nobodyOut } from '../../shared/calls/mission';
import { isSuccess } from '../../shared/missions/autoresolve';
import type { Call, ColonyState, MissionOutcome } from '../../shared/colony/types';
import type { CallBattle } from '../../shared/missions/battle';
import type { BoardTheme, CallSprite } from '../pixel/boardThemes';
import { callSiteTheme } from '../pixel/boardThemes';
import type { BoardThemeId } from '../pixel/tileAtlas';
import type { StatusId } from './fxArt';

/** The theme option for `prepareBattleArt` on a call's map. The lifeboat's also needs the crash site's set. */
export function callTheme(
  map: MapDef,
  call: Pick<CallBattle, 'archetype'>,
): { theme: { id: BoardThemeId; def: BoardTheme } } {
  const wreck = map.pois?.find((p) => p.tag === 'wreck');
  const focus = wreck?.pos ?? map.pods[0]?.units[0]?.pos ?? { x: 0, y: 0 };
  return {
    theme: {
      id: call.archetype === 'pod_beacon' ? 'call_pod' : 'call',
      def: callSiteTheme(call.archetype, parseMap(map).tiles, focus) ?? {},
    },
  };
}

export interface CallPiece {
  id: string;
  pos: Pos;
  s: CallSprite;
  spent: boolean;
}

const centre = (area: readonly Pos[], fallback: Pos): Pos => {
  if (area.length === 0) return fallback;
  const xs = area.map((p) => p.x);
  const ys = area.map((p) => p.y);
  return {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
};

/**
 * The call's pieces on the board now. A listening post with hard light has two pylons: the light's is picked by its id,
 * the post is the other.
 */
export function callPieces(state: BattleState, call: CallBattle): CallPiece[] {
  const out: CallPiece[] = [];
  const pois = state.pois ?? [];
  const done = state.objectiveDone === true;
  const light = state.hardLight;
  const lightPoi = light ? pois.find((p) => p.id === light.poiId) : undefined;
  if (lightPoi) {
    out.push({
      id: 'call:light',
      pos: lightPoi.pos,
      s: 'hard_light',
      spent: light!.broken === true,
    });
  }
  const socket = (tag: string) => pois.find((p) => p.tag === tag && p.id !== lightPoi?.id);
  const at = (id: string, s: CallSprite, tag: string, spent: boolean) => {
    const poi = socket(tag);
    if (poi) out.push({ id, pos: centre(poi.area, poi.pos), s, spent });
  };
  switch (call.archetype) {
    case 'pod_beacon': {
      const out_ = (state.survivors ?? []).every((x) => x.status === 'out');
      at('call:pod', 'call_pod', 'wreck', done && out_);
      break;
    }
    case 'precursor_cache':
      at('call:cache', 'call_cache', 'terminal', done);
      break;
    case 'quiet_ground':
      at('call:console', 'call_console', 'terminal', done);
      break;
    case 'listening_post':
      at('call:core', 'listening_core', 'pylon', done);
      break;
    default:
      break;
  }
  if (call.twist === 'no_dropship') {
    const way = pois.find((p) => p.tag === 'extraction');
    if (way) out.push({ id: 'call:walk', pos: way.pos, s: 'walk_out', spent: false });
  }
  return out;
}

/** The courier while it is still to be run down, and whether a soldier sees it now. */
export function courierNow(state: BattleState): { pos: Pos; seen: boolean } | null {
  const u = state.units.find((x) => x.id === state.courierId);
  if (!u || u.status === 'dead') return null;
  return { pos: u.pos, seen: getVisibleEnemies(state).some((x) => x.id === u.id) };
}

/** The units that carry a mark for this call: the guest, and a courier hunt's courier. */
export function callMarks(state: BattleState, call: CallBattle): Map<string, StatusId> {
  const out = new Map<string, StatusId>();
  if (call.guest !== undefined) out.set(call.guest, 'guest');
  if (state.courierId !== undefined) out.set(state.courierId, 'courier');
  return out;
}

/** A people call's count: who is out of how many, or null on a map with nobody to walk out. */
export function peopleOut(
  state: BattleState,
  call: Pick<CallBattle, 'archetype'>,
): { out: number; of: number } | null {
  const of = state.survivors?.length ?? 0;
  if (of === 0 || getArchetype(call.archetype).survivors === undefined) return null;
  return { out: survivorsSaved(state), of };
}

/**
 * Would this action take the last soldier out with people still on the ground, following or waiting? The count of them,
 * or 0. Tried on a copy, so those the squad takes with it from beside the zone do not count.
 */
export function leftByLeaving(
  state: BattleState,
  call: Pick<CallBattle, 'archetype'>,
  action: Action,
): number {
  if (action.type !== 'evac' || !peopleOut(state, call)) return 0;
  const r = applyAction(state, action);
  if (!r.ok || r.state.units.some((u) => u.team === 'player' && u.status === 'active')) return 0;
  return (r.state.survivors ?? []).filter((s) => s.status !== 'out').length;
}

/** What the objective line says for the twist and the clock, most pressing first. */
export function callNotes(
  state: BattleState,
  call: CallBattle,
  guestName: string | null,
): string[] {
  const out: string[] = [];
  const people = peopleOut(state, call);
  if (people && people.out < people.of && evacZone(state)) {
    out.push(t('battle.call.survivors', people));
  }
  const wave = state.wave;
  if (wave && !wave.done) out.push(t('battle.call.wave', { turn: wave.turn }));
  if (state.hardLight && !state.hardLight.broken) out.push(t('battle.call.hard_light'));
  const limit = getArchetype(call.archetype).clock ? state.mission?.turnLimit : undefined;
  if (limit !== undefined) {
    out.push(t('battle.call.clock', { count: Math.max(0, limit - state.turn + 1) }));
  }
  if (call.twist === 'no_dropship') out.push(t('battle.call.walk_out'));
  if (call.twist === 'scattered' && state.turn <= 2) out.push(t('battle.call.scattered'));
  if (guestName) out.push(t('battle.call.guest', { name: guestName }));
  if (call.twist === 'borrowed_ground') out.push(t('battle.call.borrowed'));
  // Said only once it is known: the squad has met the Aegis there.
  if (call.twist === 'false_call' && state.pods.some((p) => p.active)) {
    out.push(t(call.ambush ? 'battle.call.bait' : 'battle.call.real'));
  }
  return out;
}

/** The first words of a call's battle: the twist, said once. */
export function callOpening(
  call: CallBattle,
  o: { guestName: string | null; odds: number | null; wave: number | null },
): string {
  const vars = { name: o.guestName ?? '', odds: o.odds ?? 0, turn: o.wave ?? 0 };
  return t(`battle.call.opening.${call.twist}`, vars);
}

/** What a false call turns out to be, said when the squad first meets the Aegis there. */
export function revealLine(c: Pick<Call, 'twist' | 'trap'> | undefined): string | null {
  if (c?.twist !== 'false_call') return null;
  return t(c.trap === true ? 'battle.call.bait' : 'battle.call.real');
}

/** A finished call in words, for the after-action reports: how it came out, and what the beacon was. */
export function callAfterLines(
  state: Pick<ColonyState, 'calls' | 'missions'>,
  missionId: string,
  r: {
    outcome: MissionOutcome;
    auto: boolean;
    dead: readonly string[];
    kills?: Record<string, number>;
    survivors?: number;
  },
): string[] {
  const m = state.missions.find((x) => x.id === missionId);
  const c = m?.callId === undefined ? undefined : state.calls?.open.find((x) => x.id === m.callId);
  if (!m || !c) return [];
  const came = callOutcome(m, r.outcome, r);
  const empty = nobodyOut(c, r);
  const key = empty
    ? 'failed'
    : isSuccess(came)
      ? 'won'
      : came === 'partial'
        ? 'partial'
        : 'failed';
  const call = t(getArchetype(c.archetype).nameKey);
  const lines = [t(empty ? 'ui.calls.after.nobody' : `ui.calls.after.${key}`, { call })];
  if (key === 'failed') lines.push(t(getArchetype(c.archetype).costKey));
  const reveal = revealLine(c);
  if (reveal) lines.push(reveal);
  return lines;
}
