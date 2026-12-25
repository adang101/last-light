/**
 * What the scripted Act II player does beyond following the objectives (M4g): it keeps the colony quiet, gets a squad
 * ready for the Plough and fights it. Public colony actions and read models only; the fight is the real battle engine
 * driven by the scripted battle player.
 */
import { getRoomDef } from '../../src/data/colony/rooms';
import { MAX_SQUAD } from '../../src/data/missions/balance';
import { NOISE_FLOOR, PYLON_DAMPENING } from '../../src/data/signal/balance';
import {
  battleResultFrom,
  buildMissionBattle,
  killsFromLog,
} from '../../src/game/battle/missionBattle';
import { applyAction as battleAction } from '../../src/shared/battle';
import type { Action, BattleState } from '../../src/shared/battle';
import { isAboard } from '../../src/shared/colony/colonists';
import type {
  BattleResult,
  ColonyAction,
  ColonyState,
  Colonist,
} from '../../src/shared/colony/types';
import { hexKey, neighbours, parseHexKey, range } from '../../src/shared/eden/hex';
import type { BattleSpec } from '../../src/shared/missions';
import { linkedGroups } from '../../src/shared/eden/roads';
import { isEngineer, pylonRadius, signatureBreakdown } from '../../src/shared/signal/signature';
import { armorIdOf, baseWeaponId } from '../../src/shared/soldiers/gear';
import { branchOf, rankLevelOf } from '../../src/shared/soldiers/ranks';
import { rosterCap } from '../../src/shared/soldiers/readiness';
import { nextPloughAction } from './ploughBot';

export interface Hand {
  s: ColonyState;
  act(action: ColonyAction, minute: number): boolean;
  can(action: ColonyAction, minute: number): boolean;
  roster(): Colonist[];
  ready(minute: number): Colonist[];
  spot(cells: number): { layer: number; x: number } | null;
}

/** Alloys the player keeps back for repairs and the story's own buildings before it spends on anything here. */
const RESERVE = 300;
/** The least Signature a Pylon must take off to be worth a settlement's job. */
const PYLON_WORTH = 3;

const hasRoom = (p: Hand, type: string): boolean => p.s.rooms.some((r) => r.type === type);

/** A colonist free to build or to man a post: aboard, well, at no job that matters more. */
const hands = (p: Hand, minute: number): Colonist[] =>
  p.s.colonists.filter(
    (c) =>
      isAboard(p.s, c) &&
      !c.building &&
      !c.soldier?.active &&
      (c.injuredUntil ?? 0) <= minute &&
      p.s.eden.shuttle.pilot !== c.id,
  );

const WORKS = ['dampener_core', 'armory', 'fabricator', 'foundry', 'training_range'] as const;

/** One new room a visit, in the order they matter; a new deck when the open ones are full. */
export function works(p: Hand, minute: number): void {
  // A room shut off for want of power does nothing: another Reactor comes before anything new.
  const dark = p.s.rooms.some(
    (r) => (WORKS as readonly string[]).includes(r.type) && !r.construction && !r.powered,
  );
  const coming = p.s.rooms.some((r) => r.type === 'reactor' && r.construction);
  const wanted: readonly ('reactor' | (typeof WORKS)[number])[] = dark
    ? coming
      ? []
      : ['reactor']
    : WORKS;
  for (const type of wanted) {
    if (type !== 'reactor' && hasRoom(p, type)) continue;
    const def = getRoomDef(type);
    if (p.s.resources.alloys < def.cost * def.minCells + RESERVE) return;
    const at = p.spot(def.minCells);
    if (!at) {
      if (p.can({ type: 'dig' }, minute)) p.act({ type: 'dig' }, minute);
      return;
    }
    const builder = hands(p, minute).find((c) => !c.locked);
    if (!builder) return;
    const a = {
      type: 'build',
      roomType: type,
      ...at,
      cells: def.minCells,
      builderId: builder.id,
    } as const;
    if (p.can(a, minute)) p.act(a, minute);
    return;
  }
}

