/** Colony save versions. v1 is the first format, v2 adds Eden, v3 the territory board, v4 soldiers and missions, v5 research, salvage and the trust meter, v6 the military state (armory, crafting, presets), v7 regions, the Memorial Wall and ship defense, v8 the lost wing (Kindlings), v9 the Signal (Detection from Act II), v10 the ground war, v11 the Act II regions, v12 Act II's story, v13 calls, v14 the new opening, v15 the 24 by 7 ship, v16 the craft in the hangars, v17 Hangars 4 long by 2 decks; add a step here whenever COLONY_VERSION goes up. */
import { newHangar } from '../hangar/state';
import {
  COLONY_VERSION,
  EDEN_ACT_TWO_ROOMS,
  GROUND_WAR_ROOMS,
  MAX_LAYERS,
} from '../../data/colony/balance';
import {
  FORWARD_SECTIONS,
  GUN_BARREL,
  HANGAR_COLUMNS,
  LIFT_BEFORE_COLUMN,
  SHIP_COLUMNS,
  SHIP_DECKS,
  type CellBlock,
} from '../../data/colony/shipGrid';
import { decksOf, placeRefusal, rectsOverlap, roomRect } from './grid';
import { paidFor } from './actions';
import { CREWED_IMPROVEMENTS } from '../../data/eden/improvements';
import { growBoard } from '../eden/regions';
import { generateEden } from '../eden/generate';
import { hexDistance, hexKey, range } from '../eden/hex';
import { newAegis } from '../aegis/schedule';
import { TRUST_PER_OLD_POINT, TRUST_START } from '../../data/campaign/trust';
import { ACT_TWO_FIRST_CHAPTER, openActTwoStory } from '../campaign/actTwo';
import { newCampaign } from '../campaign/state';
import { clampTrust, newTrust } from '../campaign/trust';
import { GRACE_MINUTES, SIGNAL_FROM_ACT } from '../../data/signal/balance';
import { newSignal } from '../signal/state';
import { cleanRuns, newGround } from '../ground/state';
import type { GroundState } from './types';
import { newResearch } from '../research/state';
import { newMilitary } from '../soldiers/state';
import { START_REGION, vigilRegion } from '../../data/eden/regions';
import { newVault } from '../vault/state';
import { generateKindlings } from '../kindlings/generate';
import { emptyKindlings } from '../kindlings/state';
import { officersAboard } from '../kindlings/recover';
import { hearDueKindlings } from '../kindlings/states';
import type { Colonist, ColonyState, EdenState, KindlingsState, Room } from './types';

/** `MIGRATIONS[n]` upgrades a version-n save to version n + 1. */
export type Migration = (save: Record<string, unknown>) => Record<string, unknown>;
/**
 * The old steps (M4j) to the new: the trials' rooms are the slip at the same stage; the fleet exercise and live fire are
 * the slip's end (the news); the Fall is the escape; the ambush is over Eden, or the lances if they have struck. The
 * engagements' own fires are put out.
 */
function newOpening(save: Record<string, unknown>): Record<string, unknown> {
  const campaign = save.campaign as Record<string, unknown> | undefined;
  const old = campaign?.opening as
    { step?: string; stage?: number; t?: number; engagement?: { last?: boolean } } | undefined;
  if (!campaign || !old) return save;
  const t = Number(old.t) || 0;
  let step = 'slip';
  let stage = 3;
  if (old.step === 'rooms') stage = Math.max(0, Math.min(3, Number(old.stage) || 0));
  else if (old.step === 'fall') step = 'escape';
  else if (old.step === 'ambush') step = old.engagement?.last ? 'lances' : 'eden';
  const vault = save.vault as
    | { incidents?: { source?: string; roomId?: string }[]; responders?: { roomId?: string }[] }
    | undefined;
  const fire = step === 'slip' && stage === 2;
  const gone = (i: { source?: string }): boolean =>
    i.source === 'engagement' || (i.source === 'drill' && !fire);
  const cleared = new Set((vault?.incidents ?? []).filter(gone).map((i) => i.roomId));
  return {
    ...save,
    campaign: { ...campaign, opening: { step, stage, t } },
    ...(vault
      ? {
          vault: {
            ...vault,
            incidents: (vault.incidents ?? []).filter((i) => !gone(i)),
            responders: (vault.responders ?? []).filter((r) => !cleared.has(r.roomId)),
          },
        }
      : {}),
  };
}

