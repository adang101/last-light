/**
 * The Research tab's models (M4a), pure and without Phaser: node tiles and their frame states, the node sheet's rows
 * and buttons, the queue, the trust meters and badges, the briefing cards, the tier 3 upgrade button, the Lab's rows,
 * the layout of the tab's content and the news line for research, salvage and trust events. `ResearchView` only draws
 * what these say. Words are string keys (or `t()` of them), never literals.
 */
import { gestureKey } from '../ui/pointer';
import { t } from '../../i18n';
import { OFFICERS, OFFICER_TREE } from '../../data/campaign/trust';
import type { Officer } from '../../data/campaign/trust';
import { getRoomDef } from '../../data/colony/rooms';
import { TIER3_SALVAGE } from '../../data/colony/balance';
import {
  BREAKTHROUGH_DETECTION,
  RESEARCH_NODES,
  TIER_ACT,
  TREE_IDS,
  getNode,
} from '../../data/research';
import type { TreeId } from '../../data/research';
import { canPerform, tier3Cost, upgradeCost } from '../../shared/colony';
import type { ColonyEvent, ColonyState, Room, StockId } from '../../shared/colony';
import { trustView } from '../../shared/campaign/trust';
import type { TrustLevel, TrustView } from '../../shared/campaign/trust';
import { briefings, nodeCost, researchView, tier3Lock } from '../../shared/research';
import type { NodeView, ResearchView } from '../../shared/research';
import { isWrecked } from '../../shared/vault/rooms';
import { colonyKeys } from '../colony/art';
import type { Row } from '../colony/colonyText';
import { resourceName } from '../colony/colonyText';
import { spanText } from '../squads/squadText';
import { portraitKey } from '../story/art';
import {
  BRIEFING_CARD,
  BRIEFING_EXPRESSION,
  NODE_FRAME,
  NODE_ICON_LOOK,
  OFFICER_PORTRAIT,
  PROGRESS_BAR,
  TRUST_COLOR,
  TRUST_METER,
  TREE_COLOR,
  frameState,
  researchKeys,
} from './art';
import type { NodeFrameState, TrustBadge, TrustMeterSize } from './art';

// --- node tiles -------------------------------------------------------------------------------------------------

export interface TileModel {
  id: string;
  tree: TreeId;
  tier: number;
  nameKey: string;
  state: NodeFrameState;
  frameKey: string;
  glyphKey: string;
  look: { alpha: number; tint: number };
  /** A Precursor Engineering node: draw the breakthrough overlay over the frame. */
  breakthrough: boolean;
  /** 1-based place in the waiting queue (a `queued` frame shows it on its plate), else null. */
  queuePos: number | null;
  /** 0..1 while the node runs (fills the frame's progress track), else null. */
  progress: number | null;
  recommended: boolean;
}

export function tileModel(node: NodeView, view: ResearchView): TileModel {
  const exclusive = node.status === 'locked' && node.lock?.reason === 'exclusive';
  const state = frameState(node.status, exclusive);
  const at = view.queue.findIndex((q) => q.id === node.id);
  const run = view.active.find((a) => a.id === node.id);
  return {
    id: node.id,
    tree: node.tree,
    tier: node.tier,
    nameKey: node.nameKey,
    state,
    frameKey: researchKeys.frame(state),
    glyphKey: researchKeys.node(node.id),
    look: NODE_ICON_LOOK[state],
    breakthrough: node.breakthrough,
    queuePos: at >= 0 ? at + 1 : null,
    progress: run ? progressOf(run.remaining, run.total) : null,
    recommended: node.recommended,
  };
}

/** 0..1 done of a running node. */
export const progressOf = (remaining: number, total: number): number =>
  total <= 0 ? 1 : Math.min(1, Math.max(0, 1 - remaining / total));

/** The width of a running frame's fill (the track is PROGRESS_BAR.w wide). */
export const progressFillWidth = (progress: number): number =>
  Math.round(PROGRESS_BAR.w * Math.min(1, Math.max(0, progress)) * 100) / 100;

