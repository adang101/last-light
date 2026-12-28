/**
 * Research rules as pure reads of the state (M4a): what a node costs, what locks it and why, which node an officer
 * recommends, and the sheet the Research tab draws. Nothing here changes a state.
 */
import { OFFICERS, OFFICER_TREE } from '../../data/campaign/trust';
import type { Officer } from '../../data/campaign/trust';
import {
  BASE_RESEARCH_SLOTS,
  LAB_RESEARCH_SLOTS,
  LAB_SECOND_QUEUE_TIER,
  QUEUE_LENGTH,
  TIER_ACT,
  TIER_COST,
  TIER3_ROOM_TIER2_NODES,
} from '../../data/research/balance';
import { RESEARCH_NODES, TREE_IDS, TREE_ORDER, getNode } from '../../data/research/nodes';
import type { ResearchNodeDef, TreeId } from '../../data/research/nodes';
import { isUnlocked } from '../campaign/state';
import { briefs, officerOfTree, researchMinutes, researchSlow } from '../campaign/trust';
import type { ColonyState, RoomTypeId } from '../colony/types';
import { hasNode } from './effects';

type S = Pick<ColonyState, 'research' | 'campaign' | 'vault' | 'rooms' | 'resources' | 'minute'>;

/** What a node costs to start: Data and Precursor salvage, and its minutes before any trust slowdown. */
export interface NodeCost {
  data: number;
  salvage: number;
  minutes: number;
}

export function nodeCost(def: ResearchNodeDef): NodeCost {
  const t = TIER_COST[def.tier];
  return {
    data: t.data,
    salvage: def.salvage ?? t.salvage + (def.tree === 'precursor' ? t.precursorSalvage : 0),
    minutes: t.minutes,
  };
}

/** The minutes a node would take if started now (Low trust in its officer makes them 50% longer). */
export const nodeMinutes = (s: Pick<S, 'campaign'>, def: ResearchNodeDef): number =>
  researchMinutes(s, def.tree, nodeCost(def).minutes);

export type LockReason =
  /** The story has not opened research (chapter 3). */
  | 'closed'
  /** The node's tier opens with a later act. */
  | 'act'
  /** The node needs a campaign chapter. */
  | 'chapter'
  /** The node needs something the story opens (the Precursor Vault). */
  | 'unlock'
  /** The other side of its exclusive choice is taken. */
  | 'exclusive';

export interface NodeLock {
  reason: LockReason;
  /** `research.lock.<reason>`, with `n` (the act or chapter) and `other` (the other side's name key) as variables. */
  key: string;
  n?: number;
  other?: string;
}

const isClaimed = (s: Pick<S, 'research'>, id: string): boolean =>
  s.research.done.includes(id) ||
  s.research.active.some((a) => a.id === id) ||
  s.research.queue.some((q) => q.id === id);

/** What keeps a node shut right now, or null when it is open. A finished node has no lock. */
export function nodeLock(s: S, def: ResearchNodeDef): NodeLock | null {
  if (def.excludes !== undefined && isClaimed(s, def.excludes) && !isClaimed(s, def.id)) {
    return {
      reason: 'exclusive',
      key: 'research.lock.exclusive',
      other: getNode(def.excludes)?.nameKey ?? def.excludes,
    };
  }
  if (!isUnlocked(s, 'research')) return { reason: 'closed', key: 'research.lock.closed' };
  const act = def.opensAct ?? TIER_ACT[def.tier];
  if (s.campaign.act < act) return { reason: 'act', key: 'research.lock.act', n: act };
  const chapter = def.needs?.chapter;
  if (chapter !== undefined && (s.campaign.act < 2 || s.campaign.chapter < chapter)) {
    return { reason: 'chapter', key: 'research.lock.chapter', n: chapter };
  }
  const need = def.needs?.unlock;
  // The Precursor Vault (M4f): tier 2 needs the room aboard.
  const aboard =
    need === 'precursor_vault' && s.rooms.some((r) => r.type === need && !r.construction);
  if (need !== undefined && !aboard && !isUnlocked(s, need) && !s.vault.unlocks.includes(need)) {
    return { reason: 'unlock', key: `research.lock.unlock.${need}` };
  }
  return null;
}

export type NodeStatus = 'done' | 'active' | 'queued' | 'available' | 'locked';

export function nodeStatus(s: S, id: string): NodeStatus | undefined {
  const def = getNode(id);
  if (!def) return undefined;
  if (s.research.done.includes(id)) return 'done';
  if (s.research.active.some((a) => a.id === id)) return 'active';
  if (s.research.queue.some((q) => q.id === id)) return 'queued';
  return nodeLock(s, def) === null ? 'available' : 'locked';
}

