/** Textures painted in theme colours: painting one again when an accessibility option changed. */
import type Phaser from 'phaser';

/**
 * Put `canvas` under `key`. A canvas texture of the same size that is already there is painted over in place: images
 * all over the game may be showing it, and removing it would leave them without a texture to draw.
 */
export function putCanvas(
  scene: Phaser.Scene,
  key: string,
  canvas: HTMLCanvasElement,
): Phaser.Textures.CanvasTexture | null {
  const old = scene.textures.exists(key)
    ? (scene.textures.get(key) as Phaser.Textures.CanvasTexture)
    : null;
  const g = old?.context as CanvasRenderingContext2D | undefined;
  if (old && g && old.width === canvas.width && old.height === canvas.height) {
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.drawImage(canvas, 0, 0);
    old.refresh();
    return old;
  }
  if (old) scene.textures.remove(key);
  return scene.textures.addCanvas(key, canvas);
}