// --- the node sheet -----------------------------------------------------------------------------------------------

export interface NodeSheetAction {
  id: 'queue' | 'confirm' | 'unqueue' | 'running';
  labelKey: string;
  vars?: Record<string, string | number>;
  enabled: boolean;
  reasonKey?: string;
  reasonVars?: Record<string, string | number>;
  primary?: boolean;
  danger?: boolean;
}

export interface NodeSheet {
  rows: Row[];
  actions: NodeSheetAction[];
  /** The action a tap performs: queue the node, take it out, or nothing. */
  command: 'queue' | 'unqueue' | 'none';
}

const stockArt = (id: StockId) => ({ key: colonyKeys.stock(id, 'bar') });

/** The words of a lock (`research.lock.*`) with its variables. */
export function lockText(node: Pick<NodeView, 'lock'>): string {
  const lock = node.lock;
  if (!lock) return '';
  return t(lock.key, {
    n: lockNumber(lock),
    other: lock.other ? t(lock.other) : '',
  });
}

/** What the sheet of one node says and offers. `armed`: the player already tapped the exclusive choice once. */
export function nodeSheet(state: ColonyState, id: string, armed: boolean): NodeSheet | null {
  const view = researchView(state);
  const tree = view.trees.find((tr) => tr.nodes.some((n) => n.id === id));
  const node = tree?.nodes.find((n) => n.id === id);
  if (!tree || !node) return null;
  const officerName = t(`research.officer.${tree.officer}.name`);
  const rows: Row[] = [
    { kind: 'title', text: t(node.nameKey), art: { key: researchKeys.node(id) } },
    {
      kind: 'sub',
      text: `${t(`research.tree.${node.tree}.name`)} · ${t('ui.research.node.tier', { tier: node.tier })}`,
    },
    { kind: 'dim', text: t(node.descKey) },
  ];
  const run = view.active.find((a) => a.id === id);
  const qpos = view.queue.findIndex((q) => q.id === id);
  if (node.status === 'done') {
    rows.push({ kind: 'head', text: t('ui.research.node.done') });
  } else if (run) {
    const p = progressOf(run.remaining, run.total);
    rows.push({ kind: 'head', text: t('ui.research.node.running') });
    rows.push({ kind: 'bar', text: '', frac: p, tone: 'good' });
    rows.push({
      kind: 'text',
      text: t('ui.research.node.progress', {
        percent: Math.floor(p * 100),
        span: spanText(run.remaining),
      }),
    });
  } else {
    if (qpos >= 0) {
      rows.push({ kind: 'head', text: t('ui.research.queue.position', { n: qpos + 1 }) });
      const entry = view.queue[qpos]!;
      rows.push({
        kind: 'dim',
        text:
          entry.waitingFor === 'free_slot'
            ? t('ui.research.queue.waits_slot')
            : t('ui.research.queue.waits_cost', {
                data: node.cost.data,
                salvage: node.cost.salvage,
              }),
      });
    }
    rows.push({ kind: 'head', text: t('ui.research.node.cost') });
    rows.push({
      kind: 'kv',
      text: resourceName('data'),
      value:
        view.data >= node.cost.data
          ? t('ui.research.node.amount', { amount: node.cost.data })
          : t('ui.research.node.amount_short', { amount: node.cost.data, have: view.data }),
      art: stockArt('data'),
    });
    if (node.cost.salvage > 0) {
      rows.push({
        kind: 'kv',
        text: resourceName('salvage'),
        value:
          view.salvage >= node.cost.salvage
            ? t('ui.research.node.amount', { amount: node.cost.salvage })
            : t('ui.research.node.amount_short', {
                amount: node.cost.salvage,
                have: view.salvage,
              }),
        art: stockArt('salvage'),
      });
    }
    rows.push({ kind: 'kv', text: t('ui.research.node.time'), value: spanText(node.minutes) });
  }
  // an open or shut node gives its lock as the reason under its button; only the others say it in the rows
  if (node.lock && node.status !== 'available' && node.status !== 'locked') {
    rows.push({ kind: 'warn', text: lockText(node) });
  }
  if (node.slow && node.status !== 'done' && !run) {
    rows.push({ kind: 'warn', text: t('ui.research.node.slow', { officer: officerName }) });
  }
  if (node.recommended && node.status === 'available') {
    rows.push({ kind: 'text', text: t('ui.research.node.recommended', { officer: officerName }) });
  }
  if (node.excludes && node.status !== 'done' && !node.lock) {
    rows.push({
      kind: 'text',
      text: t('ui.research.node.excludes', { other: t(node.excludes.nameKey) }),
    });
  }
  if (node.breakthrough) {
    rows.push({
      kind: 'text',
      text: t('ui.research.node.breakthrough', { detection: BREAKTHROUGH_DETECTION }),
    });
  }
  if (!node.live && node.status !== 'done')
    rows.push({ kind: 'dim', text: t('ui.research.node.pending') });

  const actions: NodeSheetAction[] = [];
  let command: NodeSheet['command'] = 'none';
  if (node.status === 'queued') {
    command = 'unqueue';
    actions.push({ id: 'unqueue', labelKey: 'ui.research.action.unqueue', enabled: true });
  } else if (node.status === 'active') {
    actions.push({
      id: 'running',
      labelKey: 'ui.research.action.running',
      enabled: false,
    });
  } else if (node.status === 'available' || node.status === 'locked') {
    const other = node.excludes ? t(node.excludes.nameKey) : '';
    const confirm = armed && node.excludes !== null && node.refusal === null;
    command = node.refusal === null ? 'queue' : 'none';
    actions.push({
      id: confirm ? 'confirm' : 'queue',
      labelKey: confirm ? gestureKey('ui.research.action.confirm') : 'ui.research.action.queue',
      ...(confirm ? { vars: { other } } : {}),
      enabled: node.refusal === null,
      ...(node.refusal !== null ? lockReason(node) : {}),
      primary: true,
      ...(confirm ? { danger: true } : {}),
    });
  }
  return { rows, actions, command };
}