export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  /** v1 -> v2 (M3b1): add Eden (generated from the seed, its shuttle scheduled from the save's minute) and `settlementId`. */
  1: (save) => {
    const seed = typeof save.seed === 'number' ? save.seed : 0;
    const minute = typeof save.minute === 'number' ? save.minute : 0;
    const colonists = Array.isArray(save.colonists) ? save.colonists : [];
    return {
      ...save,
      colonists: colonists.map((c: Record<string, unknown>) => ({ ...c, settlementId: null })),
      eden: generateEden(seed, minute),
    };
  },
  /**
   * v2 -> v3 (M3b3): borders and worked hexes become held land. Every hex a settlement's old border covered (its
   * own, by the old rule: the nearest border, ties to the older) is held, and so is every hex it worked, except
   * Aegis sites, which are held only once captured; no colonist or stockpile is lost. The crew priority starts at the default.
   */
  2: (save) => {
    const eden = (save.eden ?? {}) as Record<string, unknown>;
    const settlements = (Array.isArray(eden.settlements) ? eden.settlements : []) as Record<
      string,
      unknown
    >[];
    const radiusOf = (s: Record<string, unknown>): number =>
      typeof s.radius === 'number' && s.radius >= 1 ? s.radius : 1;
    const num = (v: unknown): number => (typeof v === 'number' ? v : 0);
    const owner = (q: number, r: number): number => {
      let best = -1;
      let bestDistance = Infinity;
      settlements.forEach((s, i) => {
        const d = hexDistance({ q: num(s.q), r: num(s.r) }, { q, r });
        if (d <= radiusOf(s) && d < bestDistance) {
          best = i;
          bestDistance = d;
        }
      });
      return best;
    };
    const mapHexes = (Array.isArray(eden.hexes) ? eden.hexes : []) as {
      q: number;
      r: number;
      feature?: string;
    }[];
    const known = new Set(mapHexes.map((h) => hexKey(h.q, h.r)));
    // Aegis sites are held only once captured, and nothing was captured in v2: ruins and plain ground only.
    const sites = new Set(
      mapHexes
        .filter((h) => h.feature !== undefined && h.feature !== 'ruin')
        .map((h) => hexKey(h.q, h.r)),
    );
    const taken = new Set<string>();
    const migrated = settlements.map((s, i) => {
      const centre = { q: num(s.q), r: num(s.r) };
      const held: string[] = [];
      const own = hexKey(centre.q, centre.r);
      const take = (key: string): void => {
        if (
          taken.has(key) ||
          (key !== own && sites.has(key)) ||
          (known.size > 0 && !known.has(key))
        )
          return;
        taken.add(key);
        held.push(key);
      };
      take(hexKey(centre.q, centre.r)); // the centre, then ring by ring (nearest first)
      for (const c of range(centre, radiusOf(s))) {
        if (owner(c.q, c.r) === i) take(hexKey(c.q, c.r));
      }
      for (const key of Array.isArray(s.worked) ? (s.worked as string[]) : []) take(key);
      const rest = { ...s };
      delete rest.radius;
      delete rest.worked;
      return { ...rest, held, crewOrder: [...CREWED_IMPROVEMENTS] };
    });
    return { ...save, eden: { ...eden, settlements: migrated } };
  },
  /** v3 -> v4 (M3c): no squads in the field and no scouting yet; colonists are not soldiers until they enlist. */
  3: (save) => ({ ...save, missions: [], intel: {} }),
  /**
   * v4 -> v5 (M4a): Precursor salvage joins the stores (none yet), nothing is researched, and officer trust becomes a
   * 0 to 100 meter: 50 plus 5 for each point of the old counter, kept between 0 and 100 (an officer who never had a
   * counter starts at 50). Stock, rooms and everything else are kept as they are; a room's tier is unchanged.
   */
  4: (save) => {
    const resources = (
      save.resources && typeof save.resources === 'object' ? save.resources : {}
    ) as Record<string, unknown>;
    const out: Record<string, unknown> = {
      ...save,
      resources: {
        ...resources,
        salvage: typeof resources.salvage === 'number' ? resources.salvage : 0,
      },
      research: newResearch(),
    };
    if (save.campaign && typeof save.campaign === 'object') {
      const campaign = save.campaign as Record<string, unknown>;
      const old = (
        campaign.trust && typeof campaign.trust === 'object' ? campaign.trust : {}
      ) as Record<string, unknown>;
      const trust: Record<string, number> = newTrust();
      for (const [who, n] of Object.entries(old)) {
        if (typeof n === 'number' && Number.isFinite(n)) {
          trust[who] = clampTrust(TRUST_START + TRUST_PER_OLD_POINT * n);
        }
      }
      out.campaign = { ...campaign, trust };
    }
    return out;
  },
  /** v5 -> v6 (M4b): an empty armory, no crafting, no presets, and the Shuttle Bay and Cryo Bay at tier 1. */
  5: (save) => ({ ...save, military: newMilitary() }),
  /**
   * v6 -> v7 (M4c): every Eden hex and every Vigil names a region (Ashfall Canyon for the hexes, `v1` over Ashfall and
   * `v2` over Silverrun), the vault gets the Memorial Wall, Covering fire, arming and Pressure doors (all empty), and a
   * colony already past chapter 4 has Point Defense unlocked. Nothing is lost.
   */
  6: (save) => {
    const eden = (save.eden ?? {}) as Record<string, unknown>;
    const hexes = (Array.isArray(eden.hexes) ? eden.hexes : []) as Record<string, unknown>[];
    const vault = (save.vault && typeof save.vault === 'object' ? save.vault : {}) as Record<
      string,
      unknown
    >;
    const vigils = (Array.isArray(vault.vigils) ? vault.vigils : []) as Record<string, unknown>[];
    const fresh = newVault() as unknown as Record<string, unknown>;
    const out: Record<string, unknown> = {
      ...save,
      eden: {
        ...eden,
        hexes: hexes.map((h) => ({ region: START_REGION, ...h })),
      },
    };
    if (save.vault && typeof save.vault === 'object') {
      out.vault = {
        ...fresh,
        ...vault,
        vigils: vigils.map((v) => ({
          ...v,
          region: typeof v.region === 'string' ? v.region : vigilRegion(String(v.id)),
        })),
      };
    }
    return out;
  },
  /**
   * v7 -> v8 (M4j): the lost wing and the shuttle's pilot slot. A story colony gets its Kindlings from its seed, as if
   * the ambush had just happened: Ashfall's on fogged hexes away from held land (Located if their hex is already
   * revealed), K-03 Recovered if Hale has joined; the regions that are not on the board yet leave their wrecks with no
   * hex. A sandbox colony (and a colony that has not begun) gets none. Nothing is lost.
   */
  7: (save) => {
    const eden = (save.eden ?? {}) as Record<string, unknown>;
    const shuttle = (eden.shuttle ?? {}) as Record<string, unknown>;
    const campaign = save.campaign as Record<string, unknown> | undefined;
    const out: Record<string, unknown> = {
      ...save,
      eden: { ...eden, shuttle: { pilot: null, ...shuttle } },
      kindlings: emptyKindlings(),
    };
    if (!campaign || campaign.mode !== 'story') return out;
    const seed = typeof save.seed === 'number' ? save.seed : 0;
    const minute = typeof save.minute === 'number' ? save.minute : 0;
    const wing = generateKindlings(seed, eden as unknown as EdenState, minute);
    const flags = Array.isArray(campaign.flags) ? (campaign.flags as string[]) : [];
    const hale = wing.wing.find((k) => k.story === 'hale');
    if (hale && flags.includes('hale_joined')) {
      // K-03's crew came home with Hale: its living officers are aboard too, as a recovery would have brought them.
      const colonists = Array.isArray(save.colonists) ? [...(save.colonists as Colonist[])] : [];
      markHome(wing, hale, minute);
      officersAboard({ colonists }, hale, 0, minute);
      out.colonists = colonists;
    }
    // A colony already past a region's chapter hears its beacons now (Silverrun's and the Glass Flats' from Act II).
    hearDueKindlings(
      { kindlings: wing, campaign: campaign as unknown as ColonyState['campaign'] },
      minute,
    );
    out.kindlings = wing;
    return out;
  },
  8: (save) => {
    // v8 -> v9 (M4d): the Signal. A colony in Act I gets nothing (everything is hidden and inert there). A colony already in
    // Act II or later gets its Signal now, with Detection at 0, and the Dampener Core unlocked. The act is the Aegis's (the one
    // `signalOn` reads, so the Signal and the Core's unlock agree). The grace day runs from the minute Act II began when the
    // save still knows it (the story waits at Act II's first chapter, whose start it is), else it counts as served.
    const campaign = (save.campaign ?? {}) as Record<string, unknown>;
    const aegis = (save.aegis ?? {}) as Record<string, unknown>;
    const act = typeof aegis.act === 'number' ? aegis.act : 1;
    if (act < SIGNAL_FROM_ACT) return { ...save };
    const minute = typeof save.minute === 'number' ? save.minute : 0;
    const began = campaign.chapterStartedAt;
    const known =
      campaign.act === SIGNAL_FROM_ACT &&
      campaign.chapter === ACT_TWO_FIRST_CHAPTER &&
      typeof began === 'number' &&
      began <= minute;
    const since = known ? began : minute - GRACE_MINUTES;
    const vault = (save.vault ?? {}) as Record<string, unknown>;
    const have = Array.isArray(vault.unlocks) ? (vault.unlocks as string[]) : [];
    return {
      ...save,
      signal: newSignal(since),
      vault: {
        ...vault,
        unlocks: have.includes('dampener_core') ? have : [...have, 'dampener_core'],
      },
    };
  },
  9: (save) => {
    // v9 -> v10 (M4e): the ground war. Every colony gets its `ground` state (no Charge, no drops, nothing in repair);
    // a colony already in Act II or later has the Drop Bay, Weapons Deck and Hangar open for building, as Act II's
    // start opens them. Nothing else changes: missions carry no modifiers or events, soldiers are no Cinders.
    const aegis = (save.aegis ?? {}) as Record<string, unknown>;
    const act = typeof aegis.act === 'number' ? aegis.act : 1;
    const out: Record<string, unknown> = { ...save, ground: newGround() };
    if (act >= SIGNAL_FROM_ACT) {
      const vault = (save.vault ?? {}) as Record<string, unknown>;
      const have = Array.isArray(vault.unlocks) ? (vault.unlocks as string[]) : [];
      out.vault = {
        ...vault,
        unlocks: [...have, ...GROUND_WAR_ROOMS.filter((g) => !have.includes(g))],
      };
    }
    return out;
  },
  10: (save) => {
    // v10 -> v11 (M4f): Eden grows. A colony in Act II or later gets the new regions (added to its board; nothing on it
    // changes), its Act II wrecks and pods placed on them (a wreck that already has a hex, a recovered one and a freed
    // crew are left as they are), and Act II's two rooms. An Act I colony or a sandbox gets the board when Act II begins.
    const aegis = (save.aegis ?? {}) as Record<string, unknown>;
    const act = typeof aegis.act === 'number' ? aegis.act : 1;
    if (act < SIGNAL_FROM_ACT) return { ...save };
    const vault = (save.vault ?? {}) as Record<string, unknown>;
    const have = Array.isArray(vault.unlocks) ? (vault.unlocks as string[]) : [];
    const eden = structuredClone(save.eden) as EdenState;
    const kindlings = structuredClone(save.kindlings ?? emptyKindlings()) as KindlingsState;
    const seed = typeof save.seed === 'number' ? save.seed : 0;
    const minute = typeof save.minute === 'number' ? save.minute : 0;
    growBoard({ seed, eden, kindlings });
    const campaign = save.campaign as ColonyState['campaign'] | undefined;
    if (campaign) hearDueKindlings({ kindlings, campaign }, minute);
    return {
      ...save,
      eden,
      kindlings,
      vault: {
        ...vault,
        unlocks: [...have, ...EDEN_ACT_TWO_ROOMS.filter((g) => !have.includes(g))],
      },
    };
  },
  11: (save) => {
    // v11 -> v12 (M4g): Act II gets its story. A story colony already standing in Act II (it waited at chapter 5 with
    // nothing to do) gets the story's sites and opens chapter 5 now; whatever it has already done counts at once.
    // Everything else is as it was: an Act I colony begins Act II by `beginActTwo`, and a sandbox has no story.
    const campaign = save.campaign as ColonyState['campaign'] | undefined;
    const aegis = (save.aegis ?? {}) as Record<string, unknown>;
    const act = typeof aegis.act === 'number' ? aegis.act : 1;
    if (!campaign || campaign.mode !== 'story' || act < SIGNAL_FROM_ACT || campaign.act2) {
      return { ...save };
    }
    const s = structuredClone(save) as unknown as ColonyState;
    s.campaign.act = 2;
    openActTwoStory(s, s.minute, []);
    // The board stays as saved: the story lifts the fog off its sites on its first minute, like any chapter's.
    return { ...(s as unknown as Record<string, unknown>), eden: structuredClone(save.eden) };
  },
  // v12 -> v13 (M4k): Calls from Eden. Nothing to add: the calls' state is made the first minute a story colony can
  // be called (at whatever chapter or act), and a sandbox colony never has it.
  12: (save) => ({ ...save }),
  // v13 -> v14 (M4k): the new opening. A save in an old step moves to the nearest new one; others are untouched.
  13: (save) => newOpening(save),
  // v14 -> v15 (slice K7): the 24 by 7 ship. Rooms stay where they are; the Hangar, now tall, moves forward.
  14: (save) => wideShip(save),
  // v15 -> v16 (slice K8): the craft in the hangars. No small craft yet; K-01 and K-02 lie wrecked.
  15: (save) => ({ ...save, hangar: newHangar() }),
  // v16 -> v17: a Hangar is 4 long by 2 decks, no longer 2 by 3.
  16: (save) => longHangars(save),
};