/** Nodes that can run at once: one, and two with a finished, working tier 3 Lab. */
export function researchSlots(s: Pick<S, 'rooms'>): number {
  const lab = s.rooms.some(
    (r) => r.type === 'lab' && r.tier >= LAB_SECOND_QUEUE_TIER && !r.construction && !r.down,
  );
  return lab ? LAB_RESEARCH_SLOTS : BASE_RESEARCH_SLOTS;
}

export type QueueRefusal =
  | 'colony.error.research_unknown'
  | 'colony.error.research_done'
  | 'colony.error.research_queued'
  | 'colony.error.research_queue_full'
  | 'colony.error.research_locked'
  | 'colony.error.research_exclusive';

/** Can this node be put in the queue? The error key of the first thing that stops it, or null. */
export function queueRefusal(s: S, id: string): QueueRefusal | null {
  const def = getNode(id);
  if (!def) return 'colony.error.research_unknown';
  if (s.research.done.includes(id)) return 'colony.error.research_done';
  if (isClaimed(s, id)) return 'colony.error.research_queued';
  const lock = nodeLock(s, def);
  if (lock?.reason === 'exclusive') return 'colony.error.research_exclusive';
  if (lock) return 'colony.error.research_locked';
  if (s.research.queue.length >= QUEUE_LENGTH) return 'colony.error.research_queue_full';
  return null;
}

/** Can the ship pay the node's cost now? */
export function canPayNode(s: Pick<S, 'resources'>, def: ResearchNodeDef): boolean {
  const c = nodeCost(def);
  return s.resources.data >= c.data && s.resources.salvage >= c.salvage;
}

/**
 * The node at the head of the queue that a free place cannot start for want of its price, so that everything behind it
 * waits too; null when the queue is not held up this way.
 */
export function queueHeldUp(
  s: Pick<S, 'research' | 'resources' | 'rooms'>,
): ResearchNodeDef | null {
  const first = s.research.queue[0];
  const def = first && getNode(first.id);
  if (!def || s.research.active.length >= researchSlots(s)) return null;
  return canPayNode(s, def) ? null : def;
}

// ---- tier 3 rooms ------------------------------------------------------------------------------------------------

/** The node the tree names for a room's tier 3, if it names one. */
export const tier3NodeOf = (room: RoomTypeId): string | undefined =>
  RESEARCH_NODES.find((n) => n.opensRoomTier3 === room)?.id;

/** Finished tier 2 nodes (the way into tier 3 for a room the tree does not name). */
export const finishedTier2 = (s: Pick<S, 'research'>): number =>
  s.research.done.filter((id) => getNode(id)?.tier === 2).length;

export type Tier3Lock =
  | { reason: 'node'; node: string; nameKey: string }
  | { reason: 'tier2'; have: number; need: number };

/** What keeps a room from tier 3: the node its tree names, or any two finished tier 2 nodes. Null: it may go to tier 3. */
export function tier3Lock(s: Pick<S, 'research'>, room: RoomTypeId): Tier3Lock | null {
  const node = tier3NodeOf(room);
  if (node !== undefined) {
    return hasNode(s, node) ? null : { reason: 'node', node, nameKey: getNode(node)!.nameKey };
  }
  const have = finishedTier2(s);
  return have >= TIER3_ROOM_TIER2_NODES
    ? null
    : { reason: 'tier2', have, need: TIER3_ROOM_TIER2_NODES };
}

// ---- briefings ---------------------------------------------------------------------------------------------------

/**
 * The node an officer argues for: the first node of their tree, in the table's order, that is open, unclaimed and not
 * one side of an exclusive choice (the player makes those on their own). Null for Hale (no tree), for an officer who
 * no longer briefs (trust of 10 or less), when the story has not opened briefings, or when nothing is left.
 */
export function recommendedNode(s: S, who: Officer): string | null {
  const tree = OFFICER_TREE[who];
  if (tree === null || !isUnlocked(s, 'briefings') || !briefs(s, who)) return null;
  for (const id of TREE_ORDER[tree]) {
    const def = getNode(id) as ResearchNodeDef;
    if (def.excludes !== undefined || isClaimed(s, id) || nodeLock(s, def) !== null) continue;
    return id;
  }
  return null;
}

export interface Briefing {
  officer: Officer;
  tree: TreeId;
  /** The node argued for; null when the officer has nothing to say (see `reason`). */
  nodeId: string | null;
  nameKey: string | null;
  /** `research.briefing.<officer>` (the officer's line, with the node's name as `node`), or a silence key. */
  textKey: string;
  /** Why the card says what it says: starting the recommended node moves the officer's trust by +3. */
  reason: 'recommend' | 'silent' | 'nothing' | 'closed';
}