const ACTS = ['', 'I', 'II', 'III', 'IV', 'V'] as const;
/** An act as the story numbers it: "Act II". */
export const actNumeral = (act: number): string => ACTS[act] ?? String(act);
/** The number in a lock's words: an act's is a numeral. */
const lockNumber = (lock: { key: string; n?: number }): string | number =>
  lock.key === 'research.lock.act' ? actNumeral(lock.n ?? 0) : (lock.n ?? 0);

function lockReason(node: NodeView): Pick<NodeSheetAction, 'reasonKey' | 'reasonVars'> {
  if (node.lock) {
    return {
      reasonKey: node.lock.key,
      reasonVars: { n: lockNumber(node.lock), other: node.lock.other ? t(node.lock.other) : '' },
    };
  }
  return node.refusal ? { reasonKey: node.refusal } : {};
}

/** Does queueing this node need the second tap (it shuts the other side of a choice)? */
export const needsConfirm = (node: NodeView): boolean =>
  node.excludes !== null && node.refusal === null && node.status === 'available';

// --- the queue ----------------------------------------------------------------------------------------------------

export interface QueueRowModel {
  kind: 'active' | 'queued';
  id: string;
  nameKey: string;
  /** Running: 0..1; waiting: 0. */
  progress: number;
  /** Words under the name: the time left, or what the node waits for. */
  detailKey: string;
  detailVars: Record<string, string | number>;
  recommended: boolean;
  frameKey: string;
  glyphKey: string;
  /** 1-based place in the queue (waiting rows). */
  position: number | null;
  /** The head that holds the rest up: it offers the way to the back. */
  holds?: boolean;
}

export interface QueueModel {
  /** `ui.research.sub`'s variables. */
  running: number;
  queued: number;
  max: number;
  slots: number;
  rows: QueueRowModel[];
  /** Waiting places left. */
  free: number;
}

