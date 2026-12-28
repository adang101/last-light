/**
 * The pictures of what stands in a Hangar (pixel/ship/hangarCraft.ts) and of the dock under it, painted the first
 * time each is needed: most colonies never hold most of them. The same pixels in every colony art source.
 */
import type Phaser from 'phaser';
import { toCanvas } from '../pixel/canvas';
import { craftOf, hangarFitting, type Fitting, type Load } from '../pixel/ship/tallHangar';
import type { Craft } from '../pixel/ship/hangarCraft';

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

const fittings = new Map<Fitting, Craft>();

/** A picture's size and foot, and how to put it among the scene's textures. */
export function hangarPicture(f: Wanted) {
  let pic: Craft;
  if (f.kind === 'craft') pic = craftOf(f.load);
  else {
    pic = fittings.get(f.fitting) ?? hangarFitting();
    fittings.set(f.fitting, pic);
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
