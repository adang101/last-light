/**
 * The K8 measure (`npm run balance:craft`): the scripted Act II player as ever, and the same player who also builds a
 * Hangar and craft whenever they can be afforded with a reserve kept back.
 */
import { pickBuilder } from '../../src/game/colony/buildPlan';
import { getRoomDef } from '../../src/data/colony/rooms';
import { applyAction } from '../../src/shared/colony/actions';
import { occupied, placeRefusal, roomRect } from '../../src/shared/colony/grid';
import type { ColonyAction, ColonyState, RoomTypeId } from '../../src/shared/colony/types';
import { interceptionOdds } from '../../src/shared/eden/shuttle';
import { berthsTotal } from '../../src/shared/hangar/rules';
import { pilotFor } from '../../src/game/colony/hangarSheet';
import { runActTwo } from '../campaign/actTwoPlayer';

/** Alloys kept back for the story's own repairs and builds. */
const RESERVE = 200;

function attempt(s: ColonyState, action: ColonyAction): boolean {
  const r = applyAction(s, action, s.minute);
  if (r.ok) Object.assign(s, r.state);
  return r.ok;
}

function build(s: ColonyState, type: RoomTypeId): boolean {
  const def = getRoomDef(type);
  const cells = def.minCells;
  if (s.resources.alloys < def.cost * cells + RESERVE) return false;
  const builderId = pickBuilder(s);
  if (!builderId) return false;
  for (let layer = 0; layer < 7; layer++) {
    for (let x = 0; x + cells <= 24; x++) {
      const at = roomRect({ type, layer, x, cells });
      if (placeRefusal(s, at) !== null || occupied(s.rooms, at)) continue;
      if (attempt(s, { type: 'build', roomType: type, layer, x, cells, builderId })) return true;
    }
  }
  return false;
}

/** What the builder does at the end of a session. */
function buildCraft(s: ColonyState): void {
  if (s.campaign.act !== 2 || s.campaign.phase === 'complete') return;
  const has = (type: RoomTypeId) => s.rooms.some((r) => r.type === type);
  const rich = (n: number) => s.resources.alloys >= n + RESERVE;
  if (!has('hangar') && !build(s, 'hangar') && !s.dig && rich(800)) {
    // no three free decks: open the forward half
    attempt(s, { type: 'dig', forward: true });
  }
  if (!has('fabricator')) build(s, 'fabricator');
  if (!has('precursor_vault') && has('hangar') && rich(800)) build(s, 'precursor_vault');
  // Only when it can start at once: a node that waits for its price holds up every node queued behind it.
  const idle = s.research.active.length === 0 && s.research.queue.length === 0;
  if (idle && s.resources.data >= 600 && s.resources.salvage >= 100) {
    attempt(s, { type: 'queueResearch', nodeId: 'kindling_refit' });
  }
  const hangar = s.rooms.find((r) => r.type === 'hangar' && !r.construction);
  const builderId = pickBuilder(s);
  if (hangar && hangar.tier < 3 && builderId && rich(1800)) {
    attempt(s, { type: 'upgrade', roomId: hangar.id, builderId });
  }
  const count = (kind: string) =>
    s.hangar.craft.filter((c) => c.kind === kind).length +
    s.military.queue.filter((j) => j.item === kind).length;
  if (hangar && berthsTotal(s) > 0) {
    if (count('flint') < 3 && rich(300)) attempt(s, { type: 'craft', item: 'flint', mark: 1 });
    else if (count('lantern') < 1 && rich(500))
      attempt(s, { type: 'craft', item: 'lantern', mark: 1 });
  }
  for (const c of s.hangar.craft) {
    const post = c.kind === 'flint' ? 'escort' : 'cargo';
    if (c.post !== post) attempt(s, { type: 'setPost', craftId: c.id, post });
  }
  const pilot = pilotFor(s);
  if (pilot) attempt(s, { type: 'repairKindling', no: 1, pilotId: pilot.id });
  for (const k of s.hangar.kindlings) {
    if (k.status === 'ready' && k.post !== 'escort')
      attempt(s, { type: 'setPost', craftId: `k${k.no}`, post: 'escort' });
  }
}

export interface CraftRun {
  finished: number | null;
  runs: number;
  damaged: number;
  lost: number;
  /** The first shuttle's chance, averaged over the Act II sessions, and the escort's part of it. */
  chance: number;
  escort: number;
  delivered: { alloys: number; data: number; rations: number };
  end: { alloys: number; data: number; salvage: number };
  hangar: boolean;
  flints: number;
  lanterns: number;
  kindlings: number;
}

/** `given`: handed K-01 and three Flints on escort as Act II opens, to show what the posts are worth. */
export type CraftPlay = 'never' | 'builds' | 'given';

function give(s: ColonyState): void {
  if (s.campaign.act !== 2 || s.hangar.kindlings[0]!.status !== 'wreck') return;
  Object.assign(s.hangar.kindlings[0]!, { status: 'ready', post: 'escort' });
  for (let i = 0; i < 3; i++)
    s.hangar.craft.push({ id: `given${i}`, kind: 'flint', post: 'escort', until: 0 });
}

export function craftRun(seed: number, play: CraftPlay): CraftRun {
  let sessions = 0;
  let chance = 0;
  let escort = 0;
  let flints = 0;
  let lanterns = 0;
  const r = runActTwo(seed, {
    after: (s) => {
      if (play === 'builds') buildCraft(s);
      if (play === 'given') give(s);
      if (s.campaign.act !== 2) return;
      const odds = interceptionOdds(s, s.minute, false, 'standard');
      sessions++;
      chance += odds.chance;
      escort -= odds.parts.escort;
      flints = Math.max(flints, s.hangar.craft.filter((c) => c.kind === 'flint').length);
      lanterns = Math.max(lanterns, s.hangar.craft.filter((c) => c.kind === 'lantern').length);
    },
  });
  const out: CraftRun = {
    finished: r.finishedSession,
    runs: 0,
    damaged: 0,
    lost: 0,
    chance: chance / Math.max(1, sessions),
    escort: escort / Math.max(1, sessions),
    delivered: { alloys: 0, data: 0, rations: 0 },
    end: {
      alloys: r.state.resources.alloys,
      data: r.state.resources.data,
      salvage: r.state.resources.salvage,
    },
    hangar: r.state.rooms.some((x) => x.type === 'hangar'),
    flints,
    lanterns,
    kindlings: r.state.hangar.kindlings.filter((k) => k.status !== 'wreck').length,
  };
  for (const e of r.log.events) {
    if (e.type !== 'shuttle_run') continue;
    out.runs++;
    if (e.outcome === 'damaged') out.damaged++;
    if (e.outcome === 'shot_down') out.lost++;
    out.delivered.alloys += e.delivered.alloys;
    out.delivered.data += e.delivered.data;
    out.delivered.rations += e.delivered.rations;
  }
  return out;
}
