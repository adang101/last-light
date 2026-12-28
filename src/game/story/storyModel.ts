/**
 * What the story screens say (pure, M3e part 4): Wren's objectives panel and its chip, the waiting event's card and
 * chip, the chapter cards (start, with the last chapter's outro), the prologue and Hale's arrival, the wake choice,
 * Hold the Landfall's night and its sacrifice chooser, and the Act I ending. Every number and flag is read from the
 * state through the campaign selectors; nothing here changes it. An existing colony (sandbox) has no story screens.
 */
import { gesture } from '../ui/pointer';
import { soldiersOutRows } from '../calls/model';
import { HOLD_SACRIFICE_FROM_WAVE, REARGUARD_MINUTES } from '../../data/campaign/balance';
import { REBUILD_ALLOYS, REBUILD_MINUTES } from '../../data/eden/shuttle';
import { ACT_TWO_EVENTS } from '../../data/campaign/actTwo';
import { getImprovementDef } from '../../data/eden/improvements';
import { t } from '../../i18n';
import { sheetRows } from './pages';
import type { MessageVars } from '../../i18n';
import {
  campaignView,
  canHoldRearguard,
  holdView,
  killableImprovement,
  objectives,
  pendingEvent,
  wakeView,
} from '../../shared/colony';
import type { ColonyAction, ColonyState, HoldSacrifice, WakeChoice } from '../../shared/colony';
import { colonistName } from '../../shared/colony/colonists';
import { hexGarrison } from '../../shared/aegis';
import { hexKey } from '../../shared/eden/hex';
import { edenIndex, isCentre } from '../../shared/eden/rules';
import { PROLOGUE_AUTO_MINUTES } from '../../data/vault/balance';
import type { Row } from '../colony/colonyText';
import { placeLabel, spanText } from '../squads/squadText';
import { actTwoChip, actTwoWren, eventTrust, nextActTwoCard } from './actTwoModel';
import { actOneScene, eventPlace, scene } from './scenes';
import { portraitKey, storyKeys } from './art';
import type { ActTwoCard, ChapterCard, PortraitExpression, StoryCast } from './art';

/** Who tells each Act I event (their portrait is on its card). */
export const EVENT_SPEAKER: Readonly<Record<string, StoryCast>> = {
  wren_static: 'wren',
  moreau_still: 'moreau',
  takeda_ash: 'takeda',
  okafor_drill: 'okafor_reyes',
  hydro_blight: 'takeda',
  ration_crate: 'wren',
  night_watch: 'okafor_reyes',
  mote_wreck: 'moreau',
  cradle_fault: 'takeda',
  faint_beacon: 'wren',
  ash_rain: 'takeda',
  hale_tags: 'hale',
  // Act II (M4g)
  sweep_echo: 'wren',
  lamp_order: 'wren',
  river_seed: 'takeda',
  dampener_hum: 'moreau',
  high_command_ping: 'okafor_reyes',
  glass_storm: 'moreau',
  wreck_dreams: 'takeda',
  cinder_oath: 'hale',
  home_letters: 'okafor_reyes',
  grey_patient: 'takeda',
  watching_mote: 'moreau',
  first_harvest: 'takeda',
  courier_case: 'okafor_reyes',
};

/** A button on a story sheet: the colony action it sends, or a step inside the sheet. */
export interface StoryAction {
  id: string;
  labelKey: string;
  vars?: MessageVars;
  enabled: boolean;
  reasonKey?: string;
  reasonVars?: MessageVars;
  primary?: boolean;
  danger?: boolean;
  command:
    | { kind: 'dispatch'; action: ColonyAction }
    /** Close the sheet (and remember a card as read). */
    | { kind: 'close' }
    /** A step inside the sheet: the view reads `id`. */
    | { kind: 'step'; id: string; arg?: string };
}

export interface StorySheet {
  rows: Row[];
  actions: StoryAction[];
  /** The buttons sit under the title, above the details (a long sheet whose choices must not be scrolled for). */
  actionsFirst?: boolean;
}

const portrait = (who: StoryCast, expr: PortraitExpression = 'neutral', act: number = 1) => ({
  key: portraitKey(who, expr, act),
  large: true,
});

const ACT_TWO_EVENT_IDS: ReadonlySet<string> = new Set([
  ...ACT_TWO_EVENTS.map((e) => e.id),
  'courier_case',
]);

