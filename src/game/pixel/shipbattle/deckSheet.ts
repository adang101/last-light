/** K3 gallery: the hangar deck painted whole, with bars where the enemies and the squad stand. Development only. */
import { HANGAR_DECK } from '../../../data/maps';
import { parseMap } from '../../../shared/battle';
import { propPiece } from '../boardProps';
import { hangarTheme } from '../boardThemes';
import { PixelBuffer } from '../buffer';
import { paintSurfacePatch, patchIndex } from '../ground';
import { ALERT, GREEN, VISOR } from '../palette';

export function hangarDeckSheet(rot: 0 | 1 | 2 | 3 = 0): PixelBuffer {
  const {
    width: w,
    height: h,
    tiles,
  } = { width: 32, height: 20, tiles: parseMap(HANGAR_DECK).tiles };
  const theme = hangarTheme();
  const [vw, vh] = rot % 2 ? [h, w] : [w, h];
  /** The map tile seen at view tile (x, y). */
  const src = (x: number, y: number): [number, number] =>
    rot === 0
      ? [x, y]
      : rot === 1
        ? [y, h - 1 - x]
        : rot === 2
          ? [w - 1 - x, h - 1 - y]
          : [w - 1 - y, x];
  const ox = vh * 32 + 32;
  const oy = 90;
  const b = new PixelBuffer((w + h) * 32 + 64, (w + h) * 16 + 120);
  const patches = new Map<string, PixelBuffer>();
  for (let y = 0; y < vh; y++)
    for (let x = 0; x < vw; x++) {
      const flat = theme.surface?.(...src(x, y));
      const t =
        rot % 2 && (flat === 'deck_rail' || flat === 'deck_walk') ? (`${flat}_v` as const) : flat;
      if (!t) continue;
      const p = patches.get(t) ?? paintSurfacePatch(t);
      patches.set(t, p);
      const cx = ox + (x - y) * 32;
      const cy = oy + (x + y) * 16;
      for (let j = 0; j < 32; j++) {
        const half = j < 16 ? (j + 1) * 2 : (32 - j) * 2;
        for (let i = -half; i < half; i++)
          b.set(cx + i, cy + j, p.px[patchIndex(cx + i - ox, cy + j - oy)] as number);
      }
    }
  const units = [
    ...HANGAR_DECK.pods.flatMap((p) =>
      p.units.map((u) => ({ ...u.pos, c: (u.defId === 'mote' ? ALERT : VISOR)[2] as number })),
    ),
    ...HANGAR_DECK.soldierSpawns.map((s) => ({ ...s, c: GREEN[2] as number })),
  ];
  for (let s = 0; s < vw + vh; s++)
    for (let x = 0; x < vw; x++) {
      const y = s - x;
      if (y < 0 || y >= vh) continue;
      const [mx, my] = src(x, y);
      const tile = tiles[my]?.[mx];
      const cx = ox + (x - y) * 32;
      const cy = oy + (x + y) * 16;
      const piece = tile && theme.piece?.(tile, mx, my, rot);
      const m = piece ? /^p:(.*):(\d)$/.exec(piece.frame) : null;
      if (m) {
        const q = propPiece(m[1] as Parameters<typeof propPiece>[0], Number(m[2]) as 0 | 1 | 2 | 3);
        b.blit(q.buf, cx - q.ax, cy + 16 - q.ay);
      }
      for (const u of units) if (u.x === mx && u.y === my) b.rect(cx - 4, cy - 6, 8, 20, u.c);
    }
  return b;
}
