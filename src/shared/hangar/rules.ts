/**
 * The craft in the hangars (bible: "Two Kindlings, never sixteen"): berths, posts and what each post is worth. Pure.
 */
import {
  BERTHS,
  CARGO_LANTERNS_COUNTED,
  CARGO_PER_LANTERN,
  ESCORT_FLINT,
  ESCORT_FLINTS_COUNTED,
  ESCORT_KINDLING,
  KINDLING_SIGNATURE,
  LANTERN_TRAVEL_FACTOR,
  WATCH_FLINTS_COUNTED,
  WATCH_FLINT_PERCENT,
  WATCH_KINDLING_PERCENT,
} from '../../data/hangar/balance';
import { HANGAR_CAPACITY, SUPPORT_GEAR } from '../../data/ground/balance';
import { gearKey } from '../../data/gear/items';
import type {
  ColonyState,
  CraftKind,
  CraftPost,
  HangarKindling,
  Room,
  SmallCraft,
} from '../colony/types';
import { isWrecked } from '../vault/rooms';

export const isSmallCraft = (item: string): item is 'flint' | 'lantern' =>
  item === 'flint' || item === 'lantern';

/** The posts a kind of craft can take. */
export const postsFor = (kind: CraftKind): readonly CraftPost[] =>
  kind === 'lantern' ? ['cargo', 'squads', 'stood_down'] : ['escort', 'watch', 'stood_down'];

/** A finished, powered Hangar that is neither down nor wrecked. */
const working = (r: Room): boolean =>
  r.type === 'hangar' && r.construction?.kind !== 'build' && !r.down && r.powered && !isWrecked(r);

/** Berths of every working Hangar together. */
export const berthsTotal = (s: Pick<ColonyState, 'rooms'>): number =>
  s.rooms.reduce((n, r) => (working(r) ? n + (HANGAR_CAPACITY[r.tier - 1] as number) : n), 0);

/** A Kindling takes its berths from the day its repair begins, until it is lost. */
export const takesBerths = (k: HangarKindling): boolean =>
  k.status === 'repair' || k.status === 'ready';

/** Berths taken: support units wherever they are, the small craft (those in the queue too) and the Kindlings. */
export function berthsUsed(
  s: Pick<ColonyState, 'ground' | 'military' | 'missions' | 'hangar'>,
): number {
  const support = Object.values(SUPPORT_GEAR);
  let n = s.ground.repair.length;
  for (const gear of support) n += s.military.armory[gearKey(gear, 1)] ?? 0;
  for (const m of s.missions) if (m.supportId !== null) n++;
  for (const j of s.military.queue) {
    if (support.includes(j.item)) n++;
    else if (isSmallCraft(j.item)) n += BERTHS[j.item];
  }
  for (const c of s.hangar.craft) n += BERTHS[c.kind];
  return n + s.hangar.kindlings.filter(takesBerths).length * BERTHS.kindling;
}

/** A small craft fit to fly (not in repair). */
export const craftReady = (c: SmallCraft, now: number): boolean => c.until <= now;
/** The Kindlings (1 or 2) that still lie where the fight over Eden left them: until a repair begins, and never after it. */
export const wrecksLying = (s: Pick<ColonyState, 'hangar'>): number[] =>
  s.hangar.kindlings.filter((k) => k.status === 'wreck').map((k) => k.no);

export const kindlingReady = (k: HangarKindling, now: number): boolean =>
  k.status === 'ready' && k.until <= now;

type Fleet = Pick<ColonyState, 'hangar'>;

/** Small craft of a kind fit to fly and standing on a post. */
export const onPost = (s: Fleet, kind: SmallCraft['kind'], post: CraftPost, now: number) =>
  s.hangar.craft.filter((c) => c.kind === kind && c.post === post && craftReady(c, now));
export const kindlingsOnPost = (s: Fleet, post: CraftPost, now: number) =>
  s.hangar.kindlings.filter((k) => k.post === post && kindlingReady(k, now));

/** The points the escort takes off a run's interception chance (a negative number; 0 with none). */
export const escortPoints = (s: Fleet, now: number): number =>
  0 -
  (kindlingsOnPost(s, 'escort', now).length * ESCORT_KINDLING +
    Math.min(ESCORT_FLINTS_COUNTED, onPost(s, 'flint', 'escort', now).length) * ESCORT_FLINT);