/** The name of a speaker as the cast table gives it ("Wren", "Cmdr. Okafor-Reyes"). */
export const speakerName = (who: StoryCast): string => t(`ui.story.speaker.${who}`);

// --- the shuttle -------------------------------------------------------------------------------------------------

/** The shuttle is shot down and waits for a rebuild: a new player must never be silently stuck behind it. */
export const shuttleGrounded = (state: ColonyState): boolean => state.eden.shuttle.destroyed;

/** Wren's words about the grounded shuttle (the rebuild cost, what the player has, and that queued colonists wait). */
export function groundedLine(state: ColonyState): string {
  return t('ui.story.grounded', {
    alloys: REBUILD_ALLOYS,
    span: spanText(REBUILD_MINUTES),
    have: Math.floor(state.resources.alloys),
  });
}

// --- the prologue ------------------------------------------------------------------------------------------------

/** Minutes until the Bridge sends the crew into the first struck room, or null once a room is chosen. */
export function prologueWait(state: ColonyState, minute: number): number | null {
  const p = state.vault.prologue;
  if (!p || p.saved !== null) return null;
  return Math.max(0, p.startedAt + PROLOGUE_AUTO_MINUTES - minute);
}

// --- Wren's panel and chip -----------------------------------------------------------------------------------------

export interface ChipModel {
  text: string;
  /** `alert`: something needs the player now (a grounded shuttle, the prologue's choice, a night to call). */
  tone: 'plain' | 'alert';
}

/** The Wren chip: where the story is in two or three words. Null outside the story (and after Act I). */
export function wrenChip(state: ColonyState, minute: number): ChipModel | null {
  const c = campaignView(state);
  if (c.mode !== 'story') return null;
  if (c.phase === 'prologue') {
    const left = prologueWait(state, minute);
    return {
      text:
        left === null
          ? t('ui.story.chip.saved')
          : t('ui.story.chip.prologue', { span: spanText(Math.max(1, left)) }),
      tone: left === null ? 'plain' : 'alert',
    };
  }
  if (c.canBeginActTwo) return { text: t('campaign.act2.begin'), tone: 'alert' };
  if (c.complete) return { text: t('ui.story.chip.done'), tone: 'plain' };
  if (shuttleGrounded(state)) return { text: t('ui.story.chip.grounded'), tone: 'alert' };
  if (c.act >= 2) {
    const chip = actTwoChip(state);
    if (chip) return chip;
  }
  if (c.phase === 'hold') {
    const h = holdView(state);
    return {
      text: t(h?.status === 'running' ? 'ui.story.chip.night' : 'ui.story.chip.hold'),
      tone: h?.needsSacrifice || h?.status === 'ready' ? 'alert' : 'plain',
    };
  }
  if (c.phase === 'boss') return { text: t('ui.story.chip.boss'), tone: 'alert' };
  const goals = objectives(state);
  const done = goals.filter((g) => g.done).length;
  return {
    text: t('ui.story.chip.goals', { done, total: goals.length }),
    tone: 'plain',
  };
}

/** The waiting event's chip (never blocks play), or null. */
export function eventChip(state: ColonyState): ChipModel | null {
  const ev = pendingEvent(state);
  if (!ev || state.campaign.mode !== 'story') return null;
  return { text: t('ui.story.chip.event'), tone: 'alert' };
}

