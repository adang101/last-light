/**
 * Act II's story screens (M4g, pure): the cards in their order, Wren's panel for every phase (what to do next, where,
 * and why something is waiting), the probe wreck's choice and the Long Convoy's sheet and strip. Everything is read
 * from the state; nothing here changes it.
 */
import { gesture } from '../ui/pointer';
import { soldiersOutRows } from '../calls/model';
import { ENDING_ACT_TWO_ID } from './storyMemory';
import { getSite } from '../../data/campaign/chapters';
import { isSuccess } from '../../shared/missions/autoresolve';
import { fighting, isWounded } from '../../shared/missions/squad';
import { CONVOY_ROUTES, CONVOY_SETTLERS } from '../../data/campaign/actTwo';
import type { EventEffect } from '../../data/campaign/events';
import { getEvent } from '../../data/campaign/events';
import { STORY_TAKEN } from '../../data/kindlings';
import { OFFICERS, TRUST_PER_EVENT_POINT, type Officer } from '../../data/campaign/trust';
import { MAX_SQUAD, MIN_SQUAD } from '../../data/missions/balance';
import { t } from '../../i18n';
import {
  campaignView,
  canPerform,
  convoyView,
  objectives,
  pendingEvent,
  storySites,
  wreckView,
} from '../../shared/colony';
import type { ColonyState, Colonist, ConvoyRoute, WreckChoice, Mission } from '../../shared/colony';
import { colonistName, isAboard } from '../../shared/colony/colonists';
import { trustOf } from '../../shared/campaign/trust';
import { dropRefusal } from '../../shared/ground/rules';
import { sweeping } from '../../shared/signal/sweeps';
import { notReady } from '../../shared/soldiers/readiness';
import type { Row } from '../colony/colonyText';
import { readyCinders } from '../ground/groundModel';
import { spanText } from '../squads/squadText';
import { portraitKey, storyKeys, type ActTwoCard, type StoryCast } from './art';
import { sheetRows } from './pages';
import { actTwoScene } from './scenes';
import type { CardModel, ChipModel, StoryAction, StorySheet } from './storyModel';

/**
 * K-12's crew were brought out of their Foundry before chapter 7 could send the first drop for them (the Foundry is an
 * ordinary target until then): the chapter is told without a crew still to be rescued.
 */
const freedEarly = (s: ColonyState): boolean =>
  !s.campaign.flags.includes('first_drop') &&
  s.kindlings.wing.some((k) => k.no === STORY_TAKEN && k.status === 'recovered');

/** The opening or the end of Act II's chapter `n`, as it went in this colony. */
export const actTwoText = (s: ColonyState, n: number, part: 'intro' | 'outro'): string =>
  t(`campaign.chapter.act2.${n}.${part}${n === 7 && freedEarly(s) ? '.freed' : ''}`);

export const isActTwo = (s: ColonyState): boolean =>
  s.campaign.mode === 'story' && s.campaign.act >= 2;

const art = (who: StoryCast, expr: 'neutral' | 'stern' | 'warm' | 'grave' = 'neutral') => ({
  key: portraitKey(who, expr, 2),
  large: true,
});

// --- cards -------------------------------------------------------------------------------------------------------

export { ENDING_ACT_TWO_ID };

/** Act II is over and its ending has not been seen. */
export const actTwoEndingDue = (state: ColonyState, seen: (id: string) => boolean): boolean =>
  campaignView(state).actTwoComplete && !seen(ENDING_ACT_TWO_ID);

/**
 * The auto-resolved fight that ended an act, while its result has not been shown: the ending waits for it. (One fought
 * by hand showed its result on the battle's own screen.) Null once seen, or once the squad is home.
 */
export function endingWaitsOn(state: ColonyState, seen: (id: string) => boolean): string | null {
  const m = state.missions.find(
    (x) =>
      x.story !== undefined &&
      getSite(x.story)?.boss === true &&
      x.result?.auto === true &&
      isSuccess(x.result.outcome) &&
      !seen(resultSeenId(x.id)),
  );
  return m?.id ?? null;
}

