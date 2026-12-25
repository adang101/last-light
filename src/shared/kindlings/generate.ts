/**
 * Generating the lost wing (bible: "The Kindlings: the lost wing"). Everything about a Kindling's fall is decided here,
 * from the campaign seed, when the Eden ambush happens (`beginStory`): its place, fate, headcounts, named officers,
 * load and escape pods. Nothing the player does later changes it. Pure and deterministic; it never touches
 * `state.rngState`.
 *
 * Hexes are placed by `placeKindlings`, which can be run again later: a region that is not on the board yet (Silverrun,
 * the Glass Flats, the Shardspine) leaves its wrecks with no hex until its hexes exist (M4f).
 */
import {
  CREW_PER_KINDLING,
  EMBER_CLUSTERS,
  EMBER_PEOPLE_PER_POD,
  EMBER_POD_DISTANCE,
  EMBER_PODS_PER_CLUSTER,
  FIX_OFFSET,
  FLIGHT_RATING,
  LOAD_SHARES,
  LOST_BY_PLACE,
  MIN_LANDFALL_DISTANCE,
  MIN_OFFICERS_ALIVE,
  MIN_WRECK_SPACING,
  OFFICERS_PER_KINDLING,
  OFFICER_SKILL,
  OFFICER_SURVIVES_PERCENT,
  PILOT_SURVIVES_PERCENT,
  PLACEMENT_TRIES,
  POD_CLUSTERS,
  POD_CLUSTER_PEOPLE,
  POD_LOADS,
  POD_LOAD_ONE_IN,
  POD_PERCENT,
  POD_RADIUS,
  POD_SPECIALISTS,
  POD_SPECIALIST_ONE_IN,
  ROLES,
  SURVIVOR_PERCENT,
  TAKEN_BY_PLACE,
  TAKEN_PERCENT,
} from '../../data/kindlings/balance';
import {
  HEARD_FROM_START,
  RECIPE,
  STORY_TAKEN,
  STORY_WRECKS,
  WING_SIZE,
  kindlingId,
} from '../../data/kindlings/wing';
import { SKILL_MAX } from '../../data/colony/balance';
import { generateColonists } from '../colony/colonists';
import type {
  EdenHex,
  EdenState,
  Kindling,
  KindlingFate,
  KindlingLoad,
  KindlingOfficer,
  KindlingPlace,
  KindlingsState,
  PodCluster,
  PodPerson,
  PodSpecialist,
  SkillId,
} from '../colony/types';
import { hexDistance, hexKey, parseHexKey, range } from '../eden/hex';
import { heldKeys } from '../eden/rules';
import type { Axial } from '../eden/hex';
import { Rng, seedFromString } from '../rng';
import { locateRevealed } from './states';

type EdenMap = Pick<EdenState, 'hexes' | 'landing'>;

/** The place (and so the region recipe) of each number: the story's fixed ones, then the rest shuffled into the gaps. */
function placesOf(rng: Rng): Map<number, KindlingPlace> {
  const fixed = new Set(RECIPE.flatMap((r) => r.fixed));
  const pool = rng.shuffle(
    Array.from({ length: WING_SIZE }, (_, i) => i + 1).filter((n) => !fixed.has(n)),
  );
  const out = new Map<number, KindlingPlace>();
  for (const r of RECIPE) {
    for (const n of r.fixed) out.set(n, r.place);
    for (let i = r.fixed.length; i < r.count; i++) out.set(pool.shift() as number, r.place);
  }
  return out;
}