/** Wren's panel: the chapter, its goals with progress, what to do next, and anything that is stuck. */
export function wrenSheet(state: ColonyState, minute: number): StorySheet {
  const view = campaignView(state);
  const rows: Row[] = [
    { kind: 'title', text: t('campaign.wren.title'), art: portrait('wren', 'neutral', view.act) },
  ];
  const actions: StoryAction[] = [];
  if (view.phase === 'prologue') {
    rows.push({ kind: 'sub', text: t('campaign.prologue.title') });
    rows.push({ kind: 'text', text: t('campaign.prologue.text') });
    const left = prologueWait(state, minute);
    if (left !== null) {
      rows.push({
        kind: 'warn',
        text: t('ui.story.prologue.bridge', { span: spanText(Math.max(1, left)) }),
      });
    }
    return { rows, actions };
  }
  const name = view.nameKey ? t(view.nameKey) : '';
  rows.push({
    kind: 'sub',
    text: view.phase === 'chapter' ? t('ui.story.chapter_line', { n: view.chapter, name }) : name,
  });
  if (shuttleGrounded(state)) {
    rows.push({ kind: 'warn', text: groundedLine(state) });
  }
  const ev = pendingEvent(state);
  if (ev) {
    rows.push({ kind: 'head', text: t('ui.story.event_waiting') });
    rows.push({ kind: 'text', text: t(ev.titleKey) });
    actions.push({
      id: 'read_event',
      labelKey: 'ui.story.read',
      enabled: true,
      primary: true,
      command: { kind: 'step', id: 'event' },
    });
  }
  if (view.act >= 2) {
    const two = actTwoWren(state, minute);
    rows.push(...two.rows);
    actions.push(...two.actions);
  } else if (view.phase === 'chapter') {
    rows.push({ kind: 'head', text: t('campaign.wren.objectives') });
    for (const g of objectives(state)) {
      rows.push({
        kind: 'kv',
        text: t(g.nameKey),
        value: g.done
          ? t('campaign.wren.done')
          : g.need > 1
            ? t('ui.story.progress', { have: g.have, need: g.need })
            : t('ui.story.not_yet'),
      });
      if (g.need > 1) {
        rows.push({
          kind: 'bar',
          text: '',
          frac: g.need > 0 ? g.have / g.need : 0,
          tone: g.done ? 'good' : 'mid',
        });
      }
      if (!g.done) rows.push({ kind: 'dim', text: gesture(g.hintKey) });
    }
    const wake = wakeView(state);
    if (wake.available || wake.choice) {
      rows.push({ kind: 'head', text: t('campaign.goal.wake') });
      rows.push({ kind: 'dim', text: t('campaign.goal.wake.hint') });
      actions.push({
        id: 'open_wake',
        labelKey: 'ui.story.open_wake',
        enabled: true,
        primary: wake.available,
        command: { kind: 'step', id: 'wake' },
      });
    }
  } else if (view.phase === 'hold') {
    rows.push({ kind: 'text', text: t('campaign.hold.ready') });
    actions.push({
      id: 'open_hold',
      labelKey: 'ui.story.open_hold',
      enabled: true,
      primary: true,
      command: { kind: 'step', id: 'hold' },
    });
  } else if (view.phase === 'boss') {
    rows.push({ kind: 'text', text: t('campaign.chapter.5.intro.boss') });
  } else if (view.complete) {
    rows.push({ kind: 'text', text: t('campaign.ending.tbc.text') });
    if (view.canBeginActTwo) {
      actions.push({
        id: 'begin_act2',
        labelKey: 'campaign.act2.begin',
        enabled: true,
        primary: true,
        command: { kind: 'dispatch', action: { type: 'beginActTwo' } },
      });
    }
    actions.push({
      id: 'ending',
      labelKey: 'ui.story.replay_ending',
      enabled: true,
      command: { kind: 'step', id: 'ending' },
    });
  }
  // Act II's panel is long (its goals, what they wait on, trust): the jumps sit at the top of it
  return view.act >= 2 ? { rows, actions, actionsFirst: true } : { rows, actions };
}

// --- event cards -------------------------------------------------------------------------------------------------

/** The waiting event as a card: who speaks, what happens, one button per choice (the safe one marked). */
export function eventSheet(state: ColonyState): StorySheet | null {
  const ev = pendingEvent(state);
  if (!ev) return null;
  const who = EVENT_SPEAKER[ev.id];
  const rows: Row[] = [
    {
      kind: 'title',
      text: t(ev.titleKey),
      ...(who ? { art: portrait(who, 'neutral', state.campaign.act) } : {}),
    },
    { kind: 'sub', text: eventPlace(ev.id) },
    ...sheetRows(t(ev.textKey)),
    { kind: 'dim', text: t('campaign.event.safe') },
  ];
  const trust = state.campaign.act >= 2 ? eventTrust(state) : [];
  const actions: StoryAction[] = ev.choices.map((ch) => ({
    id: `choice_${ch.index}`,
    labelKey: trust[ch.index]
      ? 'ui.act2.event.choice'
      : ch.safe
        ? 'ui.story.choice_safe'
        : 'ui.story.choice',
    vars: trust[ch.index]
      ? {
          text: t(ch.safe ? 'ui.story.choice_safe' : 'ui.story.choice', { text: t(ch.labelKey) }),
          trust: trust[ch.index]!,
        }
      : { text: t(ch.labelKey) },
    enabled: ch.affordable,
    ...(ch.affordable ? {} : { reasonKey: 'campaign.event.afford' }),
    primary: ch.safe,
    command: {
      kind: 'dispatch',
      action: { type: 'answerEvent', eventId: ev.id, choice: ch.index },
    },
  }));
  return { rows, actions };
}