type SavedRoom = Pick<Room, 'id' | 'type' | 'layer' | 'x' | 'cells'>;

/** The Hangar as v15 and v16 had it: 2 columns by 3 decks. Frozen here, whatever the catalog says now. */
const TALL_COLUMNS = 2;
const TALL_DECKS = 3;
/** A saved room's cells as v15 and v16 had them. */
const tallRect = (r: SavedRoom): CellBlock =>
  r.type === 'hangar' ? { x: r.x, deck: r.layer, cols: r.cells, decks: TALL_DECKS } : roomRect(r);

/** Every place a Hangar can take in the forward half, in the order they are filled (section by section). */
function hangarBerths(): { section: number; layer: number; x: number }[] {
  return FORWARD_SECTIONS.flatMap((f, section) => {
    const out: { section: number; layer: number; x: number }[] = [];
    // Columns 13 and 14 first in the middle sections: clear of the breech at both ends of the ship's gun.
    const first = f.x < GUN_BARREL.x ? GUN_BARREL.x : f.x;
    for (let x = first; x + TALL_COLUMNS <= f.x + f.cols; x += TALL_COLUMNS) {
      const at = { x, deck: f.deck, cols: TALL_COLUMNS, decks: TALL_DECKS };
      if (placeRefusal({ layersOpen: MAX_LAYERS, sectionsOpen: section + 1 }, at) === null) {
        out.push({ section, layer: f.deck, x });
      }
    }
    return out;
  });
}

