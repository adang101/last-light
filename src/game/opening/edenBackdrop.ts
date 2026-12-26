/**
 * Eden behind the fight with the Vigil's picket: the world she has come to, its horizon between the two ships, dim enough
 * that ships and labels stay clear. It lies in the battle's `back`, as the harbour does (./harbour.ts), and stands still:
 * nothing about it changes in the time a battle takes.
 */
import type Phaser from 'phaser';
import { toCanvas } from '../pixel/canvas';
import { EDEN_TOP, edenReveal } from '../pixel/shipbattle/worlds';
import { battleLayout } from '../shipbattle/layout';
import type { ShipBattleScene } from '../shipbattle/ShipBattleScene';
import { viewSize } from '../ui/display';
import { textScale } from '../ui/theme';

const NEAREST = 1;
const KEY = 'opening.eden';
/** Bright cloud behind white words: under half. */
export const EDEN_DIM = 0.42;

export interface EdenPlace {
  /** Whole screen px an art px. */
  s: number;
  /** The picture's corner on the screen, and its size in art px. */
  y: number;
  gw: number;
  gh: number;
}

/** Where Eden is on a screen: her horizon in the gap between the ships, the ground down to the foot of the ship's view. */
export function edenPlace(w: number, h: number, text: number): EdenPlace {
  const lay = battleLayout(w, h, text);
  const s = Math.max(1, Math.round(w / 720));
  const top =
    lay.kind === 'landscape'
      ? h * 0.26
      : lay.enemy.y + lay.enemy.h - (lay.kind === 'desktop' ? 150 : 40);
  const foot = lay.kind === 'landscape' ? h : lay.weapons.y;
  // the picture has sky over the world: so much of it goes above the horizon
  const gh = Math.ceil((foot - top) / s / (1 - EDEN_TOP));
  return { s, y: Math.round(top - gh * EDEN_TOP * s), gw: Math.ceil(w / s), gh };
}

/** Hang it in the battle's `back`, and paint it once the battle's first frame is up. */
export function edenBehind(scene: ShipBattleScene, back: Phaser.GameObjects.Container): void {
  const { w, h } = viewSize(scene);
  const at = edenPlace(w, h, textScale());
  // hung now, unpainted and unseen: what is added to a battle later belongs to its words' camera
  const image = scene.add
    .image(0, at.y, '__DEFAULT')
    .setOrigin(0, 0)
    .setAlpha(EDEN_DIM)
    .setVisible(false);
  back.add(image);
  const timer = setTimeout(() => {
    if (!image.active) return;
    if (scene.textures.exists(KEY)) scene.textures.remove(KEY);
    const b = edenReveal({ w: at.gw, h: at.gh, stage: 2, bare: true });
    scene.textures.addCanvas(KEY, toCanvas(b, 1))?.setFilter(NEAREST);
    image.setTexture(KEY).setScale(at.s).setVisible(true);
  }, 0);
  scene.events.once('shutdown', () => {
    clearTimeout(timer);
    if (scene.textures.exists(KEY)) scene.textures.remove(KEY);
  });
}
