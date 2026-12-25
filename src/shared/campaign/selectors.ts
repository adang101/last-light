/**
 * What the screens read (M3e part 2): the chapter and its objectives (Wren's panel), the waiting event, the wake, Hold
 * the Landfall, the open story sites and the ending. Pure reads of the state; nothing here changes it.
 */
import { hasRoad } from '../eden/roads';
import { WAKE_CRYO_COST, WAKE_TOTAL } from '../../data/campaign/balance';
import { getChapter, getSite, SITES } from '../../data/campaign/chapters';
import type { GoalDef, SiteDef } from '../../data/campaign/chapters';
import { getEvent } from '../../data/campaign/events';
import type {
  CampaignPhase,
  ColonyState,
  ConvoyRoute,
  ConvoyState,
  HoldState,
  WakeState,
  WreckChoice,
} from '../colony/types';
import { canAfford } from './effects';
import { goalProgress } from './goals';
import { freeBeds } from './people';
import { siteKind, siteOpen } from './sites';
import { canStartActTwo, wreckChoiceOpen } from './actTwo';
import { convoyHex, planConvoy } from './convoy';
import { hasFlag } from './state';
import {
  ACT_TWO_SITES,
  CONVOY_ROUTES,
  CONVOY_SETTLERS,
  CONVOY_SIGNATURE,
  WRECK_DETECTION,
  WRECK_RACE_MINUTES,
  WRECK_SALVAGE,
} from '../../data/campaign/actTwo';
import { TRUST_STORY_CHOICE } from '../../data/campaign/trust';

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

const roadContested = (s: ColonyState): boolean =>
  s.eden.hexes.some((h) => h.contested !== undefined && hasRoad(h));