/**
 * A Hangar was one deck high. Each moves to the forward half at its new size, keeping everything about it (its
 * construction, crew, damage and tier), and the sections they stand in are opened free. A colony with more Hangars
 * than the forward half holds (8) keeps the rest in free decks aft.
 */
function wideShip(save: Record<string, unknown>): Record<string, unknown> {
  const rooms = (Array.isArray(save.rooms) ? save.rooms : []) as SavedRoom[];
  const layersOpen = typeof save.layersOpen === 'number' ? save.layersOpen : 0;
  const berths = hangarBerths();
  let sectionsOpen = 0;
  const placed: SavedRoom[] = rooms.filter((r) => r.type !== 'hangar');
  const moved = new Map<string, SavedRoom>();
  for (const room of rooms.filter((r) => r.type === 'hangar')) {
    const berth = berths.shift();
    if (berth) sectionsOpen = Math.max(sectionsOpen, berth.section + 1);
    const at = berth ?? freeAft(placed, layersOpen, room);
    const next = { ...room, ...(at ? { layer: at.layer, x: at.x } : {}) };
    placed.push(next);
    moved.set(room.id, next);
  }
  return { ...save, rooms: rooms.map((r) => moved.get(r.id) ?? r), sectionsOpen };
}

/** The first free place aft for a tall room (only for a save with more Hangars than the forward half holds). */
function freeAft(
  rooms: readonly SavedRoom[],
  layersOpen: number,
  room: SavedRoom,
): { layer: number; x: number } | undefined {
  for (let layer = 0; layer <= layersOpen; layer++) {
    for (let x = 0; x + room.cells <= LIFT_BEFORE_COLUMN; x++) {
      const at = tallRect({ ...room, layer, x });
      if (
        placeRefusal({ layersOpen, sectionsOpen: 0 }, at) === null &&
        !rooms.some((r) => rectsOverlap(tallRect(r), at))
      ) {
        return { layer, x };
      }
    }
  }
  return undefined;
}

