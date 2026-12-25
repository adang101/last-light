/**
 * The screens' models of the calls (M4k; pure): the chip, the list, the card and the news lines. The rules are
 * `src/shared/calls`; a false call's truth is never read here, only the odds the cards give. The squad's briefing is
 * the ordinary one (`../squads/briefingModel`), told which call it answers.
 */
import { getArchetype, getTwist } from '../../data/calls';
import { getModifier } from '../../data/missions/modifiers';
import { t } from '../../i18n';
import { callBriefing, callCard, callCards, callPairs } from '../../shared/calls';
import type { CallCard } from '../../shared/calls';
import { colonistName } from '../../shared/colony/colonists';
import type { ColonyState } from '../../shared/colony';
import type { Row } from '../colony/colonyText';
import { colonyKeys } from '../colony/art';
import { CALL_LAST_HOURS } from '../eden/art';
import type { SheetAction, SheetModel } from '../eden/sheetModel';
import { openingCallDraft } from '../squads/briefingModel';
import { placeLabel, spanText, chanceText } from '../squads/squadText';
import { callCardKey, callTime } from './art';

export const isLastHours = (minutesLeft: number): boolean => minutesLeft <= CALL_LAST_HOURS * 60;

export interface CallChipModel {
  count: number;
  /** Minutes on the shortest clock; null when a squad has every call. */
  minutesLeft: number | null;
  text: string;
  urgent: boolean;
}

/** The chip on Colony and Map. Cheap (it reads the open calls, builds no card): safe on every refresh. */
export function callChipModel(
  state: Pick<ColonyState, 'calls'>,
  minute: number,
): CallChipModel | null {
  let count = 0;
  let soonest = Infinity;
  for (const c of state.calls?.open ?? []) {
    if (c.missionId === undefined) {
      if (c.closesAt <= minute) continue;
      soonest = Math.min(soonest, c.closesAt - minute);
    }
    count++;
  }
  if (count === 0) return null;
  if (soonest === Infinity) {
    return { count, minutesLeft: null, urgent: false, text: t('ui.calls.chip_taken', { count }) };
  }
  const urgent = isLastHours(soonest);
  return {
    count,
    minutesLeft: soonest,
    urgent,
    // The last hours are said in words as well as shown in colour.
    text: t(urgent ? 'ui.calls.chip_last' : 'ui.calls.chip', { count, time: spanText(soonest) }),
  };
}

export const payLine = (c: CallCard): string => t(c.payKey, c.payVars);
export const costLine = (c: CallCard): string => t(c.costKey);
export const cardArtKey = (c: CallCard): string =>
  callCardKey(c.archetype, c.region, callTime(Number(c.id.slice('call'.length)) || 0));

export function timeLine(c: CallCard): string {
  if (c.missionId !== null) return t('ui.calls.taken');
  return t(isLastHours(c.minutesLeft) ? 'ui.calls.closes_last' : 'ui.calls.closes', {
    time: spanText(c.minutesLeft),
  });
}

export function guestName(state: ColonyState, c: Pick<CallCard, 'twist'>): string | null {
  const { givenKey, familyKey } = c.twist.vars;
  if (!givenKey || !familyKey) return null;
  const who = state.colonists.find((x) => x.givenKey === givenKey && x.familyKey === familyKey);
  return who ? colonistName(who, t) : `${t(givenKey)} ${t(familyKey)}`;
}

/** The twist in one line, its name first: what makes this call different. */
export function twistLine(state: ColonyState, c: CallCard): string {
  const guest = guestName(state, c);
  return t('ui.calls.twist_line', {
    name: t(c.twist.nameKey),
    desc: guest
      ? t('ui.calls.guest_named', { name: guest })
      : c.twist.id === 'guest'
        ? t('ui.calls.guest_gone')
        : t(c.twist.descKey, { turn: c.twist.vars.turn ?? 0, odds: c.twist.vars.odds ?? 0 }),
  });
}

