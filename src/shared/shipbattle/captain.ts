/**
 * A plain captain, for Auto and for measuring the balance. It gives only orders a player could give, and only ones that
 * are legal when it gives them. It has no memory: each look is at the state as it is.
 */
import { EMBER_WEAPONS, MAX_ORDERS, SYSTEM_MAX } from '../../data/shipbattle/balance';
import { createShipBattle, stepShipBattle } from './engine';
import { giveOrder, orderError, walkTicks } from './orders';
import { availablePips, enemyDef, livePower, postsOf, roomById } from './ship';
import { POWER_SYSTEMS } from './types';
import type {
  EnemyRoomKind,
  LoggedOrder,
  Order,
  PersonState,
  PowerSystem,
  RoomRole,
  RoomState,
  ShipBattleSetup,
  ShipBattleState,
  WeaponId,
} from './types';

/** Ticks between the captain's looks. */
export const CAPTAIN_EVERY = 5;

/** What the captain may use: the balance harness takes these away to measure what they are worth. */
export interface CaptainStyle {
  crew: boolean;
  power: boolean;
  /** Ticks between looks, and the most orders given at one. */
  every?: number;
  most?: number;
  /** The Kindlings are not sent out before this tick. */
  wingFrom?: number;
  /** Outlasting would do, but this one puts the pips into the guns and tries to sink it. */
  hunt?: boolean;
}
export const PLAIN_CAPTAIN: CaptainStyle = { crew: true, power: true };
/** Somebody learning the ship: one order every ten seconds. */
export const BEGINNER_CAPTAIN: CaptainStyle = { crew: true, power: true, every: 100, most: 1 };

type Step = readonly [PowerSystem, number];
/** Which pips come first, against a ship to be sunk and one to be outlasted. */
const ATTACK: readonly Step[] = [['flak', 2], ['guns', 2], ['guns', 3], ['engines', 1], ['flak', 4], ['dawnbreaker', 2], ['engines', 3], ['dawnbreaker', 3]]; // prettier-ignore
const ESCAPE: readonly Step[] = [['flak', 2], ['engines', 2], ['guns', 1], ['engines', 3], ['guns', 2], ['flak', 4], ['guns', 3], ['dawnbreaker', 3]]; // prettier-ignore

function wantedPower(s: ShipBattleState, hunt: boolean): Record<PowerSystem, number> {
  const want: Record<PowerSystem, number> = { flak: 0, guns: 0, engines: 0, dawnbreaker: 0 };
  let free = availablePips(s);
  const steps = enemyDef(s).survive && !hunt ? ESCAPE : ATTACK;
  const missiles = s.weapons.some((w) => w.id === 'missiles' && w.ammo !== 0);
  for (const [system, upTo] of [
    ...steps,
    ...POWER_SYSTEMS.map((k) => [k, SYSTEM_MAX[k]] as Step),
  ]) {
    const cap = system === 'guns' && !missiles ? Math.min(upTo, 2) : upTo;
    const add = Math.max(0, Math.min(free, cap - want[system]));
    want[system] += add;
    free -= add;
  }
  return want;
}

function powerOrders(s: ShipBattleState, hunt: boolean): Order[] {
  const have = livePower(s);
  const want = wantedPower(s, hunt);
  // Give up pips first, so there are some to hand out.
  return [...POWER_SYSTEMS]
    .filter((k) => have[k] !== want[k])
    .sort((a, b) => want[a] - have[a] - (want[b] - have[b]))
    .map((k) => ({ type: 'power', system: k, pips: want[k] }));
}

function enemyRoom(s: ShipBattleState, kinds: readonly EnemyRoomKind[]): number {
  for (const kind of kinds) {
    const i = s.enemy.rooms.findIndex((r) => r.kind === kind && r.integrity > 0);
    if (i >= 0) return i;
  }
  return 0;
}