/**
 * A Hangar was 2 columns by 3 decks; it is 4 by 2. Each keeps everything about it and stays where it stands if the new
 * shape fits there, else goes to the nearest free place, else the next forward section is opened free for it. No other
 * room moves. A ship with no room left anywhere for one takes it down and gives back all that was paid for it.
 */
function longHangars(save: Record<string, unknown>): Record<string, unknown> {
  const s = structuredClone(save) as unknown as ColonyState;
  const rooms = Array.isArray(s.rooms) ? s.rooms : [];
  const hangars = rooms.filter((r) => r.type === 'hangar');
  if (hangars.length === 0) return save;
  let layersOpen = typeof s.layersOpen === 'number' ? s.layersOpen : 0;
  let sectionsOpen = typeof s.sectionsOpen === 'number' ? s.sectionsOpen : 0;
  // what each place is checked against: rooms as they stand, Hangars already placed at their new shape, and those
  // still to come as they stand now, though only those that could stay there
  const taken = new Map<string, CellBlock>(rooms.map((r) => [r.id, tallRect(r)]));
  const shape = (deck: number, x: number): CellBlock => ({
    x,
    deck,
    cols: HANGAR_COLUMNS,
    decks: decksOf('hangar'),
  });
  const waiting = new Set(hangars.map((r) => r.id));
  /** Would a Hangar still to be placed fit its new shape where it is, other Hangars aside? If not it holds no ground. */
  const couldStay = (id: string): boolean => {
    const room = hangars.find((r) => r.id === id)!;
    const at = shape(room.layer, room.x);
    return (
      placeRefusal({ layersOpen, sectionsOpen }, at) === null &&
      !rooms.some((r) => r.type !== 'hangar' && rectsOverlap(tallRect(r), at))
    );
  };
  const free = (at: CellBlock, id: string): boolean =>
    placeRefusal({ layersOpen, sectionsOpen }, at) === null &&
    ![...taken].some(
      ([other, r]) =>
        other !== id && rectsOverlap(r, at) && (!waiting.has(other) || couldStay(other)),
    );
  const nearest = (from: Room): CellBlock | undefined => {
    let best: CellBlock | undefined;
    let far = Infinity;
    for (let deck = 0; deck < SHIP_DECKS; deck++) {
      for (let x = 0; x < SHIP_COLUMNS; x++) {
        const at = shape(deck, x);
        // centre to centre, so that a place that covers the old one counts as close
        const d =
          Math.abs(x + at.cols / 2 - (from.x + TALL_COLUMNS / 2)) +
          Math.abs(deck + at.decks / 2 - (from.layer + TALL_DECKS / 2));
        if (d < far && free(at, from.id)) [best, far] = [at, d];
      }
    }
    return best;
  };
  const gone = new Set<string>();
  for (const room of hangars) {
    waiting.delete(room.id);
    let at: CellBlock | undefined = shape(room.layer, room.x);
    if (!free(at, room.id)) at = nearest(room);
    while (!at && sectionsOpen < FORWARD_SECTIONS.length) {
      sectionsOpen++;
      at = nearest(room);
    }
    // every section is open and still nothing: an aft deck costs the player nothing either
    while (!at && layersOpen < MAX_LAYERS) {
      layersOpen++;
      at = nearest(room);
    }
    if (at) {
      room.layer = at.deck;
      room.x = at.x;
      room.cells = HANGAR_COLUMNS;
      taken.set(room.id, at);
    } else {
      gone.add(room.id);
      taken.delete(room.id);
      takeDown(s, room);
    }
  }
  // a section that was being opened and is open now: the job is done, and what it cost comes back
  const digging = s.dig?.section;
  if (digging && FORWARD_SECTIONS.findIndex((f) => f.id === digging) < sectionsOpen) {
    s.resources.alloys += FORWARD_SECTIONS.find((f) => f.id === digging)!.cost;
    delete s.dig;
  }
  s.layersOpen = layersOpen;
  s.sectionsOpen = sectionsOpen;
  s.rooms = rooms.filter((r) => !gone.has(r.id));
  return s as unknown as Record<string, unknown>;
}