/** Keep Signature under the noise floor: staff and raise the Core, hush the beacons, set Pylons over the noise. */
export function quiet(p: Hand, minute: number): void {
  for (const k of p.s.kindlings.wing) {
    if (k.status === 'located' && k.quiet !== true) {
      const a = { type: 'goQuiet', kindlingId: k.id, on: true } as const;
      if (p.can(a, minute)) p.act(a, minute);
    }
  }
  const core = p.s.rooms.find((r) => r.type === 'dampener_core' && !r.construction);
  if (core) {
    // Engineers at the posts, kept there.
    const there = p.s.colonists.filter((c) => c.roomId === core.id && isEngineer(c)).length;
    const best = hands(p, minute)
      .filter((c) => c.roomId !== core.id && isEngineer(c))
      .slice(0, core.cells - there);
    for (const c of best) {
      const a = { type: 'assign', colonistId: c.id, roomId: core.id } as const;
      if (p.can(a, minute) && p.act(a, minute))
        p.act({ type: 'lock', colonistId: c.id, locked: true }, minute);
    }
    const builder = hands(p, minute).find((c) => !c.locked);
    if (builder) {
      const up = { type: 'upgrade', roomId: core.id, builderId: builder.id } as const;
      if (p.can(up, minute)) p.act(up, minute);
    }
  }
  if (signatureBreakdown(p.s).total <= NOISE_FLOOR) return;
  // The story's road comes first: Pylons once a second settlement is joined to the base.
  const home = p.s.eden.settlements[0];
  const joined = linkedGroups(p.s.eden).find((g) => g.some((x) => x.id === home?.id)) ?? [];
  if (joined.length < 2) return;
  // The hex whose Pylon would take the most off: held land, or a new border hex (old land is mostly built on).
  const noise = new Map(signatureBreakdown(p.s).hexes.map((h) => [h.key, h.net]));
  const radius = pylonRadius(p.s);
  const spots = joined
    .flatMap((st) =>
      [
        ...new Set([
          ...st.held,
          ...st.held.flatMap((k) => neighbours(parseHexKey(k)!).map((n) => hexKey(n.q, n.r))),
        ]),
      ].map((hex) => ({ st, hex })),
    )
    .map((x) => ({
      ...x,
      takes: range(parseHexKey(x.hex)!, radius).reduce(
        (n, h) => n + Math.min(PYLON_DAMPENING, noise.get(hexKey(h.q, h.r)) ?? 0),
        0,
      ),
    }))
    .filter((x) => x.takes >= PYLON_WORTH)
    .sort((a, b) => b.takes - a.takes || (a.hex < b.hex ? -1 : 1));
  for (const { st, hex } of spots) {
    const a = {
      type: 'improve',
      settlementId: st.id,
      hex,
      improvement: 'dampener_pylon',
    } as const;
    if (p.can(a, minute)) {
      p.act(a, minute);
      return;
    }
  }
}

/** The ability each class takes when it may: what the briefing's counters point at. */
const PICKS: Readonly<Record<string, { private?: string; branch?: string }>> = {
  rifleman: { private: 'hail_of_bullets', branch: 'breacher' },
  marksman: { private: 'deadeye', branch: 'reaper' },
  heavy: { private: 'shredder', branch: 'demolisher' },
  engineer: { private: 'field_turret', branch: 'saboteur' },
  medic: { private: 'steady_hands', branch: 'field_surgeon' },
  scout: { private: 'flanker', branch: 'ghost' },
};

const xpOrder = (a: Colonist, b: Colonist): number =>
  b.soldier!.xp - a.soldier!.xp || (a.id < b.id ? -1 : 1);

/** Sgt. Hale if she is fit, two Heavies, a Marksman and a Medic if there are any, then the most seasoned. */
function core(pool: Colonist[]): Colonist[] {
  const sorted = [...pool].sort(xpOrder);
  const out: Colonist[] = [];
  const take = (classId: string, n: number): void => {
    out.push(
      ...sorted.filter((c) => c.soldier!.classId === classId && !out.includes(c)).slice(0, n),
    );
  };
  out.push(...sorted.filter((c) => c.named === 'hale'));
  take('heavy', 2);
  take('marksman', 2);
  take('medic', 1);
  for (const c of sorted) if (out.length < MAX_SQUAD && !out.includes(c)) out.push(c);
  return out.slice(0, MAX_SQUAD);
}

export function ploughSquad(p: Hand, minute: number): string[] | null {
  const squad = core(p.ready(minute));
  return squad.length === MAX_SQUAD ? squad.map((c) => c.id) : null;
}

/** Nobody sends a Recruit against the Plough, however long the wait has been (they are still on the Range). */
export function noRecruits(p: Hand, ids: string[]): boolean {
  return p.roster().every((c) => !ids.includes(c.id) || rankLevelOf(c.soldier!) >= 2);
}