export const resultSeenId = (missionId: string): string => `result:${missionId}`;

function card(
  id: string,
  pic: ActTwoCard,
  kickerKey: string,
  title: string,
  lines: string[],
  more: Partial<CardModel> = {},
): CardModel {
  return {
    id: `act2:${id}`,
    art: storyKeys.actTwoCard(pic),
    kind: 'chapter',
    ...actTwoScene(id),
    act: 2,
    kicker: t(kickerKey),
    title,
    lines,
    goals: [],
    buttonKey: 'ui.story.card.go',
    ...more,
  };
}

/**
 * The next Act II card, or null. In order: the opening; Hale's first drop and the first boarding once they have
 * happened; the chapter that has begun (5 to 8); the wreck's choice; the first Pale sweep over Harrow; the Long
 * Convoy (9) and the Plough's arrival.
 */
export function nextActTwoCard(
  state: ColonyState,
  seen: (id: string) => boolean,
): CardModel | null {
  const view = campaignView(state);
  const c = state.campaign;
  if (view.mode !== 'story' || view.act < 2 || view.phase === 'complete') return null;
  const unseen = (id: string): boolean => !seen(`act2:${id}`);
  if (unseen('opening')) {
    return card('opening', 'opening', 'ui.act2.card.act', t('campaign.act2.title'), [
      t('campaign.act2.start'),
    ]);
  }
  if (c.flags.includes('first_drop') && unseen('drop')) {
    return card('drop', 'drop', 'ui.act2.card.drop', t('ui.act2.card.drop_title'), [
      t('ui.act2.card.drop_text'),
    ]);
  }
  if (c.act2?.boarding === 'active' && unseen('boarding')) {
    return card(
      'boarding',
      'boarding',
      'ui.act2.card.boarding',
      t('ui.act2.card.boarding_title'),
      [t('ui.act2.card.boarding_text')],
      { buttonKey: 'ui.act2.card.boarding_go', then: 'boarding' },
    );
  }
  if (view.phase === 'chapter' && unseen(`chapter:${view.chapter}`)) {
    const n = view.chapter;
    const outro = n > 5 ? actTwoText(state, n - 1, 'outro') : null;
    return card(
      `chapter:${n}`,
      `chapter${Math.max(5, Math.min(8, n))}` as ActTwoCard,
      'ui.act2.card.act',
      view.nameKey ? t(view.nameKey) : '',
      [...(outro ? [outro] : []), actTwoText(state, n, 'intro')],
      {
        kicker: t('ui.story.card.chapter', { n }),
        goals: objectives(state).map((g) => t(g.nameKey)),
      },
    );
  }
  if (wreckView(state)?.choiceOpen && unseen('wreck')) {
    return card(
      'wreck',
      'wreck',
      'ui.act2.card.wreck',
      t('campaign.wreck.title'),
      [t('campaign.wreck.text')],
      { buttonKey: 'ui.act2.card.wreck_go', then: 'wreck' },
    );
  }
  if (sweeping(state, state.minute) && unseen('sweep')) {
    return card('sweep', 'sweep', 'ui.act2.card.sweep', t('ui.act2.card.sweep_title'), [
      t('ui.act2.card.sweep_text'),
    ]);
  }
  if (view.phase === 'convoy' && unseen('chapter:9')) {
    return card(
      'chapter:9',
      'chapter9',
      'ui.story.card.finale',
      t('campaign.chapter.act2.9.name'),
      [t('campaign.chapter.act2.8.outro'), t('campaign.chapter.act2.9.intro.convoy')],
    );
  }
  if (view.phase === 'plough' && unseen('plough')) {
    return card('plough', 'plough', 'ui.story.card.finale', t('campaign.site.plough.name'), [
      t('campaign.chapter.act2.9.intro.plough'),
    ]);
  }
  return null;
}

// --- where to go -------------------------------------------------------------------------------------------------