function aimOrders(s: ShipBattleState): Order[] {
  const out: Order[] = [];
  const aim = (weapon: WeaponId, room: number): void => {
    out.push({ type: 'aim', weapon, room });
  };
  for (const def of EMBER_WEAPONS) {
    // Against the story's Vigil the swarm comes first: two of its three weapons are in the bays.
    const swarm = enemyDef(s).script !== undefined;
    if (def.kind === 'deck')
      aim(
        def.id,
        enemyRoom(s, swarm ? ['bays', 'guns', 'core'] : ['guns', 'drive', 'bays', 'core']),
      );
    else if (def.kind === 'missile') aim(def.id, enemyRoom(s, ['screen', 'guns', 'bays', 'core']));
    else aim(def.id, enemyRoom(s, swarm ? ['bays', 'guns', 'core'] : ['guns', 'drive', 'bays']));
  }
  return out;
}

/** The posts the captain fills, most wanted first. Running for it, the Bridge's second pair of hands comes first. */
const POSTS_ORDER: readonly (readonly [RoomRole, number])[] = [
  ['bridge', 1],
  ['reactor', 1],
  ['barracks', 2],
  ['point_defense', 1],
  ['bridge', 2],
  ['sensors', 1],
  ['salvage', 1],
  ['medbay', 1],
  ['barracks', 3],
  ['point_defense', 2],
  ['salvage', 2],
];

const hazardNeed = (r: RoomState): number =>
  r.boarders > 0 ? 4 : r.fire > 0 ? 3 : r.breach > 0 ? 2 : 0;

function crewOrders(s: ShipBattleState): Order[] {
  const out: Order[] = [];
  /** Where everyone is bound, as the orders being written will leave it. */
  const bound = new Map(s.crew.map((p) => [p.id, p.roomId]));
  const fit = s.crew.filter((p) => !p.down);
  const inRoom = (id: string): PersonState[] => fit.filter((p) => bound.get(p.id) === id);
  const send = (p: PersonState, room: RoomState): void => {
    if (bound.get(p.id) === room.id) return;
    bound.set(p.id, room.id);
    out.push({ type: 'move', personId: p.id, roomId: room.id });
  };
  const nearest = (room: RoomState, pool: PersonState[]): PersonState | undefined =>
    [...pool].sort((a, b) => walkTicks(a, room) - walkTicks(b, room) || (a.id < b.id ? -1 : 1))[0];

  // Open to space only where there is a fire and nobody standing.
  for (const r of s.rooms) {
    const here = inRoom(r.id).length;
    const open = r.fire > 250 && here === 0 && r.role !== 'bridge';
    if (r.venting !== open) out.push({ type: 'vent', roomId: r.id, open });
  }

  const medbay = s.rooms.find((r) => r.role === 'medbay' && r.integrity > 0 && !hazardNeed(r));
  if (medbay) {
    for (const p of fit) {
      if (p.health < 350 && bound.get(p.id) !== medbay.id) send(p, medbay);
    }
  }
  const resting = (p: PersonState): boolean =>
    medbay !== undefined && bound.get(p.id) === medbay.id && p.health < 700;

  const order = enemyDef(s).survive ? [['bridge', 2] as const, ...POSTS_ORDER] : POSTS_ORDER;
  const posts = new Map<string, number>();
  for (const [role, n] of order) {
    for (const r of s.rooms) {
      if (r.role !== role || r.integrity <= 0) continue;
      posts.set(r.id, Math.max(posts.get(r.id) ?? 0, Math.min(n, postsOf(r))));
    }
  }
  /** Who can be taken from where they are: not needed at a post or a hazard there. */
  const free = (): PersonState[] => {
    const out2: PersonState[] = [];
    for (const r of s.rooms) {
      const keep = Math.max(
        hazardNeed(r),
        posts.get(r.id) ?? 0,
        r.integrity < 1000 && !r.venting ? 1 : 0,
      );
      out2.push(
        ...inRoom(r.id)
          .filter((p) => !resting(p))
          .sort((a, b) => Number(b.soldier) - Number(a.soldier) || (a.id < b.id ? -1 : 1))
          .slice(keep),
      );
    }
    return out2;
  };

  // Hazards first, the worst rooms first.
  const burning = s.rooms
    .filter((r) => hazardNeed(r) > 0 && !r.venting)
    .sort(
      (a, b) =>
        Number(b.role === 'reactor' || b.role === 'bridge') -
          Number(a.role === 'reactor' || a.role === 'bridge') || b.boarders - a.boarders,
    );
  for (const r of burning) {
    while (inRoom(r.id).length < hazardNeed(r)) {
      let pool = free().filter((p) => p.health > 300 && hazardNeed(roomById(s, bound.get(p.id) as string) as RoomState) === 0); // prettier-ignore
      // Nobody to spare: take someone off a post.
      if (pool.length === 0)
        pool = fit.filter((p) => {
          const own = roomById(s, bound.get(p.id) as string);
          return own !== undefined && own.id !== r.id && hazardNeed(own) === 0 && p.health > 300;
        });
      const p = nearest(r, pool);
      if (!p) break;
      const before = out.length;
      send(p, r);
      if (out.length === before) break;
    }
  }
  // Fill the posts.
  for (const [role, n] of order) {
    for (const r of s.rooms) {
      if (r.role !== role || r.integrity <= 0 || hazardNeed(r) > 0) continue;
      if (inRoom(r.id).length >= Math.min(n, postsOf(r))) continue;
      const pool = free().filter((p) => {
        const own = roomById(s, bound.get(p.id) as string);
        return own !== undefined && own.id !== r.id && hazardNeed(own) === 0;
      });
      const soldiers = role === 'barracks' ? pool.filter((p) => p.soldier) : [];
      const p = nearest(r, soldiers.length > 0 ? soldiers : pool);
      if (p) send(p, r);
    }
  }
  // Mend what is hurt, the working rooms first.
  for (const r of [...s.rooms].sort(
    (a, b) => Number(a.role === 'shelter') - Number(b.role === 'shelter'),
  )) {
    if (r.integrity >= 900 || hazardNeed(r) > 0) continue;
    if (inRoom(r.id).length >= 2) continue;
    const p = nearest(
      r,
      free().filter(
        (x) =>
          roomById(s, bound.get(x.id) as string)?.role === 'shelter' && bound.get(x.id) !== r.id,
      ),
    );
    if (p) send(p, r);
  }
  return out;
}