/** A Hangar there is no room for: everything paid for it comes back, its people are freed. Its craft are kept. */
function takeDown(s: ColonyState, room: Room): void {
  // priced as the two cells it was: buying it again costs what comes back
  s.resources.alloys += paidFor({ ...room, cells: TALL_COLUMNS });
  for (const c of s.colonists) {
    if (c.id === room.construction?.builderId) c.building = false;
    if (c.roomId === room.id) c.roomId = null;
  }
  if (s.vault?.incidents) s.vault.incidents = s.vault.incidents.filter((i) => i.roomId !== room.id);
}

/** A Kindling already brought home before the wing existed (K-03, when Hale has joined): Recovered, nothing new aboard. */
function markHome(state: KindlingsState, k: KindlingsState['wing'][number], minute: number): void {
  k.status = 'recovered';
  k.box = true;
  k.doneAt = minute;
  k.home = k.survivors;
  state.asleep += k.survivors;
}

/** Chapter 4 opens Point Defense; a colony that has reached it (or any later point of the story) has it on load. */
const POINT_DEFENSE_CHAPTER = 4;

function withPointDefense(save: Record<string, unknown>): Record<string, unknown> {
  const campaign = save.campaign as Record<string, unknown> | undefined;
  const vault = save.vault as Record<string, unknown> | undefined;
  if (!campaign || !vault) return save;
  const chapter = typeof campaign.chapter === 'number' ? campaign.chapter : 0;
  const act = typeof campaign.act === 'number' ? campaign.act : 1;
  if (chapter < POINT_DEFENSE_CHAPTER && act < 2) return save;
  const add = (list: unknown): string[] => {
    const have = Array.isArray(list) ? (list as string[]) : [];
    return have.includes('point_defense') ? have : [...have, 'point_defense'];
  };
  return {
    ...save,
    vault: { ...vault, unlocks: add(vault.unlocks) },
    campaign: { ...campaign, unlocks: add(campaign.unlocks) },
  };
}

