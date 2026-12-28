/**
 * The battle screen's textures that are not the battle's own art: the colony's cutaway pieces, the crew and a field of
 * stars. All are painted once, before the first frame or when first needed.
 */
import type Phaser from 'phaser';
import { toCanvas } from '../pixel/canvas';
import type { PixelBuffer } from '../pixel/buffer';
import { emptyCell, liftShaft, rockCell, slab } from '../pixel/ship/cells';
import { breach, fire, wrecked } from '../pixel/ship/overlays';
import { boarders } from '../pixel/ship/defense';
import { YARD_CELLS, yardCell, yardShaft } from '../pixel/shipbattle/yardDecks';
import { ROCK_VARIANTS } from '../colony/art';

/** Phaser.Textures.FilterMode.NEAREST. */
const NEAREST = 1;

export const KEY = {
  cell: 'battle.cell',
  lift: 'battle.lift',
  slab: 'battle.slab',
  /** Hull not yet opened. */
  sealed: (v: number) => `battle.sealed.${v}`,
  /** The same before she has ever been hit: unfinished, the yard's lamps gone. */
  yard: (v: number) => `battle.yard.${v}`,
  yardShaft: 'battle.yard.shaft',
  fire: (f: number) => `battle.fire.${f}`,
  breach: (f: number) => `battle.breach.${f}`,
  boarders: (f: number) => `battle.boarders.${f}`,
  wrecked: (cells: number) => `battle.wrecked.${cells}`,
} as const;

/** A picture under its key, painted unless it is there already. */
export function prepareKey(scene: Phaser.Scene, key: string, make: () => PixelBuffer): void {
  if (scene.textures.exists(key)) return;
  scene.textures.addCanvas(key, toCanvas(make(), 1))?.setFilter(NEAREST);
}

export const FIRE_FRAMES = 4;
export const BREACH_FRAMES = 3;
export const BOARDER_FRAMES = 4;

export function prepareCutaway(scene: Phaser.Scene, widths: readonly number[]): void {
  prepareKey(scene, KEY.cell, emptyCell);
  prepareKey(scene, KEY.lift, liftShaft);
  prepareKey(scene, KEY.slab, slab);
  for (let v = 0; v < ROCK_VARIANTS; v++) prepareKey(scene, KEY.sealed(v), () => rockCell(v));
  for (let f = 0; f < FIRE_FRAMES; f++) prepareKey(scene, KEY.fire(f), () => fire(f));
  for (let f = 0; f < BREACH_FRAMES; f++) prepareKey(scene, KEY.breach(f), () => breach(f));
  for (let f = 0; f < BOARDER_FRAMES; f++) prepareKey(scene, KEY.boarders(f), () => boarders(f));
  for (const n of widths) prepareKey(scene, KEY.wrecked(n), () => wrecked(n));
}

/** Her closed decks as the slip left them. */
export function prepareYard(scene: Phaser.Scene): void {
  for (let v = 0; v < YARD_CELLS; v++) prepareKey(scene, KEY.yard(v), () => yardCell(v, false));
  prepareKey(scene, KEY.yardShaft, () => yardShaft(false));
}

/** A field of stars `w` x `h`, the same every time. */
export function starField(scene: Phaser.Scene, w: number, h: number): string {
  const key = `battle.stars.${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = '#080b15';
  g.fillRect(0, 0, w, h);
  let n = 1;
  const next = () => (n = (Math.imul(n, 48271) >>> 0) % 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < (w * h) / 2600; i++) {
    const v = next();
    g.fillStyle = v > 0.92 ? '#dfe8ff' : v > 0.6 ? '#7d8bb0' : '#39435f';
    const s = v > 0.985 ? 2 : 1;
    g.fillRect(Math.floor(next() * w), Math.floor(next() * h), s, s);
  }
  scene.textures.addCanvas(key, c);
  return key;
}
