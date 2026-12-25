/**
 * Linked settlements (M4f): settlements joined by an unbroken line of held hexes with Roads share one stockpile. A
 * line runs hex to neighbouring hex from one centre to another; a centre counts as road, and a Contested hex breaks
 * the line until it is held again. Pure.
 */
import { STOCKPILE_CAP } from '../../data/eden/balance';
import type { EdenHex, EdenState, Settlement } from '../colony/types';
import { hexKey, neighbours, parseHexKey } from './hex';
import { edenIndex, heldKeys, settlementKey } from './rules';

/** Does a Road run through this hex: on its own, or beside another improvement? */
export const hasRoad = (h: Pick<EdenHex, 'improvement' | 'road'>): boolean =>
  h.improvement === 'road' || h.road === true;

/**
 * The settlements in groups that share a stockpile, each group in founding order and the groups in the order of their
 * oldest settlement. A settlement with no road to another is a group of one.
 */
export function linkedGroups(
  eden: Pick<EdenState, 'hexes' | 'settlements'>,
  index: ReadonlyMap<string, EdenHex> = edenIndex(eden),
  /** Count the roads as built, whether or not the Aegis is contesting a stretch (a story goal's reading). */
  built = false,
): Settlement[][] {
  const all = eden.settlements;
  if (all.length < 2) return all.map((s) => [s]);
  const held = heldKeys(eden);
  const centres = new Map(all.map((s) => [settlementKey(s), s]));
  const passable = (key: string): boolean => {
    const h = index.get(key);
    if (!h || (!built && h.contested !== undefined)) return false;
    return centres.has(key) || (hasRoad(h) && held.has(key));
  };
  const seen = new Set<Settlement>();
  const groups: Settlement[][] = [];
  for (const start of all) {
    if (seen.has(start)) continue;
    const found = new Set<Settlement>([start]);
    const from = settlementKey(start);
    const visited = new Set([from]);
    const queue = passable(from) ? [from] : [];
    while (queue.length > 0) {
      const at = parseHexKey(queue.pop() as string)!;
      for (const n of neighbours(at)) {
        const key = hexKey(n.q, n.r);
        if (visited.has(key) || !passable(key)) continue;
        visited.add(key);
        queue.push(key);
        const s = centres.get(key);
        if (s) found.add(s);
      }
    }
    for (const s of found) seen.add(s);
    groups.push(all.filter((s) => found.has(s)));
  }
  return groups;
}

/** The group a settlement belongs to (itself alone when no road joins it to another). */
export function groupOf(
  eden: Pick<EdenState, 'hexes' | 'settlements'>,
  settlementId: string,
): Settlement[] {
  return linkedGroups(eden).find((g) => g.some((s) => s.id === settlementId)) ?? [];
}

/** What a group's shared stockpile holds at most, per resource. */
export const groupCap = (group: readonly Settlement[]): number => STOCKPILE_CAP * group.length;

export interface LinkChange {
  formed: boolean;
  a: string;
  b: string;
}

/**
 * The road links that differ between two boards, for the report and the event line (M4f): one entry for each join or
 * break, not one for every pair a longer line connects. A settlement that is gone altogether breaks nothing here
 * (its loss is its own news).
 */
export function linkChanges(
  before: Pick<EdenState, 'hexes' | 'settlements'>,
  after: Pick<EdenState, 'hexes' | 'settlements'>,
): LinkChange[] {
  const was = linkedGroups(before).map((g) => g.map((x) => x.id));
  const now = linkedGroups(after).map((g) => g.map((x) => x.id));
  const alive = new Set(after.settlements.map((x) => x.id));
  const changes: LinkChange[] = [];
  const diff = (from: string[][], to: string[][], formed: boolean): void => {
    // what the two boards already share counts as joined: each entry then joins two of those parts
    const root = new Map<string, string>();
    const find = (id: string): string => {
      const up = root.get(id);
      return up === undefined || up === id ? id : find(up);
    };
    const join = (a: string, b: string): void => void root.set(find(a), find(b));
    for (const g of from) for (const id of g.slice(1)) join(g[0]!, id);
    for (const g of to) {
      const here = g.filter((id) => alive.has(id));
      for (const id of here.slice(1)) {
        if (find(here[0]!) === find(id)) continue;
        changes.push({ formed, a: here[0]!, b: id });
        join(here[0]!, id);
      }
    }
  };
  diff(was, now, true);
  diff(now, was, false);
  return changes;
}