export function queueModel(view: ResearchView): QueueModel {
  const rows: QueueRowModel[] = [];
  for (const a of view.active) {
    const p = progressOf(a.remaining, a.total);
    rows.push({
      kind: 'active',
      id: a.id,
      nameKey: a.nameKey,
      progress: p,
      detailKey: 'ui.research.queue.left',
      detailVars: { span: spanText(a.remaining) },
      recommended: false,
      frameKey: researchKeys.frame('running'),
      glyphKey: researchKeys.node(a.id),
      position: null,
    });
  }
  view.queue.forEach((q, i) => {
    const def = getNode(q.id);
    const cost = def ? nodeCost(def) : { data: 0, salvage: 0 };
    rows.push({
      kind: 'queued',
      id: q.id,
      nameKey: q.nameKey,
      progress: 0,
      ...(i === 0 && view.queue[1]?.waitingFor === 'behind' ? { holds: true } : {}),
      detailKey:
        q.waitingFor === 'behind'
          ? 'ui.research.queue.waits_behind'
          : q.waitingFor === 'free_slot'
            ? 'ui.research.queue.waits_slot'
            : view.queue[1]?.waitingFor === 'behind' && i === 0
              ? 'ui.research.queue.holds'
              : 'ui.research.queue.waits_cost',
      detailVars: {
        data: cost.data,
        salvage: cost.salvage,
        name: t(view.queue[0]!.nameKey),
      },
      recommended: q.recommended,
      frameKey: researchKeys.frame('queued'),
      glyphKey: researchKeys.node(q.id),
      position: i + 1,
    });
  });
  return {
    running: view.active.length,
    queued: view.queue.length,
    max: view.queueLength,
    slots: view.slots,
    rows,
    free: Math.max(0, view.queueLength - view.queue.length),
  };
}

// --- trust meters, badges and cards -----------------------------------------------------------------------------

export const trustBadgeOf = (v: Pick<TrustView, 'silent' | 'level'>): TrustBadge =>
  v.silent ? 'silent' : v.level;

export interface MeterModel {
  size: TrustMeterSize;
  /** Nominal size of the meter. */
  w: number;
  h: number;
  trackKey: string;
  fillKey: string;
  /** The value, clamped to 0..100 and rounded. */
  value: number;
  /** The share of the fill strip that shows (crop `frame width * crop` from the left). */
  crop: number;
  /** The fill's box in nominal px, relative to the meter's top left (already cropped). */
  fill: { x: number; y: number; w: number; h: number };
  /** The needle's centre in nominal px, relative to the meter's top left. */
  needle: { x: number; y: number };
  color: number;
}

/** The meter for a value: crop the level's fill to `value / 100` of its width and stand the needle on its end. */
export function trustMeter(size: TrustMeterSize, value: number, level: TrustLevel): MeterModel {
  const m = TRUST_METER[size];
  const v = Math.round(Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0)));
  const crop = v / 100;
  const w = Math.round(m.bar.w * crop * 100) / 100;
  return {
    size,
    w: m.w,
    h: m.h,
    trackKey: researchKeys.trustTrack(size),
    fillKey: researchKeys.trustFill(level, size),
    value: v,
    crop,
    fill: { x: m.bar.x, y: m.bar.y, w, h: m.bar.h },
    needle: { x: m.bar.x + w, y: m.bar.y - 3 },
    color: TRUST_COLOR[level],
  };
}

export interface OfficerRowModel {
  officer: Officer;
  tree: TreeId | null;
  nameKey: string;
  value: number;
  badge: TrustBadge;
  badgeKey: string;
  /** `ui.research.trust.<level>` for the badge. */
  levelKey: string;
  /** What High gives (shown while the bonus is on) and what Low costs (while it is). */
  noteKey: string | null;
  meter: MeterModel;
  treeColor: number | null;
}

