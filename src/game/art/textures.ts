import Phaser from 'phaser';
import {
  ART_KINDS,
  FRAME_H,
  FRAME_W,
  UNIT_SCALE,
  renderGlow,
  renderShadow,
  renderShieldBubble,
  renderUnitSheet,
  unitTextureKey,
} from './unitArt';

/** Register a canvas as a texture, replacing any earlier one with the same key. */
export function putCanvas(
  scene: Phaser.Scene,
  key: string,
  canvas: HTMLCanvasElement,
): Phaser.Textures.CanvasTexture {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  return scene.textures.addCanvas(key, canvas) as Phaser.Textures.CanvasTexture;
}

/** Generate every battle sprite once. Safe to call again (it skips what already exists). */
export function generateArt(scene: Phaser.Scene): void {
  const fw = FRAME_W * UNIT_SCALE;
  const fh = FRAME_H * UNIT_SCALE;
  for (const kind of ART_KINDS) {
    const key = unitTextureKey(kind);
    if (scene.textures.exists(key)) continue;
    const tex = putCanvas(scene, key, renderUnitSheet(kind));
    for (let f = 0; f < 4; f++) tex.add(`f${f}`, 0, f * fw, 0, fw, fh);
  }
  if (!scene.textures.exists('fx_shadow')) putCanvas(scene, 'fx_shadow', renderShadow());
  if (!scene.textures.exists('fx_bubble')) putCanvas(scene, 'fx_bubble', renderShieldBubble());
  if (!scene.textures.exists('fx_glow')) putCanvas(scene, 'fx_glow', renderGlow(128));
}