/** A jump button: the view reads the target (`hex:<key>`, `brief:<key>`, `research`, `build`, `room:<id>`, ...). */
const go = (id: string, target: string, labelKey: string, primary = false): StoryAction => ({
  id,
  labelKey,
  enabled: true,
  primary,
  command: { kind: 'step', id: 'go', arg: target },
});

const siteHex = (s: ColonyState, id: string): string | undefined =>
  storySites(s).find((x) => x.id === id)?.hex;

/** A squad out on this hex, on its way or fighting. */
const missionOn = (s: ColonyState, hex: string | undefined): Mission | undefined =>
  hex === undefined ? undefined : s.missions.find((m) => m.hex === hex);

/** What a squad sent there is doing: on the job, or on its way home and when it gets in. */
function squadLine(m: Mission, minute: number): string {
  if (m.status !== 'returning' || m.returnAt === null) return t('ui.act2.wait.squad_out');
  if (m.soldierIds.length === 0) return t('ui.act2.wait.squad_gone');
  return t('ui.act2.wait.squad_back', { span: spanText(Math.max(1, m.returnAt - minute)) });
}

interface Where {
  target: string;
  labelKey: string;
}

interface GoalHelp {
  where: Where | null;
  /** Why it is waiting, in words (empty: nothing is in the way but the player). */
  waiting: string[];
}

function siteHelp(s: ColonyState, site: string, minute: number, extra: string[] = []): GoalHelp {
  const hex = siteHex(s, site);
  return {
    where: hex === undefined ? null : { target: `hex:${hex}`, labelKey: `ui.act2.go.${site}` },
    waiting: ((m) => (m ? [squadLine(m, minute)] : extra))(missionOn(s, hex)),
  };
}

/** Why the first drop cannot go yet, most basic first. */
function dropWaiting(s: ColonyState, minute: number): string[] {
  const hex = siteHex(s, 'cinderfall');
  if (hex === undefined) return [];
  if (!s.rooms.some((r) => r.type === 'drop_bay' && !r.construction)) {
    return [t('ui.act2.wait.no_bay')];
  }
  const out: string[] = [];
  const ready = readyCinders(s, minute);
  if (ready.length === 0) {
    const course = s.colonists
      .map((c) => (c.soldier?.active ? (c.soldier.cinderUntil ?? 0) : 0))
      .filter((u) => u > minute);
    out.push(
      course.length > 0
        ? t('ui.act2.wait.course', { span: spanText(Math.min(...course) - minute) })
        : t('ui.act2.wait.no_cinders'),
    );
  }
  const hale = s.colonists.find((c) => c.named === 'hale');
  if (
    hale?.soldier?.active &&
    isAboard(s, hale) &&
    (hale.injuredUntil ?? 0) <= minute &&
    hale.soldier.woundedUntil <= minute
  ) {
    const why = notReady(hale.soldier, minute);
    if (why === 'colony.error.soldier_fatigued') out.push(t('colony.error.story_hale_fatigued'));
    else if (why === 'colony.error.soldier_resting') out.push(t('colony.error.story_hale_resting'));
    else if (why === 'colony.error.cinder_course') out.push(t('colony.error.story_hale_course'));
  }
  const refused = dropRefusal(s, hex, minute);
  if (refused) out.push(t(refused));
  return out;
}

