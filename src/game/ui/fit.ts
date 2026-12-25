/** Words in a box that cannot grow (a tab, a HUD button): shrunk to fit, never below their size at 100% text. */
import type Phaser from 'phaser';
import { textScale } from './theme';

export function fitText(text: Phaser.GameObjects.Text, maxW: number): void {
  const w = text.setScale(1).width;
  if (w > maxW) text.setScale(Math.max(Math.min(1, 1 / textScale()), maxW / w));
}

/** With large text a paragraph is paged a sentence at a time; otherwise it stays whole. */
export const pageBlocks = (lines: readonly string[]): string[] =>
  textScale() > 1 ? lines.flatMap((line) => line.split(/(?<=[.!?:])\s+/)) : [...lines];