/** Percent chances of the craft on watch, each rolled by itself before Point Defense: Kindlings first. */
export const watchChances = (s: Fleet, now: number): number[] => [
  ...kindlingsOnPost(s, 'watch', now).map(() => WATCH_KINDLING_PERCENT),
  ...onPost(s, 'flint', 'watch', now)
    .slice(0, WATCH_FLINTS_COUNTED)
    .map(() => WATCH_FLINT_PERCENT),
];

/** What the Lanterns on cargo multiply a run's carrying limit by. */
export const cargoFactor = (s: Fleet, now: number): number =>
  1 +
  CARGO_PER_LANTERN * Math.min(CARGO_LANTERNS_COUNTED, onPost(s, 'lantern', 'cargo', now).length);

export const lanternTravelFactor = (s: Fleet, now: number): number =>
  onPost(s, 'lantern', 'squads', now).length > 0 ? LANTERN_TRAVEL_FACTOR : 1;

/** Signature of the Kindlings flying (the small craft add none). */
export const kindlingSignature = (s: Fleet, now: number): number =>
  (kindlingsOnPost(s, 'escort', now).length + kindlingsOnPost(s, 'watch', now).length) *
  KINDLING_SIGNATURE;

/** Is this colonist the pilot of a Kindling in repair or flying? */
export const fliesKindling = (s: Fleet, colonistId: string): boolean =>
  s.hangar.kindlings.some((k) => k.pilot === colonistId);

/** A support unit by the name a mission calls it (`SUPPORT_GEAR`). */
export type HangarUnitKind = 'drone' | 'turret_kit' | 'mule' | 'bulldog';

export interface HangarBayCraft {
  /** What to draw: a craft, or a support unit. */
  kind: CraftKind | HangarUnitKind;
  /** The craft's id, `k1` / `k2`, or the unit's kind and a count (`mule-1`). */
  id: string;
  /** K-01 or K-02; null for everything else. */
  no: number | null;
  state: 'ready' | 'repair';
}
export interface HangarBay {
  /** The Hangar's number, from 1, in build order. */
  number: number;
  roomId: string;
  craft: HangarBayCraft[];
}

/**
 * Everything that stands aboard in each Hangar, for the pictures: Hangars in build order, and each thing in the first
 * with berths left for it. The Kindlings are placed first, then the Lanterns, then the Flints, then the support units
 * (those in the armory, and those in repair). Units out with a squad and jobs still in the queue are not aboard.
 *
 * The overflow case: what no single Hangar has room for stands in the last. That happens when a Hangar is lost or
 * demolished, or when the free berths are split (a second Kindling over Hangars of 6 and 2).
 */
export function hangarBays(
  s: Pick<ColonyState, 'rooms' | 'hangar' | 'minute' | 'military' | 'ground'>,
): HangarBay[] {
  const rooms = s.rooms
    .filter((r) => r.type === 'hangar' && r.construction?.kind !== 'build')
    .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  const bays = rooms.map((r, i) => ({
    number: i + 1,
    roomId: r.id,
    craft: [] as HangarBayCraft[],
  }));
  if (bays.length === 0) return bays;
  const free = rooms.map((r) => HANGAR_CAPACITY[r.tier - 1] as number);
  const place = (c: HangarBayCraft): void => {
    const size = isCraft(c.kind) ? BERTHS[c.kind] : 1;
    let at = free.findIndex((f) => f >= size);
    if (at < 0) at = bays.length - 1;
    free[at]! -= size;
    bays[at]!.craft.push(c);
  };
  for (const k of s.hangar.kindlings.filter(takesBerths)) {
    const state = kindlingReady(k, s.minute) ? 'ready' : 'repair';
    place({ kind: 'kindling', id: `k${k.no}`, no: k.no, state });
  }
  for (const kind of ['lantern', 'flint'] as const) {
    for (const c of s.hangar.craft.filter((x) => x.kind === kind)) {
      place({ kind, id: c.id, no: null, state: craftReady(c, s.minute) ? 'ready' : 'repair' });
    }
  }
  for (const [kind, gear] of Object.entries(SUPPORT_GEAR) as [HangarUnitKind, string][]) {
    let n = 0;
    const unit = (state: 'ready' | 'repair'): void =>
      place({ kind, id: `${kind}-${++n}`, no: null, state });
    for (let i = 0; i < (s.military.armory[gearKey(gear, 1)] ?? 0); i++) unit('ready');
    for (const r of s.ground.repair) if (r.item === gear) unit('repair');
  }
  return bays;
}

const isCraft = (kind: CraftKind | HangarUnitKind): kind is CraftKind => kind in BERTHS;
