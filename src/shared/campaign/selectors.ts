/**
 * What the screens read (M3e part 2): the chapter and its objectives (Wren's panel), the waiting event, the wake, Hold
 * the Landfall, the open story sites and the ending. Pure reads of the state; nothing here changes it.
 */
import { WAKE_CRYO_COST, WAKE_TOTAL } from '../../data/campaign/balance';
import { getChapter, getSite, SITES } from '../../data/campaign/chapters';
import type { GoalDef, SiteDef } from '../../data/campaign/chapters';
import { getEvent } from '../../data/campaign/events';
import type { CampaignPhase, ColonyState, HoldState, WakeState } from '../colony/types';
import { canAfford } from './effects';
import { goalProgress } from './goals';
import { freeBeds } from './people';
import { siteOpen } from './sites';

export interface ObjectiveView {
  id: string;
  /** `campaign.goal.<id>` and `.hint`: the goal's name and what to do about it. */
  nameKey: string;
  hintKey: string;
  have: number;
  need: number;
  done: boolean;
  goal: GoalDef;
}

/** The current chapter's goals with their progress: Wren's objectives panel. Empty outside a chapter. */
export function objectives(s: ColonyState): ObjectiveView[] {
  const c = s.campaign;
  const def = c.phase === 'chapter' ? getChapter(c.chapter) : undefined;
  if (c.mode !== 'story' || !def) return [];
  return def.goals.map((goal) => {
    const p = goalProgress(s, goal);
    return {
      id: goal.id,
      nameKey: `campaign.goal.${goal.id}`,
      hintKey: `campaign.goal.${goal.id}.hint`,
      have: p.have,
      need: p.need,
      done: c.done.includes(goal.id) || p.done,
      goal,
    };
  });
}

export interface EventChoiceView {
  index: number;
  labelKey: string;
  resultKey: string;
  affordable: boolean;
  safe: boolean;
}
export interface PendingEventView {
  id: string;
  titleKey: string;
  textKey: string;
  since: number;
  choices: EventChoiceView[];
}

/** The event waiting for an answer, if any. */
export function pendingEvent(s: ColonyState): PendingEventView | null {
  const p = s.campaign.events.pending;
  const def = p ? getEvent(p.id) : undefined;
  if (!p || !def) return null;
  return {
    id: def.id,
    titleKey: def.titleKey,
    textKey: def.textKey,
    since: p.since,
    choices: def.choices.map((ch, i) => ({
      index: i,
      labelKey: `campaign.event.${def.id}.choice.${i}`,
      resultKey: `campaign.event.${def.id}.result.${i}`,
      affordable: canAfford(s, ch),
      safe: i === def.safe,
    })),
  };
}

export interface StorySiteView {
  id: string;
  hex: string;
  kind: SiteDef['kind'];
  boss: boolean;
  open: boolean;
  won: boolean;
  nameKey: string;
  briefKey: string;
  winKey: string;
}

/** The story sites on the map (open ones first matter to the screen: they get the story marker). */
export function storySites(s: ColonyState): StorySiteView[] {
  const c = s.campaign;
  if (c.mode !== 'story') return [];
  const out: StorySiteView[] = [];
  for (const def of SITES) {
    const hex = c.sites[def.id];
    if (hex === undefined) continue;
    out.push({
      id: def.id,
      hex,
      kind: def.kind,
      boss: def.boss === true,
      open: siteOpen(c, def),
      won: c.won.includes(def.id),
      nameKey: def.nameKey,
      briefKey: def.briefKey,
      winKey: def.winKey,
    });
  }
  return out;
}

/** The story site at this hex that a mission of its kind would fight, if open. */
export const openSiteAt = (s: ColonyState, hex: string): StorySiteView | undefined =>
  storySites(s).find((x) => x.hex === hex && x.open);

export interface WakeView {
  /** Can the player choose now (chapter 4, not yet chosen)? */
  available: boolean;
  choice: WakeState['choice'] | null;
  cost: number;
  affordable: boolean;
  total: number;
  remaining: number;
  arrived: number;
  nextAt: number | null;
  freeBeds: number;
}

export function wakeView(s: ColonyState): WakeView {
  const c = s.campaign;
  const w = c.wake;
  return {
    available: c.mode === 'story' && c.phase === 'chapter' && c.chapter === 4 && !w,
    choice: w?.choice ?? null,
    cost: WAKE_CRYO_COST,
    affordable: s.resources.cryo >= WAKE_CRYO_COST,
    total: WAKE_TOTAL,
    remaining: w?.remaining ?? WAKE_TOTAL,
    arrived: w?.arrived ?? 0,
    nextAt: w && w.remaining > 0 ? w.nextAt : null,
    freeBeds: freeBeds(s),
  };
}

export interface HoldView {
  status: HoldState['status'];
  elapsed: number;
  waves: number;
  totalWaves: number;
  sacrificed: boolean;
  sacrifice: HoldState['sacrifice'];
  attempts: number;
  /** The last wave stands (held on the field) and waits for the sacrifice. */
  needsSacrifice: boolean;
}

/** Hold the Landfall, once the fourth chapter is done. */
export function holdView(s: ColonyState): HoldView | null {
  const h = s.campaign.hold;
  if (!h) return null;
  return {
    status: h.status,
    elapsed: h.elapsed,
    waves: h.waves,
    totalWaves: 3,
    sacrificed: h.sacrifice !== null,
    sacrifice: h.sacrifice,
    attempts: h.attempts,
    needsSacrifice: h.status === 'running' && h.sacrifice === null,
  };
}

export interface CampaignView {
  mode: ColonyState['campaign']['mode'];
  act: number;
  chapter: number;
  phase: CampaignPhase;
  nameKey: string | null;
  introKey: string | null;
  outroKey: string | null;
  /** The act is over: show "to be continued". */
  complete: boolean;
}

export function campaignView(s: ColonyState): CampaignView {
  const c = s.campaign;
  const def = getChapter(c.chapter);
  const finale = c.phase === 'hold' || c.phase === 'boss';
  return {
    mode: c.mode,
    act: c.act,
    chapter: c.chapter,
    phase: c.phase,
    nameKey: def ? def.nameKey : finale ? 'campaign.chapter.5.name' : null,
    introKey: def ? def.introKey : finale ? `campaign.chapter.5.intro.${c.phase}` : null,
    outroKey: def ? def.outroKey : null,
    complete: c.mode === 'story' && c.phase === 'complete' && c.act < 2,
  };
}

export const siteDef = getSite;