/** Where a chapter goal is answered, and what it waits on. */
export function goalHelp(s: ColonyState, goalId: string, minute: number): GoalHelp {
  switch (goalId) {
    case 'dampener':
      return siteHelp(s, 'dampener_node', minute);
    case 'linked':
      return { where: { target: 'map', labelKey: 'ui.act2.go.map' }, waiting: [] };
    case 'wreck': {
      const w = wreckView(s);
      const waiting = w?.skiff
        ? [t('campaign.wreck.skiff')]
        : w?.skiffAt !== null && w?.skiffAt !== undefined
          ? [t('ui.act2.wait.skiff', { span: spanText(Math.max(1, w.skiffAt - minute)) })]
          : [];
      return siteHelp(s, 'probe_wreck', minute, waiting);
    }
    case 'wreck_choice':
      return wreckView(s)?.choiceOpen
        ? { where: { target: 'wreck', labelKey: 'ui.act2.go.wreck_choice' }, waiting: [] }
        : { where: null, waiting: [t('colony.error.story_wreck_not_ready')] };
    case 'uplink':
      return siteHelp(s, 'uplink_v1', minute);
    case 'oast': {
      const running =
        s.research.active.some((a) => a.id === 'oast_program') ||
        s.research.queue.some((q) => q.id === 'oast_program');
      return {
        where: { target: 'research', labelKey: 'ui.act2.go.research' },
        waiting: running ? [t('ui.act2.wait.research')] : [],
      };
    }
    case 'drop_bay':
      return {
        where: { target: 'build', labelKey: 'ui.act2.go.build' },
        waiting: s.rooms.some((r) => r.type === 'drop_bay' && r.construction)
          ? [t('ui.act2.wait.building')]
          : [],
      };
    case 'cinderfall': {
      const help = siteHelp(s, 'cinderfall', minute);
      if (help.waiting.length > 0) return help;
      return { ...help, waiting: dropWaiting(s, minute) };
    }
    case 'first_boarding': {
      const a = s.campaign.act2;
      if (a?.boarding === 'active') {
        const inc = s.vault.incidents.find((i) => i.id === a.boardingId);
        return {
          where: inc ? { target: `room:${inc.roomId}`, labelKey: 'ui.act2.go.boarders' } : null,
          waiting: [],
        };
      }
      const made = s.campaign.done.includes('cinderfall');
      return {
        where: null,
        waiting: [
          t(
            !made
              ? 'ui.act2.wait.boarding_drop'
              : sweeping(s, minute)
                ? 'ui.act2.wait.boarding_sweep'
                : 'ui.act2.wait.boarding_soon',
          ),
        ],
      };
    }
    case 'survey':
      return siteHelp(s, 'survey_team', minute);
    case 'ash':
      return s.research.done.includes('ash_restoration')
        ? { where: { target: 'map', labelKey: 'ui.act2.go.map' }, waiting: [] }
        : {
            where: { target: 'research', labelKey: 'ui.act2.go.research' },
            waiting: [t('ui.act2.wait.ash')],
          };
    default:
      return { where: null, waiting: [] };
  }
}

// --- Wren's chip and panel ---------------------------------------------------------------------------------------

/** The five officers' trust in one line, for Wren's panel. */
export function trustLine(s: ColonyState): string {
  return OFFICERS.map((o) =>
    t('ui.act2.trust.entry', { name: t(`ui.act2.officer.${o}`), value: trustOf(s, o) }),
  ).join(' · ');
}

/** The chip for a convoy or Plough phase (chapters read like Act I's: goals done). */
export function actTwoChip(state: ColonyState): ChipModel | null {
  const view = campaignView(state);
  if (view.phase === 'convoy') {
    const v = convoyView(state);
    if (!v) return null;
    if (v.status === 'ready') return { text: t('ui.act2.chip.convoy_ready'), tone: 'alert' };
    if (v.attackId !== null) return { text: t('ui.act2.chip.ambush'), tone: 'alert' };
    return { text: t('ui.act2.chip.convoy', { percent: convoyPercent(v) }), tone: 'plain' };
  }
  if (view.phase === 'plough') return { text: t('ui.act2.chip.plough'), tone: 'alert' };
  if (view.actTwoComplete) return { text: t('ui.act2.chip.done'), tone: 'plain' };
  return null;
}

const convoyPercent = (v: { progress: number; total: number }): number =>
  v.total > 0 ? Math.floor((100 * v.progress) / v.total) : 0;

