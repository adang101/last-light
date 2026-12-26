/** Where the Ember's weapons stand on her hull, art px. */
import type { EmberGeometry } from './geometry';

export const emberMuzzle = (g: EmberGeometry, weapon: string): { x: number; y: number } =>
  weapon === 'gun_port' ? g.hull.guns[0] : weapon === 'gun_star' ? g.hull.guns[1] : g.hull.missiles;
export const emberDawnbreaker = (g: EmberGeometry): { x: number; y: number } => g.hull.dawnbreaker;