/** The result of an answered event: the line the choice earned, and Close. */
export function eventResultSheet(eventId: string, choice: number): StorySheet {
  const who = EVENT_SPEAKER[eventId];
  return {
    rows: [
      {
        kind: 'title',
        text: t(`campaign.event.${eventId}.title`),
        ...(who ? { art: portrait(who, 'warm', ACT_TWO_EVENT_IDS.has(eventId) ? 2 : 1) } : {}),
      },
      { kind: 'sub', text: eventPlace(eventId) },
      ...sheetRows(t(`campaign.event.${eventId}.result.${choice}`)),
    ],
    actions: [
      {
        id: 'close',
        labelKey: 'ui.story.ok',
        enabled: true,
        primary: true,
        command: { kind: 'close' },
      },
    ],
  };
}

// --- cards (full-screen): the prologue, chapters, Hale -----------------------------------------------------------

export interface CardModel {
  /** Remembered when read (so it shows once). */
  id: string;
  /** The picture: a chapter card key, or a portrait. */
  art: string;
  /** Portrait-format card art fills the screen; a portrait card is a small panel. */
  kind: 'chapter' | 'portrait' | 'picture';
  /** No portrait beside the words (a scene seen by somebody with no face in the game). */
  faceless?: boolean;
  /** Buttons on the last page instead of the one; Skip leads to them. */
  choices?: { labelKey: string; run(): void }[];
  /** Whose scene it is, or who speaks the lines (their small portrait sits beside them on a chapter card). */
  speaker: StoryCast;
  /** Where a narrated scene takes place: shown over the words instead of the speaker's name. */
  place?: string;
  /** The act whose look the speaker wears (Act I when absent). */
  act?: number;
  kicker: string;
  title: string;
  lines: string[];
  /** The goal line under the title (chapter cards). */
  goals: string[];
  buttonKey: string;
  /** What the button leads on to, once the card is read (Act II's moments). */
  then?: string;
}

/** A chapter's card: Act I's 1 to 5, Act II's 5 to 9 (9 is its finale). */
export const chapterCardKey = (n: number, act: number = 1): string =>
  act >= 2
    ? storyKeys.actTwoCard(`chapter${Math.max(5, Math.min(9, n))}` as ActTwoCard)
    : storyKeys.chapter(Math.max(1, Math.min(5, n)) as ChapterCard);

/** The previous chapter's outro line, said at the start of the next one. */
function outroOf(n: number, state: ColonyState): string | null {
  if (n === 0) {
    const saved = state.campaign.choices.saved;
    return t('campaign.prologue.done', {
      room: saved === undefined ? '' : t(`room.${saved}.name`),
    });
  }
  return n >= 1 && n <= 4 ? t(`campaign.chapter.${n}.outro`) : null;
}

/** The goals of a chapter, as short lines for its card. */
function goalLines(state: ColonyState): string[] {
  return objectives(state).map((g) => t(g.nameKey));
}

/**
 * The next card to show, or null: the chapter that has begun (with the last chapter's outro),
 * Hale's arrival, and the ending. `seen` is what the player has already read.
 */