/** What the captain would order now. */
export function captainOrders(s: ShipBattleState, style: CaptainStyle = PLAIN_CAPTAIN): Order[] {
  if (s.result !== null) return [];
  const wing: Order[] =
    s.wingAboard > 0 && s.wingAt === null && s.tick >= (style.wingFrom ?? 0)
      ? [{ type: 'wing' }]
      : [];
  return [
    ...wing,
    ...(style.power ? powerOrders(s, style.hunt === true) : []),
    ...aimOrders(s),
    ...(style.crew ? crewOrders(s) : []),
  ];
}

/** Give the captain's orders for this tick; returns those given, with their tick, for the log. */
export function captainTurn(
  s: ShipBattleState,
  style: CaptainStyle = PLAIN_CAPTAIN,
): LoggedOrder[] {
  const given: LoggedOrder[] = [];
  for (const order of captainOrders(s, style)) {
    if (given.length >= (style.most ?? Infinity)) break;
    if (orderError(s, order) === null && !('error' in giveOrder(s, order)))
      given.push([s.tick, order]);
  }
  return given;
}

/** A whole battle under the captain: Auto's resolution, with the log a replay accepts. */
export function autoShipBattle(
  setup: ShipBattleSetup,
  seed: number,
  style: CaptainStyle = PLAIN_CAPTAIN,
): { state: ShipBattleState; log: LoggedOrder[] } {
  const state = createShipBattle(setup, seed);
  const log: LoggedOrder[] = [];
  while (state.result === null) {
    // A log has a limit: a captain near it leaves the ship as it is.
    if (state.tick % (style.every ?? CAPTAIN_EVERY) === 0 && log.length < MAX_ORDERS - 100)
      log.push(...captainTurn(state, style));
    stepShipBattle(state);
  }
  return { state, log };
}
