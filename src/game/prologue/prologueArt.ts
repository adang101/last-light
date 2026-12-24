/**
 * The prologue's pixel art as Phaser textures (P7 contract, src/game/pixel/prologue): painted on demand, one key at a
 * time, at native size and NEAREST-filtered, so the screens show them at whole-number scales. The order cards' icons
 * and the pips are P3 icons (`colony.icon.engagement.<id>`) made the same lazy way.
 */
import type Phaser from 'phaser';
import { toCanvas } from '../pixel/canvas';
import { engagementIconNominal } from '../pixel/icons/engagementIcons';
import { ensurePixelTexture } from '../pixel/icons/textures';
import { prologueArt } from '../pixel/prologue';

/** Phaser.Textures.FilterMode.NEAREST. */
const NEAREST = 1;

/** The texture key of an engagement icon (a card, a pip or the intent marker). */
export const engagementIconKey = (id: string): string => `colony.icon.engagement.${id}`;

/** Make sure a prologue key is a texture (painted now if it is not). True when the key exists after. */
export function ensurePrologueTexture(scene: Phaser.Scene, key: string): boolean {
  if (scene.textures.exists(key)) return true;
  const b = prologueArt(key);
  if (!b) return false;
  scene.textures.addCanvas(key, toCanvas(b, 1))?.setFilter(NEAREST);
  return true;
}

/** Make sure an engagement icon is a texture; returns its key and its nominal size, or null when it is not one. */
export function ensureEngagementIcon(
  scene: Phaser.Scene,
  id: string,
  dpr: number,
): { key: string; size: number } | null {
  const key = engagementIconKey(id);
  const size = engagementIconNominal(id);
  return ensurePixelTexture(scene, key, size, dpr) ? { key, size } : null;
}
