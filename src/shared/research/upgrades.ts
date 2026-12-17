/** Which finished node opens each of the shuttle's research upgrades (M4a). */
import { RESEARCH_NODES } from '../../data/research/nodes';
import type { ShuttleUpgradeId } from '../colony/types';
import { hasNode } from './effects';

/** The node that unlocks a shuttle upgrade, if one does. */
export const upgradeNode = (id: ShuttleUpgradeId): string | undefined =>
  RESEARCH_NODES.find((n) => n.unlocksUpgrade === id)?.id;

/** Is the upgrade open at the Shuttle Bay? Upgrades with no node are open from the start. */
export function upgradeUnlocked(s: Parameters<typeof hasNode>[0], id: ShuttleUpgradeId): boolean {
  const node = upgradeNode(id);
  return node === undefined || hasNode(s, node);
}