/** Fates: exactly the recipe's Lost and Taken crews; the story's K-03, K-07, K-12 and K-16 are never Lost. */
function fatesOf(rng: Rng, places: ReadonlyMap<number, KindlingPlace>): Map<number, KindlingFate> {
  const fate = new Map<number, KindlingFate>();
  for (const [n, place] of places) fate.set(n, place === 'aboard' ? 'aboard' : 'survived');
  fate.set(STORY_TAKEN, 'taken');
  for (const place of Object.keys(LOST_BY_PLACE) as KindlingPlace[]) {
    const nos = [...places].filter(([, p]) => p === place).map(([n]) => n);
    const free = (n: number): boolean =>
      STORY_WRECKS[n] === undefined && fate.get(n) === 'survived';
    const lost = rng.shuffle(nos.filter(free)).slice(0, LOST_BY_PLACE[place] ?? 0);
    for (const n of lost) fate.set(n, 'lost');
    const takenHere = nos.filter((n) => fate.get(n) === 'taken').length;
    const more = (TAKEN_BY_PLACE[place] ?? 0) - takenHere;
    for (const n of rng.shuffle(nos.filter(free)).slice(0, Math.max(0, more))) fate.set(n, 'taken');
  }
  return fate;
}

const between = (rng: Rng, [lo, hi]: readonly [number, number]): number => rng.int(lo, hi);

/** A person made for a role: the roller's colonist with the post's skill raised to its range. */
function personOf(base: {
  givenKey: string;
  familyKey: string;
  age: number;
  traits: readonly string[];
  skills: Readonly<Record<SkillId, number>>;
}): PodPerson {
  return {
    givenKey: base.givenKey,
    familyKey: base.familyKey,
    age: base.age,
    traits: [...base.traits],
    skills: { ...base.skills },
  };
}

function officersOf(
  rng: Rng,
  people: readonly PodPerson[],
  no: number,
  fate: KindlingFate,
): KindlingOfficer[] {
  const pilotRating = STORY_WRECKS[no]?.pilotRating;
  const alive = ROLES.map((role) => {
    if (fate === 'lost') return false;
    if (fate === 'aboard' || fate === 'taken') return true;
    return rng.chance(role === 'pilot' ? PILOT_SURVIVES_PERCENT : OFFICER_SURVIVES_PERCENT);
  });
  if (fate === 'survived') {
    while (alive.filter(Boolean).length < MIN_OFFICERS_ALIVE) {
      const dead = alive.map((a, i) => (a ? -1 : i)).filter((i) => i >= 0);
      alive[rng.pick(dead)] = true;
    }
  }
  return ROLES.map((role, i) => {
    const person = personOf(people[(no - 1) * OFFICERS_PER_KINDLING + i] as PodPerson);
    const post = OFFICER_SKILL[role];
    person.skills[post.skill] = Math.min(SKILL_MAX, between(rng, post.range));
    const officer: KindlingOfficer = { ...person, role, alive: alive[i] as boolean };
    if (role === 'pilot') officer.rating = pilotRating ?? between(rng, FLIGHT_RATING);
    return officer;
  });
}

function loadOf(rng: Rng): KindlingLoad {
  let roll = rng.int(1, 100);
  for (const [load, share] of LOAD_SHARES) {
    if (roll <= share) return load;
    roll -= share;
  }
  return LOAD_SHARES[0]![0];
}

/** A named specialist of a pod cluster: a Medic, an Engineer or a Marine with a class. */
function specialistOf(rng: Rng): NonNullable<PodCluster['specialist']> {
  const kind: PodSpecialist = rng.pick(POD_SPECIALISTS);
  const base = generateColonists(rng, 1, 1)[0]!;
  const person = personOf(base);
  const skill: SkillId =
    kind === 'medic' ? 'medicine' : kind === 'engineer' ? 'engineering' : 'combat';
  person.skills[skill] = rng.int(7, 9);
  return { kind, person };
}

/** `n` pods' worth of people split across 2 to 4 clusters of 8 to 30. */
function clusterSizes(rng: Rng): number[] {
  const clusters = between(rng, POD_CLUSTERS);
  const [minEach, maxEach] = POD_CLUSTER_PEOPLE;
  const lo = Math.max(Math.ceil((CREW_PER_KINDLING * POD_PERCENT[0]) / 100), minEach * clusters);
  const hi = Math.min(Math.floor((CREW_PER_KINDLING * POD_PERCENT[1]) / 100), maxEach * clusters);
  let left = rng.int(lo, hi) - minEach * clusters;
  const sizes = Array.from({ length: clusters }, () => minEach);
  while (left > 0) {
    const i = rng.int(0, clusters - 1);
    if ((sizes[i] as number) >= maxEach) continue;
    sizes[i] = (sizes[i] as number) + 1;
    left--;
  }
  return sizes;
}