export function nextCard(state: ColonyState, seen: (id: string) => boolean): CardModel | null {
  const view = campaignView(state);
  // the prologue's own captions and cards are the prologue screens' (src/game/prologue); the story's first card is chapter 1's
  if (view.mode !== 'story') return null;
  if (view.act >= 2) return nextActTwoCard(state, seen);
  // she comes aboard before the chapter that finds her here
  if (state.campaign.flags.includes('hale_joined') && !seen('hale')) {
    return {
      id: 'hale',
      art: storyKeys.portrait('hale', 'stern'),
      kind: 'portrait',
      ...scene('hale', 'shuttle_bay'),
      kicker: t('ui.story.card.joins'),
      title: speakerName('hale'),
      lines: [t('campaign.hale.arrival')],
      goals: [],
      buttonKey: 'ui.story.ok',
    };
  }
  const chapterId = `chapter:${view.chapter}`;
  if (view.phase === 'chapter' && view.chapter >= 1 && !seen(chapterId)) {
    const outro = outroOf(view.chapter - 1, state);
    return {
      id: chapterId,
      art: chapterCardKey(view.chapter),
      kind: 'chapter',
      ...actOneScene(view.chapter),
      kicker: t('ui.story.card.chapter', { n: view.chapter }),
      title: view.nameKey ? t(view.nameKey) : '',
      lines: [...(outro ? [outro] : []), view.introKey ? t(view.introKey) : ''].filter(Boolean),
      goals: goalLines(state),
      buttonKey: 'ui.story.card.go',
    };
  }
  if (view.phase === 'hold' && !seen('chapter:5')) {
    return {
      id: 'chapter:5',
      art: chapterCardKey(5),
      kind: 'chapter',
      ...actOneScene(5),
      kicker: t('ui.story.card.finale'),
      title: t('campaign.chapter.5.name'),
      lines: [t('campaign.chapter.4.outro'), t('campaign.chapter.5.intro.hold')],
      goals: [],
      buttonKey: 'ui.story.card.go',
    };
  }
  if (view.phase === 'boss' && !seen('boss')) {
    return {
      id: 'boss',
      art: storyKeys.chapter('boss'),
      kind: 'chapter',
      ...actOneScene(5),
      kicker: t('ui.story.card.finale'),
      title: t('campaign.site.canyon_mouth.name'),
      lines: [t('campaign.hold.won.card'), t('campaign.chapter.5.intro.boss')],
      goals: [],
      buttonKey: 'ui.story.card.go',
    };
  }
  return null;
}

/** Act I is over and the ending has not been seen. */
export const endingDue = (state: ColonyState, seen: (id: string) => boolean): boolean =>
  campaignView(state).complete && !seen('ending');

// --- the wake ------------------------------------------------------------------------------------------------------

/** The wake choice sheet: two groups of sleepers, their cost, and a confirm step because it cannot be undone. */
export function wakeSheet(state: ColonyState, pick: WakeChoice | null): StorySheet {
  const w = wakeView(state);
  const rows: Row[] = [
    { kind: 'title', text: t('campaign.goal.wake') },
    { kind: 'sub', text: t('campaign.goal.wake.hint') },
  ];
  const actions: StoryAction[] = [];
  if (w.choice) {
    rows.push({ kind: 'text', text: t(`campaign.wake.${w.choice}`) });
    rows.push({
      kind: 'text',
      text: t('campaign.wake.progress', { arrived: w.arrived, total: w.total }),
    });
    rows.push({ kind: 'bar', text: '', frac: w.arrived / w.total, tone: 'good' });
    rows.push({ kind: 'dim', text: t('campaign.wake.batches') });
    actions.push({
      id: 'close',
      labelKey: 'ui.story.ok',
      enabled: true,
      primary: true,
      command: { kind: 'close' },
    });
    return { rows, actions };
  }
  const cost = t('campaign.wake.cost', { cost: w.cost });
  if (pick === null) {
    for (const id of ['needed', 'volunteers'] as const) {
      rows.push({ kind: 'head', text: t(`campaign.wake.${id}`) });
      rows.push({ kind: 'text', text: t(`campaign.wake.${id}.desc`) });
    }
    rows.push({ kind: 'dim', text: `${cost} ${t('campaign.wake.batches')}` });
    if (!w.affordable) {
      rows.push({
        kind: 'warn',
        text: t('ui.story.wake_poor', { need: w.cost, have: Math.floor(state.resources.cryo) }),
      });
    }
    for (const id of ['needed', 'volunteers'] as const) {
      actions.push({
        id: `wake_${id}`,
        labelKey: 'ui.story.wake_pick',
        vars: { name: t(`campaign.wake.${id}`) },
        enabled: w.affordable,
        primary: id === 'needed',
        command: { kind: 'step', id: 'wake_pick', arg: id },
      });
    }
  } else {
    rows.push({ kind: 'head', text: t(`campaign.wake.${pick}`) });
    rows.push({ kind: 'text', text: t(`campaign.wake.${pick}.desc`) });
    rows.push({ kind: 'warn', text: t('campaign.wake.warning') });
    rows.push({ kind: 'dim', text: cost });
    actions.push({
      id: 'wake_confirm',
      labelKey: 'ui.story.wake_confirm',
      vars: { name: t(`campaign.wake.${pick}`) },
      enabled: w.affordable,
      danger: true,
      command: { kind: 'dispatch', action: { type: 'chooseWake', choice: pick } },
    });
    actions.push({
      id: 'wake_back',
      labelKey: 'ui.story.back',
      enabled: true,
      command: { kind: 'step', id: 'wake_back' },
    });
  }
  return { rows, actions };
}