/**
 * Fill in what a save written before M3d lacks (the Aegis state and the shuttle's orders and upgrades) and before
 * M3e (the vault: no incidents, no Vigil overhead, nothing unlocked), so an older v4 save loads exactly like one
 * that had them. Idempotent: it only adds missing fields.
 */
export function withAegisDefaults(save: Record<string, unknown>): Record<string, unknown> {
  const seed = typeof save.seed === 'number' ? save.seed : 0;
  const minute = typeof save.minute === 'number' ? save.minute : 0;
  const fresh = newAegis(seed, minute);
  const have = save.aegis && typeof save.aegis === 'object' ? (save.aegis as object) : {};
  const eden = (save.eden ?? {}) as Record<string, unknown>;
  const shuttle = (eden.shuttle ?? {}) as Record<string, unknown>;
  // Existing fields keep their place; only what is missing is added (so a re-saved state serializes the same).
  const fill = (have: object, defaults: Record<string, unknown>): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...have };
    for (const [k, v] of Object.entries(defaults)) if (!(k in out)) out[k] = v;
    return out;
  };
  const vault = fill(
    save.vault && typeof save.vault === 'object' ? (save.vault as object) : {},
    newVault() as unknown as Record<string, unknown>,
  );
  // A colony from before the story (M3e part 2) is a sandbox: no prologue, every gate open, Act I's rooms unlocked.
  const sandbox = !(save.campaign && typeof save.campaign === 'object');
  if (sandbox) {
    const have = Array.isArray(vault.unlocks) ? (vault.unlocks as string[]) : [];
    vault.unlocks = [...new Set([...have, 'shield_array', 'sensor_suite', 'point_defense'])];
  }
  const resources = (
    save.resources && typeof save.resources === 'object' ? save.resources : {}
  ) as Record<string, unknown>;
  const out = {
    ...save,
    resources: 'salvage' in resources ? resources : { ...resources, salvage: 0 },
    research: save.research && typeof save.research === 'object' ? save.research : newResearch(),
    aegis: fill(have, fresh as unknown as Record<string, unknown>),
    vault,
    campaign: sandbox ? newCampaign('sandbox') : save.campaign,
    eden: {
      ...eden,
      shuttle: fill(shuttle, {
        order: 'standard',
        chaffNext: false,
        flyAt: null,
        readyAt: 0,
        destroyed: false,
        upgrades: [],
        pilot: null,
      }),
      ...(Array.isArray(eden.hexes) ? { hexes: checkedHexes(eden.hexes) } : {}),
    },
    kindlings:
      save.kindlings && typeof save.kindlings === 'object' ? save.kindlings : emptyKindlings(),
  };
  const ground = (out as Record<string, unknown>).ground as GroundState | undefined;
  return withPointDefense(ground ? { ...out, ground: cleanRuns(ground) } : out);
}

