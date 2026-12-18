/**
 * The style test's hero shot: a 6 x 6 patch of Eden with cover, three Marines and two Sentinels,
 * composed at 1x with the battle's painter order (grid x + y, nearer drawn later).
 */
import { PixelBuffer } from './buffer';
import { SENTINEL_ANCHOR, sentinelFrame } from './aegis';
import { UNIT_ANCHOR, soldierFrame, type Facing, type SoldierPose } from './soldier';
import { gridPx, paintGround, propSprite, shadow, type PropKind } from './tiles';

export const PATCH_N = 6;

interface Placed {
  depth: number;
  draw: (b: PixelBuffer, ox: number, oy: number) => void;
}

function prop(kind: PropKind, gx: number, gy: number): Placed {
  return {
    depth: gx + gy,
    draw(b, ox, oy) {
      const s = propSprite(kind);
      const p = gridPx(gx, gy);
      b.blit(s.buf, Math.round(ox + p.x - s.ax), Math.round(oy + p.y - s.ay));
    },
  };
}

function marine(gx: number, gy: number, f: Facing, pose: SoldierPose, frame = 0): Placed {
  return {
    depth: gx + gy + 0.01,
    draw(b, ox, oy) {
      const p = gridPx(gx, gy);
      const x = Math.round(ox + p.x);
      const y = Math.round(oy + p.y);
      if (pose !== 'downed') shadow(b, x + 0.5, y + 0.5, 11, 5);
      else shadow(b, x + 0.5, y - 2.5, 17, 8);
      b.blit(soldierFrame(f, pose, frame), x - UNIT_ANCHOR.x, y - UNIT_ANCHOR.y);
    },
  };
}

function sentinel(gx: number, gy: number, f: Facing, frame = 0): Placed {
  return {
    depth: gx + gy + 0.01,
    draw(b, ox, oy) {
      const p = gridPx(gx, gy);
      const x = Math.round(ox + p.x);
      const y = Math.round(oy + p.y);
      shadow(b, x + 0.5, y + 0.5, 12, 6);
      b.blit(sentinelFrame(f, frame), x - SENTINEL_ANCHOR.x, y - SENTINEL_ANCHOR.y);
    },
  };
}

/** Compose the patch. `frame` advances the idle loops (for the lab's animation). */
export function battlePatch(frame = 0): PixelBuffer {
  const g = paintGround(PATCH_N, 3);
  const items: Placed[] = [
    prop('wall', 3, 2),
    prop('barrier', 4.5, 2.2),
    prop('rocks', 0.5, 1.5),
    prop('crates', 1.5, 3.5),
    prop('pylon', 0.5, 0.5),
    sentinel(2.5, 0.5, 'S', frame),
    sentinel(4.5, 0.5, 'SW', (frame + 2) % 4),
    marine(2.5, 2.6, 'NE', 'aim'),
    marine(4.5, 2.9, 'N', 'aim'),
    marine(1.5, 4.5, 'E', 'idle', frame),
    marine(3.6, 4.2, 'E', 'downed', frame % 2),
    marine(5.5, 4.5, 'NE', 'idle', (frame + 1) % 4),
  ];
  items.sort((a, b) => a.depth - b.depth);
  for (const it of items) it.draw(g.buf, g.ox, g.oy);
  return g.buf;
}