/** Wren's panel in Act II: the rows and actions under her name and chapter line. */
export function actTwoWren(
  state: ColonyState,
  minute: number,
): { rows: Row[]; actions: StoryAction[] } {
  const view = campaignView(state);
  const rows: Row[] = [];
  const actions: StoryAction[] = [];
  if (view.phase === 'chapter') {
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
      if (g.done) continue;
      const help = goalHelp(state, g.id, minute);
      rows.push({ kind: 'dim', text: gesture(g.hintKey) });
      for (const w of help.waiting) rows.push({ kind: 'warn', text: w });
      if (
        help.where &&
        !actions.some((a) => a.command.kind === 'step' && a.labelKey === help.where!.labelKey)
      ) {
        actions.push(
          go(`go_${g.id}`, help.where.target, help.where.labelKey, actions.length === 0),
        );
      }
    }
  } else if (view.phase === 'convoy') {
    const v = convoyView(state);
    if (v) {
      rows.push({ kind: 'text', text: convoyStatus(state, minute) });
      rows.push({
        kind: 'dim',
        text: t(v.status === 'ready' ? 'ui.act2.convoy.next' : 'campaign.convoy.rules'),
      });
      actions.push(
        go(
          'open_convoy',
          'convoy',
          v.status === 'ready' ? 'ui.act2.go.convoy_plan' : 'ui.act2.go.convoy',
          v.attackId === null,
        ),
      );
      if (v.hex) actions.push(go('show_column', `hex:${v.hex}`, 'ui.act2.go.column'));
    }
  } else if (view.phase === 'plough') {
    const hex = siteHex(state, 'plough');
    rows.push(...sheetRows(t('campaign.site.plough.brief')));
    rows.push({ kind: 'head', text: t('ui.act2.plough.counters') });
    for (const key of storySites(state).find((x) => x.id === 'plough')?.counterKeys ?? []) {
      rows.push({ kind: 'dim', text: t(key) });
    }
    const out = missionOn(state, hex);
    if (out) rows.push({ kind: 'warn', text: squadLine(out, minute) });
    else if (readySoldiers(state, minute).length < MIN_SQUAD) {
      rows.push({ kind: 'warn', text: t('ui.act2.wait.no_squad', { need: MIN_SQUAD }) });
    }
    rows.push({ kind: 'dim', text: t('ui.act2.plough.retry') });
    if (hex !== undefined) {
      // while a squad walks home the hex takes no other: what can be done is to get the next one ready
      actions.push(
        out?.status === 'returning'
          ? go('ready_squad', 'squads', 'ui.act2.go.squads', true)
          : go('plan_plough', `brief:${hex}`, 'ui.act2.go.plough_plan', true),
      );
      actions.push(go('show_plough', `hex:${hex}`, 'ui.act2.go.plough'));
    }
  } else if (view.actTwoComplete) {
    rows.push({ kind: 'text', text: t('campaign.act2.ending.tbc.text') });
    actions.push(
      {
        id: 'ending',
        labelKey: 'ui.story.replay_ending_two',
        enabled: true,
        command: { kind: 'step', id: 'ending', arg: '2' },
      },
      {
        id: 'ending_one',
        labelKey: 'ui.story.replay_ending_one',
        enabled: true,
        command: { kind: 'step', id: 'ending', arg: '1' },
      },
    );
  }
  rows.push({ kind: 'head', text: t('ui.act2.trust.head') });
  rows.push({ kind: 'dim', text: trustLine(state) });
  return { rows, actions };
}

// --- event trust -------------------------------------------------------------------------------------------------

/** "Trust: Wren +5, Cmdr. Okafor-Reyes −5" for a choice's effects ('' when it moves nobody). */
export function trustText(effects: readonly EventEffect[]): string {
  const sums = new Map<Officer, number>();
  for (const e of effects) {
    if (e.kind !== 'trust') continue;
    sums.set(e.who, (sums.get(e.who) ?? 0) + e.amount * TRUST_PER_EVENT_POINT);
  }
  if (sums.size === 0) return '';
  return [...sums]
    .map(([who, n]) =>
      t(n >= 0 ? 'ui.act2.trust.up' : 'ui.act2.trust.down', {
        name: t(`ui.act2.officer.${who}`),
        n: Math.abs(n),
      }),
    )
    .join(', ');
}

