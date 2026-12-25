/**
 * P3: which texture keys of the art contracts are pixel art, and the pixel art for each (DOM-free). The art sources
 * (story, research, soldiers, battle FX, the colony's icons) ask `pixelArtFor(key)` for every key they register: a
 * buffer means the key is drawn from it (native size, shown NEAREST at whole-number scales, see ./textures), null
 * that the key stays painted (UI chrome: frames, meters, cards; the chapter illustrations). Keys never change, so the
 * screens need no change beyond sizes. `?art=3d` (the legacy look) keeps the painted icons.
 */
import { ABILITIES } from '../../../data/abilities';
import type { ArchetypeId } from '../../../data/calls';
import { CLASSES } from '../../../data/classes';
import { GEAR } from '../../../data/gear/items';
import { RESEARCH_NODES } from '../../../data/research';
import type { RegionId } from '../../../shared/colony/types';
import type { CallTime } from '../../calls/art';
import type { PixelBuffer } from '../buffer';
import { castPortrait, soldierPortrait, type CastId, type Expression } from './portraits';
import { nodeIcon, treeEmblem, treeMark, trustBadge } from './researchIcons';
import { defenseIcon } from './defenseIcons';
import { signalIcon } from './signalIcons';
import { groundIcon } from './groundIcons';
import { callPicture } from '../story/callCards';
import { actTwoPicture } from '../story/actTwoCards';
import { regionIcon } from './regionIcons';
import { storeIcon } from './storeIcons';
import { storeHeader } from '../story/storeCard';
import { engagementIcon } from './engagementIcons';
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

/** Whether the screens draw the pixel icons (the default) or the painted ones (`?art=3d`, `?icons=painted`). */
export function pixelIconsWanted(search: string): boolean {
  const q = new URLSearchParams(search);
  return q.get('art') !== '3d' && q.get('icons') !== 'painted';
}

/** The whole-number upscale that brings `native` px nearest to `nominal` CSS px at the device pixel ratio. */
export function pixelFactor(native: number, nominal: number, dpr: number): number {
  const s = Math.min(3, Math.max(1, Math.round(dpr)));
  return Math.max(1, Math.round((nominal / native) * s));
}

const BRANCH_CLASS = new Map(CLASSES.flatMap((c) => c.branches.map((b) => [b.id, c.id] as const)));

/** Key for a soldier's pixel bust (made on demand, per soldier; see `soldierPortraitArt`). */
export const soldierPortraitKey = (id: string, cls: string, helmet = false): string =>
  `soldier.portrait.${cls}.${helmet ? 1 : 0}.${id}`;

/** The pixel art for a contract key, or null when the key is not pixel art. */
export function pixelArtFor(key: string): PixelBuffer | null {
  const p = key.split('.');
  const [ns, kind, a, b] = p;
  if (ns === 'story' && kind === 'act2' && b)
    return a === 'portrait'
      ? castPortrait(b as CastId, p[4] as Expression, 2)
      : a === 'card' || a === 'ending'
        ? actTwoPicture(b)
        : null;
  if (ns === 'story' && kind === 'call' && a && b)
    return callPicture(a as ArchetypeId, b as RegionId, p[4] as CallTime);
  if (ns === 'story' && kind === 'portrait' && a && b)
    return castPortrait(a as CastId, b as Expression);
  if (ns === 'research') {
    if (kind === 'node' && a) {
      const n = RESEARCH_NODES.find((x) => x.id === a);
      return n ? nodeIcon(n.id, n.tree) : null;
    }
    if (kind === 'emblem' && a) return treeEmblem(a);
    if (kind === 'mark' && a) return treeMark(a);
    if (kind === 'trust' && a === 'badge' && b) return trustBadge(b);
    return null;
  }
  if (ns === 'soldier') {
    if (kind === 'ability' && a) {
      const ab = ABILITIES.find((x) => x.id === a);
      return ab ? abilityIcon(ab.id, ab.classId, ab.kind) : null;
    }
    if (kind === 'class' && a) return classMark(a);
    if (kind === 'rank' && a) return rankInsignia(a);
    if (kind === 'branch' && a) return branchBadge(a, BRANCH_CLASS.get(a) ?? 'rifleman');
    if (kind === 'gear' && a) {
      const g = GEAR.find((x) => x.id === a);
      return g ? gearIcon(g.id, g.kind, (Number(b) || 1) as 1 | 2 | 3, g.marks) : null;
    }
    if (kind === 'gearSlot' && a) return gearSlot(a);
    if (kind === 'mark' && a) return markPips((Number(a) || 1) as 1 | 2 | 3);
    if (kind === 'portrait' && a && b !== undefined)
      return soldierPortrait(p.slice(4).join('.'), a, b === '1');
    return null;
  }
  if (ns === 'store' && kind) return kind === 'header' ? storeHeader() : storeIcon(kind, a);
  if (ns === 'battlefx' && kind === 'status' && a) return statusIcon(a);
  if (ns === 'colony') {
    if (kind === 'stock' && a && b) return stockIcon(a, b === 'inline' ? 'inline' : 'bar');
    if (kind === 'tray' && a) return trayIcon(a);
    if (kind === 'icon' && a === 'incident' && b) return incidentIcon(b);
    if (kind === 'icon' && a === 'defense' && b) return defenseIcon(b);
    if (kind === 'icon' && a === 'signal' && b) return signalIcon(p.slice(3).join('.'));
    if (kind === 'icon' && a === 'ground' && b) return groundIcon(p.slice(3).join('.'));
    if (kind === 'icon' && a === 'region' && b) return regionIcon(p.slice(3).join('.'));
    if (kind === 'icon' && a === 'engagement' && b) return engagementIcon(p.slice(3).join('.'));
  }
  return null;
}
