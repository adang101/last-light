/** What can be wrong with a laid-out screen: words or buttons off it, on top of each other, cut or too small. */
import { Button } from '../../src/game/ui/Button';
import { HudButton } from '../../src/game/battle/HudButton';
import { Obj, Text, type FakeScene, type Rect } from './fakePhaser';

const SLACK = 1.5;

const overlap = (a: Rect, b: Rect): boolean =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > SLACK &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > SLACK;

const inside = (a: Rect, outer: Rect): boolean =>
  a.x >= outer.x - SLACK &&
  a.y >= outer.y - SLACK &&
  a.x + a.w <= outer.x + outer.w + SLACK &&
  a.y + a.h <= outer.y + outer.h + SLACK;

const isButton = (o: Obj): boolean =>
  (o as unknown) instanceof Button || (o as unknown) instanceof HudButton;

const ownerButton = (o: Obj): Obj | null => {
  for (let p: Obj | null = o; p; p = p.parentContainer) if (isButton(p)) return p;
  return null;
};

const box = (o: Obj): Rect => {
  if (!isButton(o)) return o.bounds();
  const b = o.bounds();
  // a Button is centred on its position, a HudButton hangs from it
  return (o as unknown) instanceof Button ? { ...b, x: b.x - b.w / 2, y: b.y - b.h / 2 } : b;
};

const name = (o: Obj): string => {
  const t = (o as unknown) instanceof Text ? (o as Text) : labelOf(o);
  const r = box(o);
  return `${isButton(o) ? 'button' : 'text'} "${(t?.text ?? '').slice(0, 30)}" @${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.w)}x${Math.round(r.h)}`;
};

const labelOf = (o: Obj): Text | undefined =>
  (o as unknown as { list?: Obj[] }).list?.find((c): c is Text => c instanceof Text);

/** Every problem with what is showing on a screen of `w` by `h`. */
export function audit(scene: FakeScene, w: number, h: number): string[] {
  const screen = { x: 0, y: 0, w, h };
  const out: string[] = [];
  const shown = scene.all.filter((o) => o.shown);
  const covers = shown.filter((o) => o.opaque);
  // what has scrolled under a solid cover is not on screen
  const covered = (o: Obj): boolean =>
    covers.some((c) => c.depth > o.depth && overlap(c.bounds(), box(o)));
  const buttons = shown.filter((o) => isButton(o) && !covered(o));
  const texts = shown.filter(
    (o): o is Text =>
      o instanceof Text && o.text !== '' && (ownerButton(o) !== null || !covered(o)),
  );
  for (const o of [...buttons, ...texts]) {
    if (!inside(box(o), screen)) out.push(`off screen: ${name(o)}`);
  }
  for (const b of buttons) {
    const r = box(b);
    if (r.w < 44 - SLACK || r.h < 44 - SLACK) out.push(`too small: ${name(b)}`);
    for (const c of (b as unknown as { list: Obj[] }).list) {
      if (c instanceof Text && c.text && c.shown && !inside(c.bounds(), r))
        out.push(`label outside its button: ${name(b)} (${Math.round(c.displayWidth)} wide)`);
    }
  }
  const items = [...buttons, ...texts.filter((t) => !ownerButton(t))];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (overlap(box(items[i]!), box(items[j]!)))
        out.push(`overlap: ${name(items[i]!)} / ${name(items[j]!)}`);
    }
  }
  for (const t of texts) if (t.cut) out.push(`cut: ${name(t)}`);
  return out;
}