/** Five with two Heavies in Mk II weapons and armor, at Sergeant or near it (Corporal or better). */
export function readyForThePlough(p: Hand, ids: string[]): boolean {
  const squad = p.roster().filter((c) => ids.includes(c.id));
  return (
    squad.filter((c) => c.soldier!.classId === 'heavy').length >= 2 &&
    squad.every(
      (c) =>
        c.soldier!.weaponMark >= 2 && c.soldier!.armorMark >= 2 && rankLevelOf(c.soldier!) >= 3,
    )
  );
}

/** Enlist what the squad is short of, take picks, train the green ones, and buy and hand out Mk II gear. */
export function arm(p: Hand, minute: number): void {
  const count = (classId: string): number =>
    p.roster().filter((c) => c.soldier!.classId === classId).length;
  for (const [classId, want] of [
    ['heavy', 2],
    ['marksman', 2],
    ['medic', 1],
  ] as const) {
    while (count(classId) < want) {
      const fresh = hands(p, minute)
        .filter((c) => c.soldier === undefined && !c.locked)
        .sort((a, b) => b.skills.combat - a.skills.combat || (a.id < b.id ? -1 : 1))[0];
      if (!fresh) return;
      if (p.roster().length >= rosterCap(p.s)) {
        const spare = p
          .ready(minute)
          .filter((c) => c.named === undefined && c.soldier!.classId === 'rifleman')
          .sort(xpOrder)
          .pop();
        if (!spare || !p.act({ type: 'standDown', colonistId: spare.id }, minute)) break;
      }
      if (!p.act({ type: 'enlist', colonistId: fresh.id, classId }, minute)) break;
    }
  }
  for (const c of p.roster()) {
    for (const slot of ['private', 'branch'] as const) {
      const id = PICKS[c.soldier!.classId]?.[slot];
      if (!id) continue;
      const a = { type: 'pickAbility', colonistId: c.id, slot, id } as const;
      if (p.can(a, minute)) p.act(a, minute);
    }
  }
  // Gear and training go to those who could go: not to a garrison.
  const squad = core(p.roster().filter((c) => isAboard(p.s, c)));
  if (hasRoom(p, 'training_range')) {
    for (const c of squad) {
      if (rankLevelOf(c.soldier!) >= 4 || c.soldier!.training) continue;
      const a = { type: 'trainSoldier', colonistId: c.id, training: true } as const;
      if (p.can(a, minute)) p.act(a, minute);
    }
  }
  const stock = (key: string): number =>
    (p.s.military.armory[key] ?? 0) +
    p.s.military.queue.filter((j) => `${j.item}@${j.mark}` === key).length;
  const wanted = new Map<string, number>();
  for (const c of squad) {
    const rec = c.soldier!;
    // The briefing names it: a Demolisher carries the RL-3 against the Plough's armor.
    const weapon =
      branchOf(rec) === 'demolisher' ? 'rl3' : (rec.weaponId ?? baseWeaponId(rec.classId));
    for (const [slot, item, done] of [
      ['weapon', weapon, rec.weaponMark >= 2 && (rec.weaponId ?? weapon) === weapon],
      ['armor', armorIdOf(rec.classId), rec.armorMark >= 2],
    ] as const) {
      if (done) continue;
      const put = { type: 'equip', colonistId: c.id, slot, item, mark: 2 } as const;
      if (p.can(put, minute)) {
        p.act(put, minute);
        continue;
      }
      const key = `${item}@2`;
      wanted.set(key, (wanted.get(key) ?? 0) + 1);
    }
  }
  for (const [key, n] of wanted) {
    const item = key.split('@')[0]!;
    for (let have = stock(key); have < n; have++) {
      if (p.s.resources.alloys < RESERVE + 300) return;
      const a = { type: 'craft', item, mark: 2 } as const;
      if (!p.can(a, minute) || !p.act(a, minute)) break;
    }
  }
}

/** The opened battle, played to its end by the scripted battle player. */
export function fightThePlough(spec: BattleSpec): BattleResult {
  const first = buildMissionBattle(spec, {});
  let b: BattleState = first;
  const log: Action[] = [];
  for (let guard = 0; b.outcome === 'ongoing' && b.turn <= 60 && guard < 3000; guard++) {
    const action = nextPloughAction(b) ?? ({ type: 'endTurn' } as const);
    const r = battleAction(b, action);
    if (!r.ok) throw new Error(`battle: ${r.error?.key}`);
    log.push(action);
    b = r.state;
  }
  return battleResultFrom(b, spec, killsFromLog(first, log));
}