/** The twist by its name alone (a guest by theirs). */
export function shortTwist(state: ColonyState, c: CallCard): string {
  const guest = guestName(state, c);
  if (guest) return t('ui.calls.guest_short', { name: guest });
  return c.twist.id === 'guest' ? t('ui.calls.guest_gone') : t(c.twist.nameKey);
}

/** One line for the buttons that start a chapter's finale, while soldiers are out answering a call. */
export function soldiersOutRows(state: Pick<ColonyState, 'missions'>): Row[] {
  const n = state.missions
    .filter((m) => m.callId !== undefined)
    .reduce((sum, m) => sum + m.soldierIds.length, 0);
  return n > 0 ? [{ kind: 'warn', text: t('ui.calls.soldiers_out', { n }), top: true }] : [];
}

/** The garrison as intel allows. */
export function garrisonLine(c: CallCard): string {
  const g = c.garrison;
  if (g.intel === 'none' || g.podCount === null) return t('ui.calls.garrison_unknown');
  if (!g.pods) return t('ui.calls.garrison_pods', { count: g.podCount });
  const counts = new Map<string, number>();
  for (const e of g.pods.flat()) counts.set(e, (counts.get(e) ?? 0) + 1);
  const list = [...counts].map(([id, n]) => t(`ui.squads.brief.unit.${id}`, { n })).join(', ');
  return t('ui.calls.garrison_full', { list });
}

export const payIconKey = (c: CallCard): string | null => {
  const p = c.pay;
  const id =
    p.colonists !== undefined
      ? 'call.pay.colonists'
      : p.stopsStrike
        ? 'call.pay.no_strike'
        : p.detection !== undefined
          ? 'call.pay.detection'
          : p.signature !== undefined
            ? 'call.pay.signature'
            : p.intel || p.intelRegion
              ? 'call.pay.intel'
              : p.gear
                ? 'call.pay.gear'
                : null;
  return id ? colonyKeys.regionIcon(id) : null;
};

const costIconKey = (c: CallCard): string =>
  colonyKeys.regionIcon(`call.cost.${getArchetype(c.archetype).cost.id}`);

const withArt = (row: Row, key: string | null): Row => (key ? { ...row, art: { key } } : row);

export interface CallOdds {
  chance: number;
  chanceIfTrap: number | null;
  /** How many soldiers the odds are for. */
  squad: number;
  /** Why the best squad could not be launched, or null. */
  refusal: string | null;
}

const oddsMemo = new WeakMap<ColonyState, Map<string, CallOdds | null>>();

/** The best squad's odds, for the card. Trying a launch copies the state, so it is kept per state and minute. */
export function cardOdds(state: ColonyState, id: string, minute: number): CallOdds | null {
  let byId = oddsMemo.get(state);
  if (!byId) oddsMemo.set(state, (byId = new Map()));
  const key = `${id}|${minute}`;
  const have = byId.get(key);
  if (have !== undefined) return have;
  const draft = openingCallDraft(state, id, minute);
  const b =
    draft && draft.soldierIds.length > 0
      ? callBriefing(state, id, draft.soldierIds, { doctrine: draft.doctrine, mode: draft.mode })
      : null;
  const out = b
    ? {
        chance: b.chance,
        chanceIfTrap: b.chanceIfTrap,
        squad: draft!.soldierIds.length,
        refusal: b.refusal,
      }
    : null;
  byId.set(key, out);
  return out;
}

export interface CardOptions {
  /** A squad's odds are shown (false for a taken call). */
  letGoArmed?: boolean;
  /** A short screen: the picture and Wren's line go under the buttons, so Send a squad stays in sight. */
  compact?: boolean;
  /** The sheet's share of the screen. */
  sheetFrac?: number;
}

export const CARD_SHEET_FRAC = 0.86;