/** The trust each choice of the waiting event moves, by index. */
export function eventTrust(state: ColonyState): string[] {
  const ev = pendingEvent(state);
  const def = ev ? getEvent(ev.id) : undefined;
  return def ? def.choices.map((c) => trustText(c.effects)) : [];
}

// --- the probe wreck ---------------------------------------------------------------------------------------------

/** The choice over the probe: both ways with what each does, then a confirm (it cannot be undone). */
export function wreckSheet(state: ColonyState, pick: WreckChoice | null): StorySheet | null {
  const w = wreckView(state);
  if (!w?.choiceOpen) return null;
  const vars = { salvage: w.salvage, detection: w.detection, trust: w.trust };
  const rows: Row[] = [{ kind: 'title', text: t('campaign.wreck.title'), art: art('moreau') }];
  const actions: StoryAction[] = [];
  if (pick === null) {
    rows.push(...sheetRows(t('campaign.wreck.text')));
    for (const id of ['strip', 'bury'] as const) {
      rows.push({ kind: 'head', text: t(`campaign.wreck.${id}`) });
      rows.push({ kind: 'text', text: t(`campaign.wreck.${id}.desc`, vars) });
      actions.push({
        id: `wreck_${id}`,
        labelKey: `campaign.wreck.${id}`,
        enabled: true,
        command: { kind: 'step', id: 'wreck_pick', arg: id },
      });
    }
  } else {
    rows.push({ kind: 'head', text: t(`campaign.wreck.${pick}`) });
    rows.push({ kind: 'text', text: t(`campaign.wreck.${pick}.desc`, vars) });
    rows.push({ kind: 'warn', text: t('campaign.wreck.warning') });
    actions.push({
      id: 'wreck_confirm',
      labelKey: 'ui.act2.wreck.confirm',
      vars: { name: t(`campaign.wreck.${pick}`) },
      enabled: true,
      danger: true,
      command: { kind: 'dispatch', action: { type: 'chooseWreck', choice: pick } },
    });
    actions.push({
      id: 'wreck_back',
      labelKey: 'ui.story.back',
      enabled: true,
      command: { kind: 'step', id: 'wreck_back' },
    });
  }
  return { rows, actions };
}

// --- the Long Convoy ---------------------------------------------------------------------------------------------

export type ConvoyStep =
  { kind: 'menu' } | { kind: 'escort'; route: ConvoyRoute; ids: string[] } | { kind: 'abort' };

/** What the column is doing, in one line. */
export function convoyStatus(state: ColonyState, minute: number): string {
  const v = convoyView(state);
  if (!v) return '';
  if (v.status === 'ready') return t('ui.act2.convoy.ready');
  if (v.status === 'arrived') return t('colony.report.story.convoy_arrived');
  if (v.attackId !== null) {
    const attack = state.aegis.attacks.find((a) => a.id === v.attackId);
    if (attack?.status === 'awaiting_battle' || attack?.status === 'in_battle') {
      return t('ui.act2.convoy.fight_now');
    }
    return t(attack?.choice === 'defend' ? 'ui.act2.convoy.defending' : 'ui.act2.convoy.ambushed');
  }
  if (v.waiting) {
    return t(sweeping(state, minute) ? 'ui.act2.convoy.sweep' : 'campaign.convoy.waiting');
  }
  return t('ui.act2.convoy.moving', { span: spanText(Math.max(1, v.total - v.progress)) });
}

/** The strip over the Colony and Map tabs while the column is out or waiting to leave. */
export interface ConvoyStripModel {
  title: string;
  line: string;
  /** 0 to 1 along the road. */
  frac: number;
  tone: 'plain' | 'warn';
}

export function convoyStrip(state: ColonyState, minute: number): ConvoyStripModel | null {
  const v = convoyView(state);
  if (!v || v.status === 'arrived' || campaignView(state).phase !== 'convoy') return null;
  const moving = v.status === 'moving';
  return {
    title: moving
      ? t('ui.act2.strip.title', {
          percent: convoyPercent(v),
          passed: v.passed,
          ambushes: v.ambushes,
        })
      : t('campaign.convoy.title'),
    line: convoyStatus(state, minute),
    frac: moving && v.total > 0 ? v.progress / v.total : 0,
    tone: v.attackId !== null || v.waiting ? 'warn' : 'plain',
  };
}