/**
 * The restored mark (M4f) is only ever `true`, and only on the grassland a restoration leaves; anything else is
 * dropped on load. A board with nothing to drop is kept as it is.
 */
function checkedHexes(hexes: unknown[]): unknown[] {
  const bad = (h: unknown): boolean => {
    if (!h || typeof h !== 'object' || !('restored' in h)) return false;
    const x = h as { restored?: unknown; terrain?: unknown };
    return x.restored !== true || x.terrain !== 'flats';
  };
  if (!hexes.some(bad)) return hexes;
  return hexes.map((h) => {
    if (!bad(h)) return h;
    const rest = { ...(h as Record<string, unknown>) };
    delete rest.restored;
    return rest;
  });
}

/**
 * Parse (a JSON string or an object) and upgrade a saved colony to the current version. Throws on
 * unreadable data, a missing step, or a save from a newer game.
 */
export function migrateColony(
  raw: unknown,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  target: number = COLONY_VERSION,
): ColonyState {
  let save: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!save || typeof save !== 'object' || Array.isArray(save)) {
    throw new Error('colony save is not an object');
  }
  let version = (save as { version?: unknown }).version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new Error('colony save has no version');
  }
  if (version > target) throw new Error(`colony save is from a newer game (v${version})`);
  while (version < target) {
    const step = migrations[version];
    if (!step) throw new Error(`no migration from colony save v${version}`);
    save = { ...step(save as Record<string, unknown>), version: version + 1 };
    version += 1;
  }
  // Only a save brought up to this game's own version gets the Aegis defaults (tests pass their own steps and target).
  if (target !== COLONY_VERSION) return save as ColonyState;
  return withAegisDefaults(save as Record<string, unknown>) as unknown as ColonyState;
}