function podsOf(seed: number, id: string): PodCluster[] {
  const rng = new Rng(seedFromString(`${seed}:kindlings:pods:${id}`));
  return clusterSizes(rng).map((people, i) => {
    const cluster: PodCluster = {
      id: `${id}:p${i + 1}`,
      from: id,
      hex: null,
      pods: Math.ceil(people / 10),
      people,
      load: rng.int(1, POD_LOAD_ONE_IN) === 1 ? rng.pick(POD_LOADS) : null,
      found: false,
      home: false,
    };
    if (rng.int(1, POD_SPECIALIST_ONE_IN) === 1) cluster.specialist = specialistOf(rng);
    return cluster;
  });
}

/** The Ember's own twelve pods, in four clusters of three. */
function emberPodsOf(seed: number): PodCluster[] {
  const rng = new Rng(seedFromString(`${seed}:kindlings:pods:ember`));
  return Array.from({ length: EMBER_CLUSTERS }, (_, i) => {
    let people = 0;
    for (let p = 0; p < EMBER_PODS_PER_CLUSTER; p++) people += between(rng, EMBER_PEOPLE_PER_POD);
    const cluster: PodCluster = {
      id: `ember:p${i + 1}`,
      from: 'ember',
      hex: null,
      pods: EMBER_PODS_PER_CLUSTER,
      people,
      load: rng.int(1, POD_LOAD_ONE_IN) === 1 ? rng.pick(POD_LOADS) : null,
      found: false,
      home: false,
    };
    if (rng.int(1, POD_SPECIALIST_ONE_IN) === 1) cluster.specialist = specialistOf(rng);
    return cluster;
  });
}

/**
 * Make the wing for a seed: sixteen Kindlings, their fates, officers, loads and pods, and the Ember's twelve pods.
 * Hexes are placed on `eden` (see `placeKindlings`); `avoid` keeps wrecks off land the player already holds, and a
 * wreck whose hex is already revealed starts Located. `minute` is when the beacons that are heard from the start are.
 */
export function generateKindlings(
  seed: number,
  eden: EdenMap & Pick<EdenState, 'settlements'>,
  minute: number,
): KindlingsState {
  const avoid = heldKeys(eden);
  const rng = new Rng(seedFromString(`${seed}:kindlings:fall`));
  const places = placesOf(rng);
  const fates = fatesOf(rng, places);
  const people = generateColonists(
    new Rng(seedFromString(`${seed}:kindlings:officers`)),
    WING_SIZE * OFFICERS_PER_KINDLING,
    1,
  ).map((c) => personOf(c));
  const wing: Kindling[] = [];
  for (let no = 1; no <= WING_SIZE; no++) {
    const place = places.get(no) as KindlingPlace;
    const fate = fates.get(no) as KindlingFate;
    const id = kindlingId(no);
    const own = new Rng(seedFromString(`${seed}:kindlings:${id}`));
    const officers = officersOf(own, people, no, fate);
    const survivors =
      fate === 'survived'
        ? Math.round((CREW_PER_KINDLING * between(own, SURVIVOR_PERCENT)) / 100)
        : fate === 'taken'
          ? Math.round((CREW_PER_KINDLING * between(own, TAKEN_PERCENT)) / 100)
          : 0;
    const story = STORY_WRECKS[no]?.story;
    wing.push({
      id,
      no,
      place,
      hex: null,
      fate,
      status:
        place === 'aboard' ? 'aboard' : HEARD_FROM_START.includes(place) ? 'heard' : 'missing',
      survivors,
      officers,
      load: loadOf(own),
      pods: place === 'aboard' ? [] : podsOf(seed, id),
      site: null,
      fix: null,
      heardAt: HEARD_FROM_START.includes(place) ? minute : null,
      locatedAt: null,
      doneAt: null,
      box: false,
      home: 0,
      wounded: false,
      ...(story ? { story } : {}),
    });
  }
  const state: KindlingsState = {
    wing,
    emberPods: emberPodsOf(seed),
    asleep: 0,
    wakesUsed: 0,
  };
  placeKindlings(state, seed, eden, avoid);
  const revealed = new Set(eden.hexes.filter((h) => h.revealed).map((h) => hexKey(h.q, h.r)));
  locateRevealed(state, (key) => revealed.has(key), minute);
  return state;
}