/** The call's card: everything that matters stands above the buttons. Null when the call has gone. */
export function callCardModel(
  state: ColonyState,
  id: string,
  minute: number,
  o: CardOptions = {},
): SheetModel | null {
  const c = callCard(state, id, minute);
  if (!c) return null;
  const top = (row: Row): Row => ({ ...row, top: true });
  const picture: Row = { kind: 'card', text: '', art: { key: cardArtKey(c), w: 360, h: 120 } };
  const wren: Row = { kind: 'dim', text: t(c.lineKey) };
  const rows: Row[] = [
    { kind: 'title', text: t(c.nameKey) },
    {
      kind: 'sub',
      text: t('ui.calls.where', {
        kind: t('ui.calls.from_eden'),
        place: placeLabel(state, c.hex),
      }),
    },
  ];
  if (!o.compact) rows.push(top(picture), top(wren));
  // On a short screen only the clock, the twist's name, the pair, the price and the odds stand above the buttons.
  const more = (row: Row): void => void (o.compact ? below.push(row) : rows.push(top(row)));
  const below: Row[] = [];
  rows.push(
    top(
      withArt(
        {
          kind: isLastHours(c.minutesLeft) && c.missionId === null ? 'warn' : 'text',
          text: timeLine(c),
        },
        colonyKeys.regionIcon('call.time'),
      ),
    ),
    top(
      withArt(
        { kind: 'text', text: o.compact ? shortTwist(state, c) : twistLine(state, c) },
        colonyKeys.regionIcon(`call.twist.${c.twist.id}`),
      ),
    ),
  );
  if (c.modifier) {
    const m = getModifier(c.modifier)!;
    more({ kind: 'text', text: t('ui.calls.modifier', { name: t(m.nameKey) }) });
  }
  if (c.pairedWith) {
    const other = callCard(state, c.pairedWith, minute);
    rows.push(
      top(
        withArt(
          { kind: 'warn', text: t('ui.calls.pair_with', { call: other ? t(other.nameKey) : '' }) },
          colonyKeys.regionIcon('call.pair'),
        ),
      ),
    );
  }
  if (c.chain > 1) {
    more(withArt({ kind: 'text', text: t('call.lead') }, colonyKeys.regionIcon('call.lead')));
  }
  if (c.theirs) more({ kind: 'text', text: t('call.theirs') });
  more({ kind: 'text', text: garrisonLine(c) });
  rows.push(
    top(withArt({ kind: 'text', text: t('ui.calls.pays', { pay: payLine(c) }) }, payIconKey(c))),
    top(
      withArt(
        { kind: 'text', text: t('ui.calls.if_let_go', { cost: costLine(c) }) },
        costIconKey(c),
      ),
    ),
  );
  const odds = c.missionId === null ? cardOdds(state, id, minute) : null;
  if (odds) {
    rows.push(
      top(
        odds.chanceIfTrap === null
          ? {
              kind: 'kv',
              text: t('ui.calls.odds', { count: odds.squad }),
              value: chanceText(odds.chance),
            }
          : {
              kind: 'kv',
              text: t('ui.calls.odds_trap', { count: odds.squad }),
              value: t('ui.calls.odds_both', {
                real: chanceText(odds.chance),
                trap: chanceText(odds.chanceIfTrap),
              }),
            },
      ),
    );
  }
  // below the buttons: the rest, and on a short screen what was moved down
  if (o.compact) rows.push(...below, picture, wren);
  rows.push({
    kind: 'dim',
    text: t(getTwist(c.twist.id).descKey, {
      turn: c.twist.vars.turn ?? 0,
      odds: c.twist.vars.odds ?? 0,
    }),
  });
  if (c.silentOnly) rows.push({ kind: 'dim', text: t('ui.calls.silent_only') });

  const actions: SheetAction[] = [];
  if (c.missionId !== null) {
    actions.push({
      id: 'call_mission',
      labelKey: 'ui.calls.action.mission',
      enabled: true,
      primary: true,
      command: { kind: 'mission', missionId: c.missionId },
    });
  } else if (o.letGoArmed) {
    // Only the question stands above the two answers, so both are in sight on any screen.
    for (const r of rows.slice(2)) delete r.top;
    rows.splice(2, 0, top({ kind: 'warn', text: t('ui.calls.confirm', { cost: costLine(c) }) }));
    actions.push(
      {
        id: 'call_keep',
        labelKey: 'ui.calls.action.keep',
        enabled: true,
        primary: true,
        command: { kind: 'ui', id: 'call_keep' },
      },
      {
        id: 'call_letgo_yes',
        labelKey: 'ui.calls.action.let_go_yes',
        enabled: true,
        danger: true,
        command: { kind: 'dispatch', action: { type: 'letGoCall', callId: id } },
      },
    );
  } else {
    const refusal = c.refusal ?? odds?.refusal ?? null;
    actions.push({
      id: 'call_send',
      labelKey: 'ui.calls.action.send',
      enabled: c.refusal === null,
      ...(c.refusal !== null ? { reasonKey: refusal ?? c.refusal } : {}),
      primary: true,
      command: { kind: 'ui', id: 'call_send' },
    });
    actions.push({
      id: 'call_letgo',
      labelKey: 'ui.calls.action.let_go',
      enabled: true,
      small: true,
      command: { kind: 'ui', id: 'call_letgo' },
    });
  }
  return { rows, actions, sheetFrac: o.sheetFrac ?? CARD_SHEET_FRAC };
}