/** The officers' trust strip: all five, Hale included (she has a meter and a badge, no card). */
export function officerRows(state: Pick<ColonyState, 'campaign'>): OfficerRowModel[] {
  return trustView(state).map((v) => {
    const badge = trustBadgeOf(v);
    return {
      officer: v.officer,
      tree: v.tree,
      nameKey: v.nameKey,
      value: v.value,
      badge,
      badgeKey: researchKeys.trustBadge(badge),
      levelKey: `ui.research.trust.${badge}`,
      noteKey: v.bonusOn ? v.bonusKey : v.slow ? v.lowKey : v.silent ? null : null,
      meter: trustMeter('strip', v.value, v.level),
      treeColor: v.tree ? TREE_COLOR[v.tree] : null,
    };
  });
}

/** The line under an officer's meter: what their High gives, what their Low costs, or that they are silent. */
export function officerNote(r: Pick<OfficerRowModel, 'noteKey' | 'badge' | 'tree'>): string {
  if (r.noteKey) return t(r.noteKey);
  if (r.badge === 'silent') return t('ui.research.trust.silent_note');
  if (r.badge === 'low' && r.tree) return t('ui.research.trust.slow');
  return '';
}

export interface BriefingCardModel {
  officer: Exclude<Officer, 'hale'>;
  tree: TreeId;
  cardKey: string;
  portraitKey: string;
  badge: TrustBadge;
  badgeKey: string;
  levelKey: string;
  value: number;
  nameKey: string;
  textKey: string;
  nodeId: string | null;
  nodeNameKey: string | null;
  /** The recommended node's frame and glyph (null when the officer recommends nothing). */
  node: { frameKey: string; glyphKey: string; state: NodeFrameState } | null;
  meter: MeterModel;
  /** The officer's colour (their tree's). */
  color: number;
}

/** The four briefing cards, with the portrait chosen by trust (warm, neutral, stern, grave). */
export function briefingCards(state: ColonyState): BriefingCardModel[] {
  const trust = new Map(trustView(state).map((v) => [v.officer, v]));
  return briefings(state).map((b) => {
    const v = trust.get(b.officer)!;
    const badge = trustBadgeOf(v);
    const officer = b.officer as Exclude<Officer, 'hale'>;
    return {
      officer,
      tree: b.tree,
      cardKey: researchKeys.briefing(officer),
      portraitKey: portraitKey(
        OFFICER_PORTRAIT[officer],
        BRIEFING_EXPRESSION[badge],
        state.campaign.act,
      ),
      badge,
      badgeKey: researchKeys.trustBadge(badge),
      levelKey: `ui.research.trust.${badge}`,
      value: v.value,
      nameKey: v.nameKey,
      textKey: b.textKey,
      nodeId: b.nodeId,
      nodeNameKey: b.nameKey,
      node:
        b.nodeId === null
          ? null
          : {
              frameKey: researchKeys.frame('available'),
              glyphKey: researchKeys.node(b.nodeId),
              state: 'available',
            },
      meter: trustMeter('wide', v.value, v.level),
      color: TREE_COLOR[b.tree],
    };
  });
}

/** The expression each trust badge asks of a portrait. */
export const expressionOf = (badge: TrustBadge) => BRIEFING_EXPRESSION[badge];

// --- the tier 3 upgrade button ------------------------------------------------------------------------------------

export interface UpgradeButtonModel {
  labelKey: string;
  vars: Record<string, string | number>;
  enabled: boolean;
  reasonKey?: string;
  reasonVars?: Record<string, string | number>;
  /** The tier the button goes to (2 or 3), or null at the top. */
  toTier: 2 | 3 | null;
  /** The Alloys and salvage it costs. */
  alloys: number;
  salvage: number;
}

/**
 * The Upgrade button of a room: tier 1 to 2 as before; tier 2 to 3 (M4a) behind the research the tree names (or any two
 * finished tier 2 nodes), with its Alloys and Precursor salvage and the first thing that stops it as the reason.
 * `builderId` is the free colonist who would do the work (null: none).
 */