/** Enlisted, aboard and free to go: not tired or resting. The wounded are among them. */
const freeSoldiers = (state: ColonyState, minute: number): Colonist[] =>
  state.colonists.filter(
    (c) => c.soldier?.active && isAboard(state, c) && notReady(c.soldier, minute) === null,
  );

/** Those who are ready: a wounded soldier is not. */
const readySoldiers = (state: ColonyState, minute: number): Colonist[] =>
  freeSoldiers(state, minute).filter((c) => !isWounded(fighting(c), minute));

/** Soldiers who could walk with the column now. */
export const escortCandidates = readySoldiers;

const soldierLine = (c: Colonist): string =>
  t('ui.act2.convoy.soldier', {
    name: colonistName(c, t),
    class: t(`class.${c.soldier!.classId}.name`),
    rank: t(`rank.${c.soldier!.rank}.name`),
  });

const names = (state: ColonyState, ids: readonly string[]): Colonist[] =>
  ids.flatMap((id) => state.colonists.find((c) => c.id === id) ?? []);

export function convoySheet(
  state: ColonyState,
  minute: number,
  step: ConvoyStep,
): StorySheet | null {
  const v = convoyView(state);
  if (!v || campaignView(state).phase !== 'convoy') return null;
  const rows: Row[] = [
    { kind: 'title', text: t('campaign.convoy.title'), art: art('okafor_reyes') },
  ];
  const actions: StoryAction[] = [];
  if (v.status === 'ready' && step.kind === 'escort') {
    const route = v.routes.find((r) => r.route === step.route)!;
    rows.push({ kind: 'sub', text: t(`campaign.convoy.${step.route}`) });
    // above the list: the buttons are laid out after the rows marked for the top
    rows.push({
      kind: 'text',
      text: t('ui.act2.convoy.pick_escort', { min: MIN_SQUAD, max: MAX_SQUAD }),
      top: true,
    });
    rows.push({ kind: 'kv', text: t('ui.act2.convoy.length'), value: spanText(route.minutes) });
    rows.push(...soldiersOutRows(state));
    const refusal = canPerform(
      state,
      { type: 'startConvoy', route: step.route, soldierIds: step.ids },
      minute,
    );
    // why it cannot set out stands on the button itself
    const few = step.ids.length < MIN_SQUAD;
    actions.push({
      id: 'convoy_start',
      labelKey: 'ui.act2.convoy.set_out',
      vars: { n: step.ids.length },
      enabled: refusal.ok,
      ...(refusal.ok
        ? {}
        : few
          ? {
              reasonKey: 'ui.act2.convoy.need_more',
              reasonVars: { n: MIN_SQUAD - step.ids.length },
            }
          : { reasonKey: refusal.error! }),
      primary: true,
      command: {
        kind: 'dispatch',
        action: { type: 'startConvoy', route: step.route, soldierIds: step.ids },
      },
    });
    actions.push({
      id: 'convoy_back',
      labelKey: 'ui.story.back',
      enabled: true,
      command: { kind: 'step', id: 'convoy_menu' },
    });
    for (const c of escortCandidates(state, minute)) {
      const on = step.ids.includes(c.id);
      actions.push({
        id: `escort_${c.id}`,
        labelKey: on ? 'ui.act2.convoy.picked' : 'ui.act2.convoy.unpicked',
        vars: { text: soldierLine(c) },
        enabled: on || step.ids.length < MAX_SQUAD,
        primary: false,
        command: { kind: 'step', id: 'escort_toggle', arg: c.id },
      });
    }
    for (const c of freeSoldiers(state, minute)) {
      if (!isWounded(fighting(c), minute)) continue;
      actions.push({
        id: `escort_${c.id}`,
        labelKey: 'ui.act2.convoy.wounded',
        vars: { text: soldierLine(c) },
        enabled: false,
        primary: false,
        command: { kind: 'step', id: 'escort_toggle', arg: c.id },
      });
    }
    return { rows, actions, actionsFirst: true };
  }
  if (v.status === 'ready') {
    rows.push(...sheetRows(t('campaign.convoy.text')));
    const first = !state.campaign.flags.includes('convoy_route_chosen');
    for (const r of v.routes) {
      const def = CONVOY_ROUTES[r.route];
      rows.push({ kind: 'head', text: t(`campaign.convoy.${r.route}`) });
      rows.push({ kind: 'text', text: t(`campaign.convoy.${r.route}.desc`) });
      rows.push({
        kind: 'dim',
        text: t('ui.act2.convoy.facts', {
          span: spanText(r.minutes),
          ambushes: r.ambushes,
          signature: v.signature,
        }),
      });
      if (r.spike > 0) {
        rows.push({ kind: 'warn', text: t('ui.act2.convoy.spike', { n: r.spike }) });
      }
      if (first) {
        rows.push({
          kind: 'dim',
          text: t('ui.act2.trust.line', {
            text: trustText([{ kind: 'trust', who: def.trust.who, amount: def.trust.points }]),
          }),
        });
      }
    }
    rows.push({ kind: 'dim', text: t('campaign.convoy.rules') });
    for (const r of v.routes) {
      actions.push({
        id: `route_${r.route}`,
        labelKey: `campaign.convoy.${r.route}`,
        enabled: true,
        command: { kind: 'step', id: 'route_pick', arg: r.route },
      });
    }
    return { rows, actions, actionsFirst: true };
  }
  // on the road
  if (step.kind === 'abort') {
    rows.push({ kind: 'warn', text: t('ui.act2.convoy.abort_warning') });
    actions.push({
      id: 'convoy_abort_confirm',
      labelKey: 'ui.act2.convoy.abort_confirm',
      enabled: true,
      danger: true,
      command: { kind: 'dispatch', action: { type: 'abortConvoy' } },
    });
    actions.push({
      id: 'convoy_back',
      labelKey: 'ui.story.back',
      enabled: true,
      command: { kind: 'step', id: 'convoy_menu' },
    });
    return { rows, actions };
  }
  if (v.route) rows.push({ kind: 'sub', text: t(`campaign.convoy.${v.route}`) });
  rows.push({ kind: v.attackId || v.waiting ? 'warn' : 'text', text: convoyStatus(state, minute) });
  rows.push({ kind: 'bar', text: '', frac: v.progress / Math.max(1, v.total), tone: 'good' });
  rows.push({
    kind: 'kv',
    text: t('ui.act2.convoy.risk'),
    value: t('ui.act2.convoy.passed', { passed: v.passed, ambushes: v.ambushes }),
  });
  rows.push({
    kind: 'kv',
    text: t('ui.act2.convoy.signature'),
    value: t('ui.act2.convoy.signature_value', { n: v.signature }),
  });
  rows.push({ kind: 'head', text: t('ui.act2.convoy.escort_head') });
  for (const c of names(state, v.escort)) rows.push({ kind: 'text', text: soldierLine(c) });
  const settlers = state.colonists.filter((c) => c.convoy);
  rows.push({
    kind: 'head',
    text: t('ui.act2.convoy.settlers_head', { n: settlers.length || CONVOY_SETTLERS }),
  });
  rows.push({ kind: 'dim', text: settlers.map((c) => colonistName(c, t)).join(', ') });
  if (v.attackId !== null) {
    rows.push({ kind: 'warn', text: t('ui.act2.convoy.answer') });
  }
  if (v.hex) actions.push(go('show_column', `hex:${v.hex}`, 'ui.act2.go.column', true));
  actions.push({
    id: 'convoy_abort',
    labelKey: 'ui.act2.convoy.abort',
    enabled: v.attackId === null,
    ...(v.attackId === null ? {} : { reasonKey: 'colony.error.convoy_under_attack' }),
    command: { kind: 'step', id: 'convoy_abort' },
  });
  return { rows, actions };
}