// ---- placing -----------------------------------------------------------------------------------------------------

const keyOf = (a: Axial): string => hexKey(a.q, a.r);

/** Legal ground for a wreck or a pod: a hex of the region with no feature (no node, ruin or Aegis site). */
const plain = (h: EdenHex): boolean => h.feature === undefined;

/** The fogged hexes of a list if there are any (a pod is found by looking), else the whole list. */
const fogFirst = (list: EdenHex[]): EdenHex[] => {
  const fogged = list.filter((h) => !h.revealed);
  return fogged.length > 0 ? fogged : list;
};

/**
 * Place every Kindling and pod cluster that has no hex yet, on the regions that exist on the board. A wreck lies on a
 * plain hex of its region at least `MIN_LANDFALL_DISTANCE` from the Landfall hex and `MIN_WRECK_SPACING` from every
 * other wreck, on a fogged hex if there is one and off any land in `avoid`; the story's Hale wreck is the region's
 * nearest. A cluster lies within `POD_RADIUS` of its wreck, and the Ember's within reach of the Landfall hex. Every
 * region and Kindling has its own seeded stream, so placing the Act II regions later changes nothing already placed.
 * `avoid` (default: the land the board's settlements hold) keeps wrecks and pod clusters off held ground. A Taken
 * Kindling's `site` is a Foundry or stronghold of its region, set as soon as the region is on the board.
 */