export function upgradeButton(
  state: ColonyState,
  room: Room,
  builderId: string | null,
): UpgradeButtonModel {
  const def = getRoomDef(room.type);
  if (room.tier >= 3) {
    return {
      labelKey: 'ui.colony.action.upgrade',
      vars: { amount: upgradeCost(def, room.cells), resource: resourceName('alloys') },
      enabled: false,
      reasonKey: 'colony.error.max_tier',
      toTier: null,
      alloys: 0,
      salvage: 0,
    };
  }
  const three = room.tier === 2;
  const alloys = three ? tier3Cost(def, room.cells) : upgradeCost(def, room.cells);
  const salvage = three ? TIER3_SALVAGE : 0;
  const base: UpgradeButtonModel = {
    labelKey: three ? 'ui.colony.action.upgrade_t3' : 'ui.colony.action.upgrade',
    vars: three ? { alloys, salvage } : { amount: alloys, resource: resourceName('alloys') },
    enabled: false,
    toTier: three ? 3 : 2,
    alloys,
    salvage,
  };
  const stop = (reasonKey: string, reasonVars?: Record<string, string | number>) => ({
    ...base,
    reasonKey,
    ...(reasonVars ? { reasonVars } : {}),
  });
  if (room.construction) return stop('colony.error.room_busy');
  if (isWrecked(room)) return stop('colony.error.room_wrecked');
  if (three) {
    const lock = tier3Lock(state, room.type);
    if (lock?.reason === 'node') return stop('ui.colony.action.t3_node', { node: t(lock.nameKey) });
    if (lock?.reason === 'tier2') {
      return stop('ui.colony.action.t3_tier2', { need: lock.need, have: lock.have });
    }
  }
  if (builderId === null) return stop('ui.colony.build.no_builder');
  if (three && state.resources.salvage < salvage) {
    return stop('ui.colony.action.t3_salvage', {
      salvage,
      have: Math.floor(state.resources.salvage),
    });
  }
  const err = canPerform(
    state,
    { type: 'upgrade', roomId: room.id, builderId },
    state.minute,
  ).error;
  if (err) return stop(err);
  return { ...base, enabled: true };
}

// --- the Lab's rows -----------------------------------------------------------------------------------------------

/** Rows for a Lab's sheet: what is being researched (a bar each), or that the Lab is idle. */
export function labRows(state: ColonyState): Row[] {
  const view = researchView(state);
  const rows: Row[] = [{ kind: 'head', text: t('ui.research.lab.head') }];
  if (view.active.length === 0) {
    rows.push({ kind: 'dim', text: t('ui.research.lab.idle') });
    return rows;
  }
  for (const a of view.active) {
    const p = progressOf(a.remaining, a.total);
    rows.push({
      kind: 'kv',
      text: t(a.nameKey),
      value: t('ui.research.queue.left', { span: spanText(a.remaining) }),
      art: { key: researchKeys.node(a.id) },
    });
    rows.push({ kind: 'bar', text: '', frac: p, tone: 'good' });
  }
  return rows;
}

/** Is a node running (the Lab shows its overlay)? */
export const labAtWork = (state: Pick<ColonyState, 'research'>): boolean =>
  state.research.active.length > 0;

// --- news ---------------------------------------------------------------------------------------------------------

const RESEARCH_NEWS = new Set<ColonyEvent['type']>([
  'research_started',
  'research_done',
  'salvage_found',
  'trust_changed',
]);

export const isResearchNews = (e: ColonyEvent): boolean => RESEARCH_NEWS.has(e.type);

/**
 * The one research line worth a toast from a batch of events: a finished node (a breakthrough first), then salvage
 * found (the batch summed), then a trust move that did not come from the node that just finished, then a node begun.
 */
