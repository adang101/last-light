/**
 * Contact sheets of the P3 art at 1x (pixel-lab.html `?only=portraits|soldiers|soldierIcons|researchIcons|small`,
 * and review renders): every portrait and icon, in contract order. DOM-free.
 */
import { ABILITIES } from '../../../data/abilities';
import { CLASSES, RANKS } from '../../../data/classes';
import { GEAR } from '../../../data/gear/items';
import { RESEARCH_NODES, TREE_IDS } from '../../../data/research';
import type { PixelBuffer } from '../buffer';
import { CAST, EXPRESSIONS, castPortrait, soldierPortrait } from './portraits';
import { nodeIcon, treeEmblem, treeMark, trustBadge } from './researchIcons';
import { contactSheet } from './sheet';
import { incidentIcon, statusIcon, stockIcon, trayIcon } from './smallIcons';
import {
  abilityIcon,
  branchBadge,
  classMark,
  gearIcon,
  gearSlot,
  markPips,
  rankInsignia,
} from './soldierIcons';
export { PALETTE, rgba } from '../palette';

/** The cast: five rows (Wren first), the four expressions across. */
export function portraits(): PixelBuffer {
  return contactSheet(CAST.map((c) => EXPRESSIONS.map((e) => castPortrait(c, e))));
}

const CLS = ['rifleman', 'marksman', 'heavy', 'engineer', 'medic', 'scout'];
/** Soldiers: three seeded busts a class (helmet off), then one helmet on, a column a class. */
export function soldiers(): PixelBuffer {
  const rows: PixelBuffer[][] = [];
  for (let r = 0; r < 3; r++) rows.push(CLS.map((c, i) => soldierPortrait(`s${r}-${i}`, c)));
  rows.push(CLS.map((c, i) => soldierPortrait(`s0-${i}`, c, true)));
  return contactSheet(rows);
}

/** Abilities a row a class (and command), then class marks, ranks, branches, gear in marks, slots and pips. */
export function soldierIcons(): PixelBuffer {
  const rows: PixelBuffer[][] = [];
  for (const cls of [...CLASSES.map((c) => c.id), 'command'])
    rows.push(
      ABILITIES.filter((a) => a.classId === cls).map((a) => abilityIcon(a.id, a.classId, a.kind)),
    );
  rows.push(CLASSES.map((c) => classMark(c.id)));
  rows.push(RANKS.map((r) => rankInsignia(r.id)));
  rows.push(CLASSES.flatMap((c) => c.branches.map((b) => branchBadge(b.id, c.id))));
  const gm: PixelBuffer[] = [];
  for (const g of GEAR)
    for (let m = 1; m <= g.marks; m++) gm.push(gearIcon(g.id, g.kind, m as 1 | 2 | 3, g.marks));
  for (let i = 0; i < gm.length; i += 12) rows.push(gm.slice(i, i + 12));
  rows.push([
    ...['weapon', 'armor', 'gadget', 'utility', 'attachment', 'support'].map(gearSlot),
    markPips(1),
    markPips(2),
    markPips(3),
  ]);
  return contactSheet(rows);
}

/** A tree a row (its mark, then its nodes in table order), then the emblems and the trust badges. */
export function researchIcons(): PixelBuffer {
  const rows = TREE_IDS.map((t) => [
    treeMark(t),
    ...RESEARCH_NODES.filter((n) => n.tree === t).map((n) => nodeIcon(n.id, t)),
  ]);
  rows.push([...TREE_IDS.map(treeEmblem), ...['low', 'normal', 'high', 'silent'].map(trustBadge)]);
  return contactSheet(rows);
}

/** Battle status markers, stock icons (bar, inline), tray icons and incident icons. */
export function small(): PixelBuffer {
  const stocks = ['rations', 'alloys', 'data', 'cryo', 'salvage'];
  return contactSheet([
    [
      'suppressed',
      'marked',
      'revealed',
      'cloaked',
      'stim',
      'enraged',
      'legs_down',
      'hacking',
      'kill_zone',
      'rallied',
      'covering',
      'shield_broken',
    ].map(statusIcon),
    [
      ...stocks.map((s) => stockIcon(s, 'bar')),
      ...stocks.map((s) => stockIcon(s, 'inline')),
      ...stocks.slice(0, 4).map(trayIcon),
    ],
    ['fire', 'breach', 'surge', 'lance', 'boarding', 'lamprey', 'probe'].map(incidentIcon),
  ]);
}

export const LAB_SHEETS: Readonly<Record<string, () => PixelBuffer>> = {
  portraits,
  soldiers,
  soldierIcons,
  researchIcons,
  small,
};
