/**
 * Pod templates for the pod stage. `units` are enemy def ids (leader first) that the battle engine can
 * field (mote, skitter, warden: see ENEMY_STATS). Cost is roughly strength: Mote 1, Skitter 2, Warden 4.
 * The pod stage draws templates by weight within a difficulty budget, so harder acts fall out of the
 * budget alone; new templates (and new enemies) only need an entry here.
 */
import type { PodTemplate } from '../../shared/mapgen/types';

export const POD_TEMPLATES: readonly PodTemplate[] = [
  { id: 'mote_swarm', units: ['mote', 'mote', 'mote'], cost: 3, minDifficulty: 1, weight: 3 },
  {
    id: 'mote_swarm_large',
    units: ['mote', 'mote', 'mote', 'mote', 'mote'],
    cost: 5,
    minDifficulty: 3,
    weight: 1.5,
  },
  { id: 'skitter_pair', units: ['skitter', 'skitter'], cost: 4, minDifficulty: 1, weight: 2 },
  {
    id: 'skitter_mote_pack',
    units: ['skitter', 'skitter', 'mote', 'mote'],
    cost: 6,
    minDifficulty: 1,
    weight: 1.5,
  },
  {
    id: 'warden_skitter',
    units: ['warden', 'skitter'],
    cost: 6,
    minDifficulty: 1,
    weight: 2,
  },
  {
    id: 'warden_mote_trio',
    units: ['warden', 'mote', 'mote', 'mote'],
    cost: 7,
    minDifficulty: 1,
    weight: 1.5,
  },
  {
    id: 'warden_pair',
    units: ['warden', 'warden'],
    cost: 8,
    minDifficulty: 3,
    weight: 1.5,
  },
  {
    id: 'mixed',
    units: ['warden', 'skitter', 'mote', 'mote'],
    cost: 9,
    minDifficulty: 3,
    weight: 1.5,
  },
  {
    id: 'warden_pair_skitters',
    units: ['warden', 'warden', 'skitter', 'skitter'],
    cost: 12,
    minDifficulty: 4,
    weight: 1,
  },
];

export function podTemplatesFor(difficulty: number): readonly PodTemplate[] {
  return POD_TEMPLATES.filter(
    (t) => t.minDifficulty <= difficulty && (t.maxDifficulty ?? Infinity) >= difficulty,
  );
}