export function pickResearchNews(events: readonly ColonyEvent[]): ColonyEvent | undefined {
  const done = events.filter((e) => e.type === 'research_done');
  const breakthrough = done.find((e) => e.type === 'research_done' && e.breakthrough);
  if (breakthrough) return breakthrough;
  if (done.length > 0) return done[done.length - 1];
  const salvage = events.filter((e) => e.type === 'salvage_found');
  if (salvage.length > 0) {
    const first = salvage[0]!;
    if (first.type !== 'salvage_found') return undefined;
    const amount = salvage.reduce((n, e) => n + (e.type === 'salvage_found' ? e.amount : 0), 0);
    return { ...first, amount };
  }
  const trust = events.filter((e) => e.type === 'trust_changed');
  if (trust.length > 0) return trust[trust.length - 1];
  const started = events.filter((e) => e.type === 'research_started');
  return started[started.length - 1];
}

/** The line to toast: research news wins over a plain last event unless the last event is something graver. */
export function newsFor(
  last: ColonyEvent | undefined,
  events: readonly ColonyEvent[],
): ColonyEvent | undefined {
  if (last && !isResearchNews(last)) return last;
  return pickResearchNews(events) ?? last;
}

// --- the tab's layout ---------------------------------------------------------------------------------------------

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const TILE_W = NODE_FRAME.w;
export const GAP = 8;
export const ROW_H = 56;
export const TAB_BTN_H = 52;
export const LABEL_H = 30;
export const TIER_HEAD_H = 24;
export const TREE_HEAD_H = 88;
/** The least width of a tap target (the Remove buttons, the tree tabs, the cards). */
export const MIN_TARGET = 44;

export interface TreesLayout {
  contentH: number;
  queueHead: Box;
  queueRows: {
    id: string;
    kind: 'active' | 'queued';
    box: Box;
    remove: Box | null;
    later: Box | null;
  }[];
  queueIdle: Box | null;
  tabs: { tree: TreeId; box: Box }[];
  treeHead: Box;
  tiers: { tier: number; head: Box }[];
  tiles: { id: string; tile: Box; cell: Box; label: Box }[];
}

/** Tiles per row in a column of `cw` px. */
export const tilesPerRow = (cw: number): number =>
  Math.max(1, Math.floor((cw + GAP) / (TILE_W + GAP)));

/** Where everything on the Trees page goes in a column `cw` wide (y from the top of the scrolling content). */
export function treesLayout(
  view: ResearchView,
  tree: TreeId,
  cw: number,
  /** The text size in use (M4h): heights grow with it. */
  k = 1,
): TreesLayout {
  let y = 0;
  const q = queueModel(view);
  const queueHead: Box = { x: 0, y, w: cw, h: 22 * k };
  y += 26 * k;
  const queueRows: TreesLayout['queueRows'] = [];
  for (const r of q.rows) {
    // the row that holds the queue up says more, and has a second button
    const h = ROW_H * k * (r.holds ? 1.5 : 1);
    const box: Box = { x: 0, y, w: cw, h };
    queueRows.push({
      id: r.id,
      kind: r.kind,
      box,
      remove:
        r.kind === 'queued'
          ? {
              x: cw - MIN_TARGET - 4,
              y: y + (h - MIN_TARGET) / 2,
              w: MIN_TARGET,
              h: MIN_TARGET,
            }
          : null,
      later: r.holds
        ? { x: cw - 2 * MIN_TARGET - 8, y: y + (h - MIN_TARGET) / 2, w: MIN_TARGET, h: MIN_TARGET }
        : null,
    });
    y += h + 4;
  }
  let queueIdle: Box | null = null;
  if (q.rows.length === 0) {
    queueIdle = { x: 0, y, w: cw, h: 36 * k };
    y += 40 * k;
  }
  y += 8;
  const tw = (cw - 3 * GAP) / 4;
  const tabs = TREE_IDS.map((tr, i) => ({
    tree: tr,
    box: { x: i * (tw + GAP), y, w: tw, h: TAB_BTN_H * (k > 1 ? 1.25 : 1) },
  }));
  y += TAB_BTN_H * (k > 1 ? 1.25 : 1) + GAP;
  const treeHead: Box = { x: 0, y, w: cw, h: TREE_HEAD_H * k };
  y += TREE_HEAD_H * k + GAP;
  const nodes = view.trees.find((tr) => tr.tree === tree)?.nodes ?? [];
  // larger names need wider cells
  const cols = k > 1 ? Math.max(1, tilesPerRow(cw) - 1) : tilesPerRow(cw);
  const cellW = cw / cols;
  const labelH = LABEL_H * (k > 1 ? k * 1.5 : 1);
  const cellH = TILE_W + 4 + labelH;
  const tiers: TreesLayout['tiers'] = [];
  const tiles: TreesLayout['tiles'] = [];
  for (const tier of [1, 2, 3]) {
    const of = nodes.filter((n) => n.tier === tier);
    if (of.length === 0) continue;
    tiers.push({ tier, head: { x: 0, y, w: cw, h: TIER_HEAD_H * k } });
    y += TIER_HEAD_H * k + 2;
    of.forEach((n, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = col * cellW;
      const cy = y + row * (cellH + 4);
      tiles.push({
        id: n.id,
        cell: { x: cx, y: cy, w: cellW, h: cellH },
        tile: { x: cx + (cellW - TILE_W) / 2, y: cy, w: TILE_W, h: TILE_W },
        label: { x: cx + 1, y: cy + TILE_W + 3, w: cellW - 2, h: labelH },
      });
    });
    y += Math.ceil(of.length / cols) * (cellH + 4) + GAP;
  }
  return { contentH: y + 8, queueHead, queueRows, queueIdle, tabs, treeHead, tiers, tiles };
}