export function placeKindlings(
  state: KindlingsState,
  seed: number,
  eden: EdenMap & Partial<Pick<EdenState, 'settlements'>>,
  avoid: ReadonlySet<string> = eden.settlements
    ? heldKeys({ settlements: eden.settlements })
    : new Set(),
): void {
  const landing = parseHexKey(eden.landing) ?? { q: 0, r: 0 };
  const wrecks = (): Axial[] =>
    state.wing.flatMap((k) => (k.hex === null ? [] : [parseHexKey(k.hex) as Axial]));
  const regions = new Set(eden.hexes.map((h) => h.region as string));

  for (const place of new Set(state.wing.map((k) => k.place))) {
    if (place === 'aboard' || !regions.has(place)) continue;
    const todo = state.wing.filter((k) => k.place === place && k.hex === null);
    if (todo.length === 0) continue;
    const pool = eden.hexes.filter(
      (h) => h.region === place && plain(h) && hexDistance(h, landing) >= MIN_LANDFALL_DISTANCE,
    );
    const rng = new Rng(seedFromString(`${seed}:kindlings:place:${place}`));
    // The Hale wreck first (it must be the nearest), then by number.
    const order = [...todo].sort(
      (a, b) => Number(b.story === 'hale') - Number(a.story === 'hale') || a.no - b.no,
    );
    const others = wrecks();
    let best: Map<string, Axial> = new Map();
    for (let attempt = 0; attempt < PLACEMENT_TRIES; attempt++) {
      const got = new Map<string, Axial>();
      const taken = [...others];
      let nearest = 0;
      for (const k of order) {
        let cands = pool.filter(
          (h) => !avoid.has(keyOf(h)) && taken.every((t) => hexDistance(t, h) >= MIN_WRECK_SPACING),
        );
        if (k.story === 'hale') {
          const d = Math.min(...cands.map((h) => hexDistance(h, landing)));
          cands = cands.filter((h) => hexDistance(h, landing) === d);
        } else if (nearest > 0) {
          cands = cands.filter((h) => hexDistance(h, landing) >= nearest);
        }
        const fogged = cands.filter((h) => !h.revealed);
        if (fogged.length > 0) cands = fogged;
        if (cands.length === 0) break;
        const at = rng.pick(cands);
        if (k.story === 'hale') nearest = hexDistance(at, landing);
        got.set(k.id, at);
        taken.push(at);
      }
      if (got.size > best.size) best = got;
      if (got.size === order.length) break;
    }
    for (const k of order) {
      const at = best.get(k.id);
      if (at) k.hex = keyOf(at);
    }
  }

  // The fix of a placed wreck: a hex of the board within 1 of it (the wreck's own hex counts).
  const onBoard = new Set(eden.hexes.map((h) => hexKey(h.q, h.r)));
  for (const k of state.wing) {
    if (k.hex === null || k.fix !== null) continue;
    const at = parseHexKey(k.hex) as Axial;
    const near = range(at, FIX_OFFSET).filter((c) => onBoard.has(keyOf(c)));
    k.fix = keyOf(new Rng(seedFromString(`${seed}:kindlings:fix:${k.id}`)).pick(near));
  }

  // The site holding a taken crew: an Aegis Foundry or stronghold of its region (nothing is set while the region has none).
  for (const k of state.wing) {
    if (k.fate !== 'taken' || k.site !== null || !regions.has(k.place)) continue;
    const sites = eden.hexes.filter(
      (h) => h.region === k.place && (h.feature === 'foundry' || h.feature === 'stronghold'),
    );
    if (sites.length === 0) continue;
    // The story's taken crew waits in its region's Foundry, which chapter 7's Sabotage opens.
    const foundries = sites.filter((h) => h.feature === 'foundry');
    const held = k.no === STORY_TAKEN && foundries.length > 0 ? foundries : sites;
    k.site = keyOf(new Rng(seedFromString(`${seed}:kindlings:site:${k.id}`)).pick(held));
  }

  // Pod clusters: near their wreck.
  // A Kindling's clusters keep apart from each other and from every wreck; two crews' clusters may share a hex.
  for (const k of state.wing) {
    if (k.hex === null) continue;
    const used = new Set([...wrecks().map(keyOf), eden.landing]);
    const at = parseHexKey(k.hex) as Axial;
    const rng = new Rng(seedFromString(`${seed}:kindlings:podhex:${k.id}`));
    for (const c of k.pods) {
      if (c.hex !== null) continue;
      const all = eden.hexes.filter((h) => {
        const d = hexDistance(h, at);
        return (
          h.region === k.place &&
          plain(h) &&
          d >= 1 &&
          d <= POD_RADIUS &&
          !used.has(keyOf(h)) &&
          !avoid.has(keyOf(h))
        );
      });
      const cands = fogFirst(all);
      if (cands.length === 0) continue;
      c.hex = keyOf(rng.pick(cands));
      used.add(c.hex);
    }
  }

  // The Ember's twelve pods: two or three hexes from the Landfall hex.
  const rng = new Rng(seedFromString(`${seed}:kindlings:podhex:ember`));
  const [near, far] = EMBER_POD_DISTANCE;
  // Only wrecks and each other are kept apart: an Ember pod may share a hex with a crash cluster.
  const emberUsed = new Set([...wrecks().map(keyOf), eden.landing]);
  for (const c of state.emberPods) {
    if (c.hex !== null) continue;
    const cands = fogFirst(
      eden.hexes.filter((h) => {
        const d = hexDistance(h, landing);
        return (
          plain(h) && d >= near && d <= far && !emberUsed.has(keyOf(h)) && !avoid.has(keyOf(h))
        );
      }),
    );
    if (cands.length === 0) continue;
    c.hex = keyOf(rng.pick(cands));
    emberUsed.add(c.hex);
  }
}
