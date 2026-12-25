/** Creating and copying the lost wing's state (kept free of rules so the colony state can import it). */
import type { Kindling, KindlingsState, PodCluster } from '../colony/types';

export const emptyKindlings = (): KindlingsState => ({
  wing: [],
  emberPods: [],
  asleep: 0,
  wakesUsed: 0,
});

// Officers' traits and skills and a pod specialist's person are never mutated by the rules, so copies share them.
const clonePod = (c: PodCluster): PodCluster => ({ ...c });
const cloneKindling = (k: Kindling): Kindling => ({
  ...k,
  officers: k.officers.map((o) => ({ ...o })),
  pods: k.pods.map(clonePod),
});

export function cloneKindlings(k: KindlingsState): KindlingsState {
  return { ...k, wing: k.wing.map(cloneKindling), emberPods: k.emberPods.map(clonePod) };
}
