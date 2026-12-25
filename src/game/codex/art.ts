/** The Codex's pictures of the units met (M4h): one frame of the battle's own pixel unit, made while its page shows. */
import { PIXEL_UNITS, unitFrame, type PixelUnitKind } from '../pixel/units';
import { toCanvas } from '../pixel/canvas';

const NEAREST = 1;
/** The tallest a unit stands on its page, in CSS px. */
const BOX = 96;

export const unitPictureKey = (id: string): string => `codex.unit.${id}`;

export const unitPictureSize = (id: string): { w: number; h: number } => {
  const cell = PIXEL_UNITS[id as PixelUnitKind].cell;
  const k = Math.min(BOX / cell.w, BOX / cell.h);
  return { w: Math.round(cell.w * k), h: Math.round(cell.h * k) };
};

export function ensureUnitPicture(scene: Phaser.Scene, id: string, dpr: number): boolean {
  const key = unitPictureKey(id);
  if (scene.textures.exists(key)) return true;
  const spec = PIXEL_UNITS[id as PixelUnitKind];
  if (!spec) return false;
  const size = unitPictureSize(id);
  const scale = Math.max(1, Math.round((size.w * dpr) / spec.cell.w));
  const tex = scene.textures.addCanvas(
    key,
    toCanvas(unitFrame(spec, 'SE', 'idle', 0), scale) as HTMLCanvasElement,
  );
  tex?.setFilter(NEAREST);
  return true;
}

export function releaseUnitPicture(scene: Phaser.Scene, id: string): void {
  const key = unitPictureKey(id);
  if (scene.textures.exists(key)) scene.textures.remove(key);
}