export interface OfficersLayout {
  contentH: number;
  head: Box;
  hint: Box;
  rows: { officer: Officer; box: Box }[];
  briefHead: Box;
  cards: { officer: Exclude<Officer, 'hale'>; box: Box; scale: number }[];
}

export const OFFICER_ROW_H = 84;
export const OFFICER_ROW_H_PLAIN = 56;

/** Where the Officers page goes in a column `cw` wide: the strip of five, then the four briefing cards. */
export function officersLayout(cw: number, notes: readonly boolean[] = [], k = 1): OfficersLayout {
  let y = 0;
  const head: Box = { x: 0, y, w: cw, h: 24 * k };
  y += 28 * k;
  const hint: Box = { x: 0, y, w: cw, h: 34 * k };
  y += 38 * k;
  const rows = OFFICERS.map((officer, i) => {
    const h = (notes[i] === false ? OFFICER_ROW_H_PLAIN : OFFICER_ROW_H) * k;
    const box: Box = { x: 0, y, w: cw, h };
    y += h + 6;
    return { officer, box };
  });
  y += 4;
  const briefHead: Box = { x: 0, y, w: cw, h: 24 * k };
  y += 30 * k;
  const scale = Math.min(1, cw / BRIEFING_CARD.w);
  const ch = Math.round(BRIEFING_CARD.h * scale);
  const cards = OFFICERS.filter((o) => OFFICER_TREE[o] !== null).map((o) => {
    const box: Box = {
      x: (cw - BRIEFING_CARD.w * scale) / 2,
      y,
      w: BRIEFING_CARD.w * scale,
      h: ch,
    };
    y += ch + GAP;
    return { officer: o as Exclude<Officer, 'hale'>, box, scale };
  });
  return { contentH: y + 8, head, hint, rows, briefHead, cards };
}

/** The tab's column width in a viewport `vw` wide. */
export const columnWidth = (vw: number): number => Math.max(200, Math.min(560, vw - 24));

export const treeActNote = (tier: number, act: number, tree?: TreeId): number | null => {
  // a tree's tier opens with the earliest of its nodes: one may open before its tier does (Kindling Refit)
  const early = RESEARCH_NODES.filter((n) => n.tree === tree && n.tier === tier).flatMap((n) =>
    n.opensAct === undefined ? [] : [n.opensAct],
  );
  const base = TIER_ACT[tier as 1 | 2 | 3];
  if (base === undefined) return null;
  const need = Math.min(base, ...early);
  return need > act ? need : null;
};