// --- Hold the Landfall ---------------------------------------------------------------------------------------------

/** Soldiers who could hold the rearguard: stationed at the Landfall Base, not out and not wounded. */
export function rearguardCandidates(
  state: ColonyState,
  minute: number,
): { id: string; name: string; detail: string }[] {
  return state.colonists
    .filter((c) => canHoldRearguard(state, c, minute))
    .map((c) => ({
      id: c.id,
      name: colonistName(c, t),
      detail: t(`class.${c.soldier!.classId}.name`),
    }));
}

/** Improvements the kill zone could raze: a producer or a Turret Nest on a held hex (never a Road, a Wall or the centre). */
export function killZoneTargets(
  state: ColonyState,
): { hex: string; name: string; place: string }[] {
  const index = edenIndex(state.eden);
  const out: { hex: string; name: string; place: string }[] = [];
  for (const st of state.eden.settlements) {
    for (const key of st.held) {
      const h = index.get(key);
      if (
        !h ||
        isCentre(state.eden, key) ||
        h.improvement === undefined ||
        !killableImprovement(h.improvement)
      )
        continue;
      out.push({
        hex: key,
        name: t(getImprovementDef(h.improvement).nameKey),
        place: placeLabel(state, key),
      });
    }
  }
  return out;
}

export type HoldStep =
  | { kind: 'menu' }
  | { kind: 'target'; sacrifice: HoldSacrifice }
  | { kind: 'confirm'; sacrifice: HoldSacrifice; target?: string };