export interface CallBlock {
  id: string;
  name: string;
  time: string;
  urgent: boolean;
  art: string;
  lines: { icon: string | null; text: string }[];
}

export interface CallGroup {
  /** Two calls one squad cannot both take: shown side by side (or one above the other). */
  paired: boolean;
  blocks: CallBlock[];
}

function block(state: ColonyState, c: CallCard): CallBlock {
  return {
    id: c.id,
    name: t(c.nameKey),
    time: timeLine(c),
    urgent: c.missionId === null && isLastHours(c.minutesLeft),
    art: cardArtKey(c),
    lines: [
      { icon: colonyKeys.regionIcon(`call.twist.${c.twist.id}`), text: shortTwist(state, c) },
      { icon: payIconKey(c), text: t('ui.calls.pays', { pay: payLine(c) }) },
      { icon: costIconKey(c), text: t('ui.calls.if_let_go', { cost: costLine(c) }) },
    ],
  };
}

/** The list of calls: pairs kept together, the one closing first leading. */
export function callListModel(state: ColonyState, minute: number): CallGroup[] {
  const cards = callCards(state, minute);
  const pairs = callPairs(state);
  const done = new Set<string>();
  const out: CallGroup[] = [];
  for (const c of cards) {
    if (done.has(c.id)) continue;
    const pair = pairs.find((p) => p.includes(c.id));
    const members = pair
      ? pair.map((id) => cards.find((x) => x.id === id)).filter((x): x is CallCard => !!x)
      : [c];
    for (const m of members) done.add(m.id);
    out.push({ paired: members.length > 1, blocks: members.map((m) => block(state, m)) });
  }
  return out;
}

/**
 * The quiet notices: a call that has opened, or one that has come into its last hours, each said once. `said` is the
 * caller's memory (it lasts the session: the away report tells what happened before it).
 */
export function callNews(
  state: Pick<ColonyState, 'calls'>,
  minute: number,
  said: Set<string>,
): string | null {
  for (const c of state.calls?.open ?? []) {
    if (c.missionId !== undefined || c.closesAt <= minute) continue;
    const name = t(getArchetype(c.archetype).nameKey);
    const time = spanText(c.closesAt - minute);
    const last = isLastHours(c.closesAt - minute);
    if (!said.has(`${c.id}:open`)) {
      said.add(`${c.id}:open`);
      if (last) said.add(`${c.id}:last`);
      return t(last ? 'ui.calls.news_last' : 'ui.calls.news_open', { call: name, time });
    }
    if (last && !said.has(`${c.id}:last`)) {
      said.add(`${c.id}:last`);
      return t('ui.calls.news_last', { call: name, time });
    }
  }
  return null;
}
