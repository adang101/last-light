/**
 * Signature (bible: "Signature and Detection", the Signature table): how loud the colony is right now, a pure function
 * of the state, recomputed whenever it is read (so it is always current, "recomputed on every change").
 *
 * The ship's own sources (the Ember, Reactor cells, a Comms Array on broadcast, a shuttle run's hour) less the Dampener
 * Core come to at least 0. On Eden each hex's sources (a settlement and its people, Mines and the other improvements, a
 * captured relay or Fabrication vault, a located Kindling wreck) less the dampening that covers that hex (Pylons, the
 * sensor-dampener node) come to at least 0 for the hex: dampening never goes below silence and never leaks to a hex that
 * is already quiet. In Act I nothing counts: the answer is 0 and no source is listed.
 */
import { kindlingSignature } from '../hangar/rules';
import {
  COMMS_ARRAY_SIGNATURE,
  CORE_DAMPENING,
  CORE_OTHERS_FACTOR,
  DAMPENER_NODE_DAMPENING,
  EMBER_SIGNATURE,
  EMISSION_DISCIPLINE_FACTOR,
  ENGINEER_SKILL,
  IMPROVEMENT_SIGNATURE,
  NODE_RADIUS,
  NODE_SIGNATURE,
  PYLON_DAMPENING,
  PYLON_RADIUS,
  PYLON_RADIUS_II,
  REACTOR_CELL_SIGNATURE,
  SETTLEMENT_PEOPLE_PER_POINT,
  SETTLEMENT_SIGNATURE,
  SHUTTLE_RUN_SIGNATURE,
  WRECK_SIGNATURE,
} from '../../data/signal/balance';
import type { Colonist, ColonyState, Room } from '../colony/types';
import { CONVOY_SIGNATURE } from '../../data/campaign/actTwo';
import { isOnline } from '../aegis/online';
import { hexKey, parseHexKey, range } from '../eden/hex';
import { heldKeys, settlementPops } from '../eden/rules';
import { hasNode } from '../research/effects';
import { crewIn } from '../vault/rooms';
import { signalOn } from './state';
import { callSignature } from '../calls/state';

type Input = Pick<
  ColonyState,
  | 'aegis'
  | 'hangar'
  | 'campaign'
  | 'rooms'
  | 'eden'
  | 'colonists'
  | 'kindlings'
  | 'research'
  | 'signal'
  | 'minute'
  | 'vault'
  | 'calls'
>;

/** One kind of source, summed: what a Signal sheet lists ("Reactors 3 cells: +3"). */
export interface SignatureLine {
  /** `ember`, `reactor`, `comms`, `shuttle`, `core`, `settlement`, `mine`, ... `wreck`, `pylon`, `dampener_node`. */
  id: string;
  /** Points: negative for dampening. For Eden lines this is before the per-hex floor. */
  amount: number;
  /** How many of them (cells, hexes, settlements, wrecks). */
  count: number;
}

export interface HexSignature {
  key: string;
  q: number;
  r: number;
  /** What the hex's own sources add. */
  sources: number;
  /** What covers it (a positive number of points taken off). */
  dampening: number;
  /** `max(0, sources - dampening)`. */
  net: number;
}

export interface SignatureBreakdown {
  /** The ship's part after the Dampener Core, at least 0. */
  ship: number;
  /** The ship's sources before the Core. */
  shipSources: number;
  /** What the Core takes off (positive), before it is limited by the ship's sources. */
  core: number;
  /** Eden's part: the sum of every hex's net. */
  eden: number;
  /** Per hex with a source, in key order. */
  hexes: HexSignature[];
  /** Every hex a Pylon or the dampener node covers, with the points taken off it, in key order (the overlay's quiet zones). */
  covered: { key: string; q: number; r: number; amount: number }[];
  lines: SignatureLine[];
  /** What calls have added or taken off for a time (M4k). */
  calls: number;
  total: number;
}

const EMPTY: SignatureBreakdown = {
  ship: 0,
  shipSources: 0,
  core: 0,
  eden: 0,
  hexes: [],
  covered: [],
  lines: [],
  calls: 0,
  total: 0,
};

const standing = (r: Room): boolean => !r.construction && !r.down;

/** An Engineer: a soldier of the Engineer class (on the roster or stood down), or a colonist at Engineering 7 or more. */
export const isEngineer = (c: Pick<Colonist, 'soldier' | 'skills'>): boolean =>
  c.soldier?.classId === 'engineer' || c.skills.engineering >= ENGINEER_SKILL;

