/**
 * The pictures of what stands in a Hangar (pixel/ship/hangarCraft.ts) and of the rack or cradle under it, painted the first
 * time each is needed: most colonies never hold most of them. The same pixels in every colony art source.
 */
import type Phaser from 'phaser';
import { toCanvas } from '../pixel/canvas';
import { craftOf, hangarFitting, type Fitting, type Load } from '../pixel/ship/tallHangar';
import type { PixelBuffer } from '../pixel/buffer';

/** Phaser.Textures.FilterMode.NEAREST (a literal so the module stays light). */
const NEAREST = 1;

type Wanted = { kind: 'craft'; load: Load } | { kind: 'fitting'; fitting: Fitting };

export function hangarPictureKey(f: Wanted): string {
  if (f.kind === 'fitting') return `colony.hangar.${f.fitting}`;
  const l = f.load;
  if (l.kind === 'kindling') return `colony.hangar.kindling.${l.n}.${l.state}`;
  const look = l.kind === 'flint' ? `.${l.look ?? 0}` : '';
  return `colony.hangar.${l.kind}${look}.${l.repair ? 'repair' : 'ready'}`;
}

const fittings = new Map<Fitting, PixelBuffer>();

/** A picture's size and foot, and how to put it among the scene's textures. */
export function hangarPicture(f: Wanted) {
  let pic: { buf: PixelBuffer; ax: number; ay: number };
  if (f.kind === 'craft') pic = craftOf(f.load);
  else {
    const buf = fittings.get(f.fitting) ?? hangarFitting(f.fitting);
    fittings.set(f.fitting, buf);
    pic = { buf, ax: 0, ay: 0 };
  }
  const { buf, ax, ay } = pic;
  return {
    w: buf.w,
    h: buf.h,
    ax,
    ay,
    register: (scene: Phaser.Scene): void => {
      const key = hangarPictureKey(f);
      if (!scene.textures.exists(key))
        scene.textures.addCanvas(key, toCanvas(buf))?.setFilter(NEAREST);
    },
  };
}