/** Hold the Landfall's sheet: call the night, watch the waves, and choose the sacrifice the last wave needs. */
export function holdSheet(state: ColonyState, minute: number, step: HoldStep): StorySheet {
  const h = holdView(state);
  const rows: Row[] = [
    { kind: 'title', text: t('campaign.hold.title'), art: portrait('okafor_reyes', 'stern') },
  ];
  const actions: StoryAction[] = [];
  if (!h) {
    rows.push({ kind: 'dim', text: t('campaign.hold.ready') });
    return { rows, actions };
  }
  if (h.attempts > 0)
    rows.push({ kind: 'warn', text: t('campaign.hold.retry', { attempts: h.attempts }) });
  if (h.status === 'won') {
    rows.push({ kind: 'text', text: t('campaign.hold.won') });
    actions.push({
      id: 'close',
      labelKey: 'ui.story.ok',
      enabled: true,
      primary: true,
      command: { kind: 'close' },
    });
    return { rows, actions };
  }
  if (h.status === 'ready') {
    rows.push({ kind: 'text', text: t('campaign.hold.ready') });
    rows.push({ kind: 'dim', text: t('ui.story.hold.how') });
    const garrison = state.eden.settlements[0];
    rows.push({
      kind: 'kv',
      text: t('ui.story.hold.garrison'),
      value: garrison
        ? t('ui.story.hold.garrison_value', {
            strength: hexGarrison(state, hexKey(garrison.q, garrison.r), minute).total,
          })
        : t('ui.story.hold.no_base'),
    });
    rows.push(...soldiersOutRows(state));
    actions.push({
      id: 'start_hold',
      labelKey: 'campaign.hold.call',
      enabled: garrison !== undefined,
      ...(garrison ? {} : { reasonKey: 'colony.error.story_hold_not_ready' }),
      primary: true,
      command: { kind: 'dispatch', action: { type: 'startHold' } },
    });
    return { rows, actions };
  }
  // running
  rows.push({
    kind: 'text',
    text: t('campaign.hold.running', { waves: h.waves, total: h.totalWaves, elapsed: h.elapsed }),
  });
  rows.push({ kind: 'bar', text: '', frac: h.waves / h.totalWaves, tone: 'mid' });
  if (h.sacrificed) {
    rows.push({
      kind: 'text',
      text: t('ui.story.hold.made', { name: t(`campaign.hold.sacrifice.${h.sacrifice!.kind}`) }),
    });
    return { rows, actions };
  }
  rows.push({ kind: h.needsSacrifice ? 'warn' : 'dim', text: t('campaign.hold.needs') });
  if (step.kind === 'menu') {
    rows.push({ kind: 'head', text: t('ui.story.hold.choose') });
    for (const kind of ['rearguard', 'kill_zone', 'overclock'] as const) {
      rows.push({ kind: 'text', text: t(`campaign.hold.sacrifice.${kind}`) });
      rows.push({ kind: 'dim', text: t(`campaign.hold.sacrifice.${kind}.desc`) });
    }
    const early = h.waves >= HOLD_SACRIFICE_FROM_WAVE;
    for (const kind of ['rearguard', 'kill_zone', 'overclock'] as const) {
      const has =
        kind === 'rearguard'
          ? rearguardCandidates(state, minute).length > 0
          : kind === 'kill_zone'
            ? killZoneTargets(state).length > 0
            : state.rooms.some((r) => r.type === 'reactor' && !r.construction && !r.down);
      actions.push({
        id: `sacrifice_${kind}`,
        labelKey: 'ui.story.hold.give',
        vars: { name: t(`campaign.hold.sacrifice.${kind}`) },
        enabled: has && early,
        ...(!early
          ? { reasonKey: 'colony.error.story_sacrifice_early' }
          : has
            ? {}
            : { reasonKey: `ui.story.hold.none_${kind}` }),
        command:
          kind === 'overclock'
            ? { kind: 'step', id: 'sacrifice_confirm', arg: kind }
            : { kind: 'step', id: 'sacrifice_target', arg: kind },
      });
    }
  } else if (step.kind === 'target') {
    rows.push({ kind: 'head', text: t(`campaign.hold.sacrifice.${step.sacrifice}`) });
    rows.push({ kind: 'dim', text: t(`ui.story.hold.target.${step.sacrifice}`) });
    if (step.sacrifice === 'rearguard') {
      for (const c of rearguardCandidates(state, minute)) {
        actions.push({
          id: `target_${c.id}`,
          labelKey: 'ui.story.hold.target_row',
          vars: { name: c.name, detail: c.detail },
          enabled: true,
          command: { kind: 'step', id: 'sacrifice_confirm', arg: `rearguard|${c.id}` },
        });
      }
    } else {
      for (const k of killZoneTargets(state)) {
        actions.push({
          id: `target_${k.hex}`,
          labelKey: 'ui.story.hold.target_row',
          vars: { name: k.name, detail: k.place },
          enabled: true,
          command: { kind: 'step', id: 'sacrifice_confirm', arg: `kill_zone|${k.hex}` },
        });
      }
    }
    actions.push({
      id: 'back',
      labelKey: 'ui.story.back',
      enabled: true,
      command: { kind: 'step', id: 'sacrifice_menu' },
    });
  } else {
    rows.push({ kind: 'head', text: t(`campaign.hold.sacrifice.${step.sacrifice}`) });
    rows.push({ kind: 'text', text: t(`campaign.hold.sacrifice.${step.sacrifice}.desc`) });
    if (step.sacrifice === 'rearguard' && step.target) {
      const c = state.colonists.find((x) => x.id === step.target);
      if (c) rows.push({ kind: 'kv', text: t('ui.story.hold.who'), value: colonistName(c, t) });
      rows.push({
        kind: 'dim',
        text: t('ui.story.hold.rearguard_time', { span: spanText(REARGUARD_MINUTES) }),
      });
    }
    if (step.sacrifice === 'kill_zone' && step.target) {
      rows.push({
        kind: 'kv',
        text: t('ui.story.hold.what'),
        value: placeLabel(state, step.target),
      });
    }
    rows.push({ kind: 'warn', text: t('ui.story.hold.irreversible') });
    actions.push({
      id: 'sacrifice_commit',
      labelKey: 'ui.story.hold.commit',
      vars: { name: t(`campaign.hold.sacrifice.${step.sacrifice}`) },
      enabled: true,
      danger: true,
      command: {
        kind: 'dispatch',
        action: {
          type: 'holdSacrifice',
          kind: step.sacrifice,
          ...(step.target !== undefined ? { target: step.target } : {}),
        },
      },
    });
    actions.push({
      id: 'back',
      labelKey: 'ui.story.back',
      enabled: true,
      command: { kind: 'step', id: 'sacrifice_menu' },
    });
  }
  return { rows, actions };
}