/** What a Dampener Core takes off: its tier's number times how well its posts are staffed (an Engineer 1, anyone else a half). */
export function coreDampening(s: Input, room: Room): number {
  if (room.type !== 'dampener_core' || !standing(room) || !room.powered) return 0;
  const slots = Math.max(1, room.cells);
  let staffed = 0;
  for (const c of crewIn(s as ColonyState, room.id, s.minute).slice(0, slots)) {
    staffed += isEngineer(c) ? 1 : CORE_OTHERS_FACTOR;
  }
  return (CORE_DAMPENING[room.tier - 1] as number) * Math.min(1, staffed / slots);
}

/** The radius a Pylon covers: one ring, or two with Dampener Pylons II. */
export const pylonRadius = (s: Pick<ColonyState, 'research'>): number =>
  hasNode(s, 'dampener_pylons_ii') ? PYLON_RADIUS_II : PYLON_RADIUS;

export function signatureBreakdown(s: Input): SignatureBreakdown {
  if (!signalOn(s)) return EMPTY;
  const lines: SignatureLine[] = [];
  const add = (id: string, amount: number, count: number): void => {
    if (count > 0 || amount !== 0) lines.push({ id, amount, count });
  };

  // ---- the ship ----------------------------------------------------------------------------------------------------
  const ember =
    EMBER_SIGNATURE * (hasNode(s, 'emission_discipline') ? EMISSION_DISCIPLINE_FACTOR : 1);
  let reactorCells = 0;
  let comms = 0;
  let commsCount = 0;
  let core = 0;
  let coreCount = 0;
  for (const r of s.rooms) {
    if (!standing(r)) continue;
    if (r.type === 'reactor') reactorCells += r.cells;
    else if (r.type === 'comms_array' && r.powered && r.tightBeam !== true) {
      comms += COMMS_ARRAY_SIGNATURE;
      commsCount++;
    } else if (r.type === 'dampener_core') {
      const d = coreDampening(s, r);
      if (d > 0) {
        core += d;
        coreCount++;
      }
    }
  }
  const shuttle = s.signal && s.signal.runUntil > s.minute ? SHUTTLE_RUN_SIGNATURE : 0;
  // The Long Convoy on the move (M4g): it camps, and is not heard, while the player is away.
  const column = convoyOnTheMove(s) ? CONVOY_SIGNATURE : 0;
  const shipSources = ember + reactorCells * REACTOR_CELL_SIGNATURE + comms + shuttle;
  add('ember', ember, 1);
  add('reactor', reactorCells * REACTOR_CELL_SIGNATURE, reactorCells);
  add('comms', comms, commsCount);
  add('shuttle', shuttle, shuttle > 0 ? 1 : 0);
  add('core', -core, coreCount);
  // A Kindling flying is heard (K8).
  const kindlings = kindlingSignature(s, s.minute);
  add('kindlings', kindlings, kindlings > 0 ? 1 : 0);
  const ship = Math.max(0, shipSources + kindlings - core);

  // ---- Eden ----------------------------------------------------------------------------------------------------------
  const held = heldKeys(s.eden);
  const radius = pylonRadius(s);
  const src = new Map<string, number>();
  const damp = new Map<string, number>();
  const bump = (m: Map<string, number>, key: string, n: number): void => {
    m.set(key, (m.get(key) ?? 0) + n);
  };
  const tally = new Map<string, { amount: number; count: number }>();
  const note = (id: string, n: number): void => {
    const t = tally.get(id) ?? { amount: 0, count: 0 };
    t.amount += n;
    t.count++;
    tally.set(id, t);
  };
  if (s.eden.settlements.length > 0) {
    const pops = settlementPops(s.colonists);
    for (const st of s.eden.settlements) {
      const n =
        SETTLEMENT_SIGNATURE + Math.floor((pops.get(st.id) ?? 0) / SETTLEMENT_PEOPLE_PER_POINT);
      bump(src, hexKey(st.q, st.r), n);
      note('settlement', n);
    }
  }
  for (const h of s.eden.hexes) {
    const key = hexKey(h.q, h.r);
    const imp = h.improvement;
    if (imp !== undefined) {
      const n = IMPROVEMENT_SIGNATURE[imp];
      if (n !== undefined) {
        bump(src, key, n);
        note(imp, n);
      } else if (imp === 'dampener_pylon') {
        for (const at of range(h, radius)) bump(damp, hexKey(at.q, at.r), PYLON_DAMPENING);
        note('pylon', -PYLON_DAMPENING);
      }
    }
    if (h.feature !== undefined && held.has(key)) {
      const n = NODE_SIGNATURE[h.feature];
      if (n !== undefined) {
        bump(src, key, n);
        note(`node_${h.feature}`, n);
      } else if (h.feature === 'dampener') {
        for (const at of range(h, NODE_RADIUS)) {
          bump(damp, hexKey(at.q, at.r), DAMPENER_NODE_DAMPENING);
        }
        note('dampener_node', -DAMPENER_NODE_DAMPENING);
      }
    }
  }
  for (const k of s.kindlings.wing) {
    if (k.status !== 'located' || k.hex === null || k.quiet === true) continue;
    bump(src, k.hex, WRECK_SIGNATURE);
    note('wreck', WRECK_SIGNATURE);
  }
  for (const [id, t] of [...tally].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    add(id, t.amount, t.count);
  }

  const keys = [...new Set([...src.keys(), ...damp.keys()])].sort();
  const hexes: HexSignature[] = [];
  const covered: SignatureBreakdown['covered'] = [];
  let eden = 0;
  for (const key of keys) {
    const at = parseHexKey(key);
    if (!at) continue;
    if (damp.has(key)) covered.push({ key, q: at.q, r: at.r, amount: damp.get(key) as number });
    const sources = src.get(key) ?? 0;
    const dampening = damp.get(key) ?? 0;
    const net = Math.max(0, sources - dampening);
    eden += net;
    // A dampened hex with nothing to dampen is not worth a row.
    if (sources > 0) hexes.push({ key, q: at.q, r: at.r, sources, dampening, net });
  }
  add('convoy', column, column > 0 ? 1 : 0);
  // What calls have added or taken off for a time (M4k): never below silence.
  const calls = callSignature(s);
  if (calls !== 0) lines.push({ id: 'calls', amount: calls, count: 1 });
  return {
    ship,
    shipSources,
    core,
    eden,
    hexes,
    covered,
    lines,
    calls,
    total: Math.max(0, ship + eden + column + calls),
  };
}