/** The four officers' briefing cards for the Research tab. */
export function briefings(s: S): Briefing[] {
  const out: Briefing[] = [];
  for (const officer of OFFICERS) {
    const tree = OFFICER_TREE[officer];
    if (tree === null) continue;
    const closed = !isUnlocked(s, 'briefings');
    const silent = !briefs(s, officer);
    const nodeId = recommendedNode(s, officer);
    const reason: Briefing['reason'] = closed
      ? 'closed'
      : silent
        ? 'silent'
        : nodeId === null
          ? 'nothing'
          : 'recommend';
    out.push({
      officer,
      tree,
      nodeId,
      nameKey: nodeId === null ? null : (getNode(nodeId) as ResearchNodeDef).nameKey,
      textKey:
        reason === 'recommend' ? `research.briefing.${officer}` : `research.briefing.${reason}`,
      reason,
    });
  }
  return out;
}

// ---- the sheet ---------------------------------------------------------------------------------------------------

export interface NodeView {
  id: string;
  tree: TreeId;
  tier: number;
  nameKey: string;
  descKey: string;
  status: NodeStatus;
  /** Why it is shut (null when it is open, queued, running or done). */
  lock: NodeLock | null;
  cost: NodeCost;
  /** Minutes it would take now, with the officer's trust counted. */
  minutes: number;
  /** The ship can pay the cost now. */
  affordable: boolean;
  /** The officer of this tree recommends it right now. */
  recommended: boolean;
  /** The other side of an exclusive choice: confirm before queueing, it closes that side while queued, for good once it starts. */
  excludes: { id: string; nameKey: string } | null;
  /** A Precursor Engineering node: finishing it is a breakthrough. */
  breakthrough: boolean;
  /** Its tree's officer is at Low trust: it takes 50% longer. */
  slow: boolean;
  live: boolean;
  /** What the queue says if the player taps it now: null when it can be queued. */
  refusal: QueueRefusal | null;
}

export interface ActiveView {
  id: string;
  nameKey: string;
  startedAt: number;
  remaining: number;
  total: number;
  /** The minute it will finish if nothing changes. */
  doneAt: number;
}

export interface ResearchView {
  /** The story has opened research (chapter 3), or the colony is outside the story. */
  open: boolean;
  slots: number;
  queueLength: number;
  trees: { tree: TreeId; officer: Officer; nodes: NodeView[]; done: number; total: number }[];
  active: ActiveView[];
  queue: {
    id: string;
    nameKey: string;
    recommended: boolean;
    waitingFor: 'free_slot' | 'cost' | 'behind';
  }[];
  /** Finished Precursor Engineering nodes (breakthroughs), and how many count as Detection (Act II and later). */
  breakthroughs: number;
  salvage: number;
  data: number;
}

export function researchView(s: S): ResearchView {
  const slots = researchSlots(s);
  const nodeView = (def: ResearchNodeDef): NodeView => {
    const lock = s.research.done.includes(def.id) ? null : nodeLock(s, def);
    const officer = officerOfTree(def.tree);
    return {
      id: def.id,
      tree: def.tree,
      tier: def.tier,
      nameKey: def.nameKey,
      descKey: def.descKey,
      status: nodeStatus(s, def.id) as NodeStatus,
      lock,
      cost: nodeCost(def),
      minutes: nodeMinutes(s, def),
      affordable: canPayNode(s, def),
      recommended: recommendedNode(s, officer) === def.id,
      excludes:
        def.excludes === undefined
          ? null
          : { id: def.excludes, nameKey: getNode(def.excludes)?.nameKey ?? def.excludes },
      breakthrough: def.tree === 'precursor',
      slow: researchSlow(s, def.tree),
      live: def.live,
      refusal: queueRefusal(s, def.id),
    };
  };
  return {
    open: isUnlocked(s, 'research'),
    slots,
    queueLength: QUEUE_LENGTH,
    trees: TREE_IDS.map((tree) => {
      const nodes = RESEARCH_NODES.filter((n) => n.tree === tree).map(nodeView);
      return {
        tree,
        officer: officerOfTree(tree),
        nodes,
        done: nodes.filter((n) => n.status === 'done').length,
        total: nodes.length,
      };
    }),
    active: s.research.active.map((a) => ({
      id: a.id,
      nameKey: getNode(a.id)?.nameKey ?? a.id,
      startedAt: a.startedAt,
      remaining: a.remaining,
      total: a.total,
      doneAt: s.minute + a.remaining,
    })),
    queue: s.research.queue.map((q, i) => {
      const def = getNode(q.id) as ResearchNodeDef;
      return {
        id: q.id,
        nameKey: def.nameKey,
        recommended: q.rec === true,
        waitingFor:
          i > 0 && queueHeldUp(s) !== null
            ? 'behind'
            : i >= slots - s.research.active.length
              ? 'free_slot'
              : 'cost',
      };
    }),
    breakthroughs: s.research.breakthroughs.length,
    salvage: s.resources.salvage,
    data: s.resources.data,
  };
}