/** The current chapter's goals with their progress: Wren's objectives panel. Empty outside a chapter. */
export function objectives(s: ColonyState): ObjectiveView[] {
  const c = s.campaign;
  const def = c.phase === 'chapter' ? getChapter(c.chapter, c.act) : undefined;
  if (c.mode !== 'story' || !def) return [];
  return def.goals.map((goal) => {
    const p = goalProgress(s, goal);
    return {
      id: goal.id,
      nameKey: `campaign.goal.${goal.id}`,
      hintKey:
        goal.kind === 'linked' && roadContested(s)
          ? 'campaign.goal.linked.hint_contested'
          : `campaign.goal.${goal.id}.hint`,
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
  /** Only a Cinder drop can launch it. */
  drop: boolean;
  open: boolean;
  won: boolean;
  nameKey: string;
  briefKey: string;
  winKey: string;
  /** The counters to name on the briefing (none for an ordinary site). */
  counterKeys: readonly string[];
}

/** The story sites on the map (open ones first matter to the screen: they get the story marker). */
export function storySites(s: ColonyState): StorySiteView[] {
  const c = s.campaign;
  if (c.mode !== 'story') return [];
  const out: StorySiteView[] = [];
  for (const def of c.act >= 2 ? ACT_TWO_SITES : SITES) {
    const hex = c.sites[def.id];
    if (hex === undefined) continue;
    out.push({
      id: def.id,
      hex,
      kind: siteKind(c, def),
      boss: def.boss === true,
      drop: def.drop === true,
      open: siteOpen(c, def),
      won: c.won.includes(def.id),
      nameKey: def.nameKey,
      briefKey: def.briefKey,
      winKey: def.winKey,
      counterKeys: def.counterKeys ?? [],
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
  /** Act I is over: show "to be continued" (and offer Act II, see `canBeginActTwo`). */
  complete: boolean;
  /** `beginActTwo` will open Act II. */
  canBeginActTwo: boolean;
  /** Act II is over: the cliffhanger, and "to be continued". */
  actTwoComplete: boolean;
}

export function campaignView(s: ColonyState): CampaignView {
  const c = s.campaign;
  const def = getChapter(c.chapter, c.act);
  const second = c.act >= 2;
  const finale = second
    ? c.phase === 'convoy' || c.phase === 'plough'
    : c.phase === 'hold' || c.phase === 'boss';
  const finaleKey = second ? 'campaign.chapter.act2.9' : 'campaign.chapter.5';
  return {
    mode: c.mode,
    act: c.act,
    chapter: c.chapter,
    phase: c.phase,
    nameKey: def ? def.nameKey : finale ? `${finaleKey}.name` : null,
    introKey: def ? def.introKey : finale ? `${finaleKey}.intro.${c.phase}` : null,
    outroKey: def ? def.outroKey : null,
    complete: c.mode === 'story' && c.phase === 'complete' && c.act < 2,
    canBeginActTwo: canStartActTwo(s),
    actTwoComplete: c.mode === 'story' && c.phase === 'complete' && c.act === 2,
  };
}

/** The probe wreck (chapter 6): the race for it, and the choice over it. */
export interface WreckView {
  /** A squad has been there, or the Skiff was beaten to it. */
  reached: boolean;
  /** A Skiff got there first: the site is now an assault. */
  skiff: boolean;
  /** When the Skiff gets there; null once it has, or once the wreck is reached. */
  skiffAt: number | null;
  choiceOpen: boolean;
  choice: WreckChoice | null;
  hex: string | null;
  salvage: number;
  detection: number;
  trust: number;
}

/** Null outside Act II's chapters 6 and later. */
export function wreckView(s: ColonyState): WreckView | null {
  const c = s.campaign;
  if (c.mode !== 'story' || c.act !== 2 || c.chapter < 6) return null;
  const reached = hasFlag(c, 'wreck_reached');
  const skiff = hasFlag(c, 'wreck_skiff');
  return {
    reached,
    skiff,
    skiffAt: !reached && !skiff ? c.chapterStartedAt + WRECK_RACE_MINUTES : null,
    choiceOpen: wreckChoiceOpen(s),
    choice: (c.choices.wreck as WreckChoice | undefined) ?? null,
    hex: c.sites.probe_wreck ?? null,
    salvage: WRECK_SALVAGE,
    detection: WRECK_DETECTION,
    trust: TRUST_STORY_CHOICE,
  };
}

export interface ConvoyRouteView {
  route: ConvoyRoute;
  /** Online minutes on the road. */
  minutes: number;
  ambushes: number;
  /** Detection added as it sets out. */
  spike: number;
  path: string[];
}

export interface ConvoyView {
  status: ConvoyState['status'];
  /** The two roads as they stand now (empty once the column is out). */
  routes: ConvoyRouteView[];
  route: ConvoyRoute | null;
  path: string[];
  /** Where the column is. */
  hex: string | null;
  total: number;
  progress: number;
  ambushes: number;
  passed: number;
  /** The ambush in flight (answer it like any counterattack), else null. */
  attackId: string | null;
  /** An ambush waits for the player to be here. */
  waiting: boolean;
  settlers: number;
  escort: string[];
  signature: number;
}

/** The Long Convoy, once chapter 8 is done. */
export function convoyView(s: ColonyState): ConvoyView | null {
  const c = s.campaign;
  const v = c.act2?.convoy;
  if (c.mode !== 'story' || !v) return null;
  // Planning both roads searches the board: done only when a caller reads them (the sheet), not by every frame
  // that asks where the column is.
  let routes: ConvoyRouteView[] | undefined;
  const plan = (): ConvoyRouteView[] =>
    v.status !== 'ready'
      ? []
      : (['river', 'highway'] as const).map((route) => {
          const p = planConvoy(s, route);
          const def = CONVOY_ROUTES[route];
          return {
            route,
            minutes: p.total,
            ambushes: def.ambushes,
            spike: def.spike,
            path: p.path,
          };
        });
  const next = v.ambushAt[v.passed];
  return {
    status: v.status,
    get routes() {
      return (routes ??= plan());
    },
    route: v.route,
    path: [...v.path],
    hex: v.status === 'moving' ? convoyHex(v) : null,
    total: v.total,
    progress: v.progress,
    ambushes: v.ambushAt.length,
    passed: v.passed,
    attackId: v.attackId,
    waiting:
      v.status === 'moving' && v.attackId === null && next !== undefined && v.progress >= next,
    settlers: v.status === 'ready' ? CONVOY_SETTLERS : v.settlerIds.length,
    escort: [...v.soldierIds],
    signature: CONVOY_SIGNATURE,
  };
}

export const siteDef = getSite;
