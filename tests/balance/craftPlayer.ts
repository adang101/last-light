/**
 * The K8 measure (`npm run balance:craft`): the scripted Act II player as ever, and the same player who also builds a
 * Hangar and craft whenever they can be afforded with a reserve kept back.
 */
import { SALVAGE_CAP } from '../../src/data/colony/balance';
import { pickBuilder } from '../../src/game/colony/buildPlan';
import { getRoomDef } from '../../src/data/colony/rooms';
import { applyAction, buildCost } from '../../src/shared/colony/actions';
import { occupied, placeRefusal, roomRect } from '../../src/shared/colony/grid';
import type { ColonyAction, ColonyState, RoomTypeId } from '../../src/shared/colony/types';
import { interceptionOdds } from '../../src/shared/eden/shuttle';
import { berthsTotal } from '../../src/shared/hangar/rules';
import { pilotFor, repairNeeds } from '../../src/game/colony/hangarSheet';
import { storageCap } from '../../src/shared/colony/core';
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
  if (s.resources.alloys < buildCost(def, cells) + RESERVE) return false;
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
  if (idle && s.resources.data >= 600 && s.resources.salvage >= 50) {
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
  at: Milestones;
  /** At the end: what K-01's repair still needs (K-02's once K-01 is under way), and the most salvage seen. */
  needs: string[];
  mostSalvage: number;
  pilots: number;
}

/** `given`: handed K-01 and three Flints on escort as Act II opens, to show what the posts are worth. */
/** `aimsDig`: what if the aiming player had a crewed Dig Site (1 salvage an hour) from the start of Act II. */
export type CraftPlay = 'never' | 'builds' | 'given' | 'aims' | 'aimsDig';

/** The step a player aiming for a Kindling has reached, as the Act II session it was first seen done. */
export interface Milestones {
  hangar?: number;
  vault?: number;
  refit?: number;
  tier2?: number;
  k1?: number;
  k1Ready?: number;
  k2?: number;
}

/**
 * A player who wants a Kindling: everything it needs, in the order it needs it, and nothing else bought for craft.
 * Until Refit is under way they also set aside the salvage the Vault and Refit take, so that the story's own Mk II gear
 * and Dampener Pylons do not spend it first (`purse` keeps it between calls).
 */
function aim(s: ColonyState, purse: { salvage: number }): void {
  s.resources.salvage += purse.salvage;
  purse.salvage = 0;
  spendForKindling(s);
  const started =
    s.research.done.includes('kindling_refit') ||
    [...s.research.active, ...s.research.queue].some((r) => r.id === 'kindling_refit');
  if (s.campaign.act !== 2 || started) return;
  const vault = s.rooms.some((r) => r.type === 'precursor_vault');
  purse.salvage = Math.min(s.resources.salvage, vault ? 50 : 100);
  s.resources.salvage -= purse.salvage;
}

function spendForKindling(s: ColonyState): void {
  if (s.campaign.act !== 2 || s.campaign.phase === 'complete') return;
  const has = (type: RoomTypeId) => s.rooms.some((r) => r.type === type);
  const rich = (n: number) => s.resources.alloys >= n + RESERVE;
  const refit = s.research.done.includes('kindling_refit');
  // the tier 2 upgrade costs 1,750 Alloys: more than a ship without stores can hold, so stores come first
  if (storageCap(s.rooms, 'alloys') < 2000) build(s, 'storage_depot');
  if (!has('hangar') && !build(s, 'hangar') && !s.dig && rich(1000))
    attempt(s, { type: 'dig', forward: true });
  if (has('hangar') && !has('precursor_vault') && rich(800)) build(s, 'precursor_vault');
  // at the head of the queue and paid for: nothing waits behind a price it cannot meet
  if (
    !refit &&
    s.research.queue.length === 0 &&
    s.resources.data >= 600 &&
    s.resources.salvage >= 50
  )
    attempt(s, { type: 'queueResearch', nodeId: 'kindling_refit' });
  // salvage comes from a Dig Site on a ruin that is held
  for (const settlement of s.eden.settlements) {
    for (const hex of settlement.held) {
      attempt(s, { type: 'improve', settlementId: settlement.id, hex, improvement: 'dig_site' });
    }
  }
  const hangar = s.rooms.find((r) => r.type === 'hangar' && !r.construction);
  const builderId = pickBuilder(s);
  if (hangar && hangar.tier < 2 && builderId && rich(1750))
    attempt(s, { type: 'upgrade', roomId: hangar.id, builderId });
  for (const no of [1, 2]) {
    const pilot = pilotFor(s);
    if (pilot) attempt(s, { type: 'repairKindling', no, pilotId: pilot.id });
  }
  for (const k of s.hangar.kindlings) {
    if (k.status === 'ready' && k.post !== 'escort')
      attempt(s, { type: 'setPost', craftId: `k${k.no}`, post: 'escort' });
  }
}

function note(m: Milestones, s: ColonyState, session: number): void {
  const mark = (key: keyof Milestones, done: boolean) => {
    if (done) m[key] ??= session;
  };
  const started = s.hangar.kindlings.filter((k) => k.status !== 'wreck').length;
  mark(
    'hangar',
    s.rooms.some((r) => r.type === 'hangar' && !r.construction),
  );
  mark(
    'vault',
    s.rooms.some((r) => r.type === 'precursor_vault' && !r.construction),
  );
  mark('refit', s.research.done.includes('kindling_refit'));
  mark(
    'tier2',
    s.rooms.some((r) => r.type === 'hangar' && r.tier >= 2),
  );
  mark('k1', started >= 1);
  mark(
    'k1Ready',
    s.hangar.kindlings.some((k) => k.status === 'ready'),
  );
  mark('k2', started >= 2);
}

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
  const at: Milestones = {};
  let actTwo = 0;
  let mostSalvage = 0;
  const aims = play === 'aims' || play === 'aimsDig';
  const purse = { salvage: 0 };
  let dug: number | null = null;
  const r = runActTwo(seed, {
    before: (s) => {
      if (play === 'aimsDig' && s.campaign.act === 2) {
        const hours = Math.floor((s.minute - (dug ??= s.minute)) / 60);
        s.resources.salvage = Math.min(SALVAGE_CAP, s.resources.salvage + hours);
        dug += hours * 60;
      }
      if (aims) {
        mostSalvage = Math.max(mostSalvage, s.resources.salvage + purse.salvage);
        aim(s, purse);
      }
      return false;
    },
    after: (s) => {
      if (s.campaign.act === 2) note(at, s, ++actTwo);
      if (aims) aim(s, purse);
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
    at: {},
    needs: [],
    mostSalvage: 0,
    pilots: 0,
  };
  out.at = at;
  out.mostSalvage = mostSalvage;
  const next = r.state.hangar.kindlings.find((k) => k.status === 'wreck');
  out.needs = next ? repairNeeds(r.state, next.no) : [];
  out.pilots = r.state.colonists.filter((c) => c.kindling?.role === 'pilot').length;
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