/**
 * Is the Long Convoy moving now: on the road, the player there to see it, no ambush on it and not halted before one?
 */
export function convoyOnTheMove(s: Pick<ColonyState, 'campaign' | 'aegis' | 'minute'>): boolean {
  const v = s.campaign?.act2?.convoy;
  if (v?.status !== 'moving' || v.attackId !== null || !isOnline(s.aegis, s.minute)) return false;
  const halt = v.ambushAt[v.passed];
  return halt === undefined || v.progress < halt;
}

/** Signature now: 0 in Act I. */
export const signatureOf = (s: Input): number => signatureBreakdown(s).total;

// ---- the step's memo ---------------------------------------------------------------------------------------------------

/**
 * Everything `signatureBreakdown` reads, as a flat list of primitives: two states with the same list have the same
 * Signature. The Core is read as the points it takes off now (its crew and its minute-dependent injuries are folded into
 * that one number), the shuttle as "is a run still loud".
 */
function inputsOf(s: Input, out: (string | number | boolean | null)[]): void {
  out.length = 0;
  out.push(
    s.aegis.act ?? 1,
    convoyOnTheMove(s),
    hasNode(s, 'emission_discipline'),
    hasNode(s, 'dampener_pylons_ii'),
    s.signal !== undefined && s.signal.runUntil > s.minute,
    callSignature(s),
    kindlingSignature(s, s.minute),
  );
  for (const r of s.rooms) {
    if (r.type === 'reactor') out.push(r.cells, standing(r));
    else if (r.type === 'comms_array')
      out.push(r.cells, standing(r), r.powered === true, r.tightBeam === true);
    else if (r.type === 'dampener_core') out.push(r.id, coreDampening(s, r));
  }
  out.push(s.eden.settlements.length);
  for (const st of s.eden.settlements) {
    let pop = 0;
    for (const c of s.colonists) if (c.settlementId === st.id) pop++;
    out.push(st.id, st.q, st.r, pop, st.held.length, ...st.held);
  }
  out.push(s.eden.hexes.length);
  for (const h of s.eden.hexes) out.push(h.improvement ?? null, h.feature ?? null);
  for (const k of s.kindlings.wing) out.push(k.status, k.hex, k.quiet === true);
}

const memo = new WeakMap<object, { key: (string | number | boolean | null)[]; total: number }>();

/**
 * Signature now, for the step that asks every minute: the same answer as `signatureOf`, worked out again only when one of
 * its inputs changed. The cache is exact (it compares the inputs themselves, not a hash of them) and lives beside the
 * working state, never in it, so one long jump and any split still agree.
 */
export function signatureMemo(s: Input): number {
  const have = memo.get(s);
  const key: (string | number | boolean | null)[] = have ? have.key : [];
  const next: (string | number | boolean | null)[] = [];
  inputsOf(s, next);
  if (have && next.length === key.length && next.every((v, i) => v === key[i])) return have.total;
  const total = signatureOf(s);
  memo.set(s, { key: next, total });
  return total;
}
