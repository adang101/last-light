/**
 * Behind the fight out of slip nine, as the jump drive counts up: the slip sliding astern, the fleet going over with its
 * lamps lit (25%), the Cradle's lamps coming back and going out for good (40%), the fleet's lights far off, fewer each
 * time one looks (from 55%), the tug letting go with two flashes of its lamps (70%), and Steadfast's towns going dark from
 * the coast inward (85%). The words for all of it are the captions of docs/prologue-script.md.
 *
 * Everything is worked out from how far the drive is, never from what came before, so a battle picked up again half way
 * has the right sky. It lies in the battle's `back`, under both ships and every word. Places are taken from the ship's own
 * layout and the screen's, so a longer hull or another camera moves it along.
 */
import type Phaser from 'phaser';
import { motionStep, reducedMotion } from '../motion';
import { toCanvas } from '../pixel/canvas';
import type { PixelBuffer } from '../pixel/buffer';
import { TUG, shipbattleKeys } from '../pixel/shipbattle';
import { FLEET_LOOKS, cradleFar, lampGlare, warship } from '../pixel/shipbattle/harbour';
import { groundDrop, steadfastGround } from '../pixel/shipbattle/worlds';
import { hash } from '../pixel/tiles';
import { ensureBattleTexture } from '../shipbattle/battleArt';
import { battleLayout, type BattleLayout } from '../shipbattle/layout';
import type { Rect } from '../colony/layout';
import type { ShipBattleScene } from '../shipbattle/ShipBattleScene';
import { textScale } from '../ui/theme';
import { viewSize } from '../ui/display';

const NEAREST = 1;
const SLICE_MS = 6;
const K = (name: string): string => `opening.harbour.${name}`;

// --- what is seen when: pure, by the drive's part `p`, 0 to 1 ----------------------------------------------------------
/** Where along its way over the fleet is, or -1. */
export const fleetAt = (p: number): number => (p < 0.25 || p > 0.39 ? -1 : (p - 0.25) / 0.14);
/** The lights of the fleet far off: sixty-one ships went out. */
export function fleetLights(p: number): number {
  if (p < 0.36) return 0;
  if (p < 0.55) return 61;
  return Math.round(38 - 27 * Math.min(1, (p - 0.55) / 0.35));
}
/** The Cradle has light: for a moment, once. */
export const cradleLit = (p: number): boolean => p >= 0.4 && p < 0.425;
/** The tug: pushing, then its lamps shown twice, then gone back. A flash and a gap are half a hundredth each. */
export const tugPushes = (p: number): boolean => p < 0.7;
export const tugFlash = (p: number): boolean =>
  p >= 0.7 && p < 0.715 && Math.floor((p - 0.7) / 0.005) % 2 === 0;
/** How many bands of towns are dark, from the coast. */
export const townsDark = (p: number): number =>
  p < 0.85 ? 0 : Math.min(4, 1 + Math.floor((p - 0.85) / 0.03));

/** Fourteen of them, in three ranks: along the way, across it (both in lengths of a cruiser), and which. */
const FLEET: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [-1.3, 0.75, 0],
  [-1.5, -0.7, 0],
  [0.5, 0.65, 1],
  [0.3, -0.6, 1],
  [-0.7, 1.35, 1],
  [-0.9, -1.25, 1],
  [-2.4, 0.1, 1],
  [-2.6, 1.3, 1],
  [1.2, 0.15, 2],
  [1, -1, 2],
  [-0.2, 1.75, 2],
  [-2.2, -1.4, 2],
  [-3.2, 0.7, 2],
];

/** Paint what the harbour needs, a slice at a time; started with the battle's own loading. */
export async function paintHarbour(scene: Phaser.Scene): Promise<void> {
  const add = (name: string, b: PixelBuffer): void => {
    if (!scene.textures.exists(K(name)))
      scene.textures.addCanvas(K(name), toCanvas(b, 1))?.setFilter(NEAREST);
  };
  let t0 = performance.now();
  const breathe = async (): Promise<void> => {
    if (performance.now() - t0 < SLICE_MS) return;
    await new Promise((r) => setTimeout(r, 0));
    t0 = performance.now();
  };
  for (let i = 0; i < FLEET_LOOKS; i++) add(`ship.${i}`, warship(i));
  add('cradle.0', cradleFar(false));
  add('cradle.1', cradleFar(true));
  add('glare', lampGlare());
  await breathe();
  const g = place(scene);
  const paint = steadfastGround(g.gw, g.gh);
  let r = paint.next();
  while (!r.done) {
    await breathe();
    r = paint.next();
  }
  add('land', r.value.land);
  for (const [i, b] of r.value.towns.entries()) {
    await breathe();
    add(`towns.${i}`, b);
  }
}

/** The sky the enemy's window leaves: on a desktop beside and under it, on a phone only what is in the Ember's own view. */
export const openSky = (lay: BattleLayout): Rect =>
  lay.kind === 'desktop' ? { x: 0, y: lay.top.h, w: lay.view.w, h: lay.view.h } : lay.ember;

/** Steadfast on this screen: its top, its size in art px, and the whole scale it is drawn at. */
function place(scene: Phaser.Scene): { s: number; top: number; gw: number; gh: number } {
  const { w, h } = viewSize(scene);
  const lay = battleLayout(w, h, textScale());
  const s = Math.max(1, Math.round(w / 720));
  // the horizon shows between the two ships
  const top =
    lay.kind === 'landscape'
      ? h * 0.55
      : lay.kind === 'desktop'
        ? lay.enemy.y + lay.enemy.h - 96
        : lay.ember.y + lay.ember.h * 0.24;
  const foot = lay.kind === 'landscape' ? h : lay.weapons.y;
  return { s, top: Math.round(top), gw: Math.ceil(w / s), gh: Math.ceil((foot - top) / s) };
}

/** Hang it in the battle's `back`. Returns what moves it, to be called every frame. */
export function harbour(
  scene: ShipBattleScene,
  back: Phaser.GameObjects.Container,
  painted: Promise<void>,
): () => void {
  const { w } = viewSize(scene);
  const { lay, window: ahead } = scene.scenery();
  const sky = openSky(lay);
  const far = scene.add.container(0, 0);
  back.add(far);
  let step: ((p: number) => void) | null = null;
  let draw: (p: number) => void;
  scene.events.once('shutdown', () => {
    step = null;
    for (const key of scene.textures.getTextureKeys())
      if (key.startsWith(K(''))) scene.textures.remove(key);
  });

  // The pieces are hung now, unpainted and unseen: what is added to a battle later belongs to its words' camera.
  far.setVisible(false);
  const waiting: [Phaser.GameObjects.Image, string][] = [];
  {
    const image = (name: string, x = 0, y = 0) => {
      const o = scene.add.image(x, y, '__DEFAULT');
      waiting.push([o, K(name)]);
      far.add(o);
      return o;
    };
    const g = place(scene);
    // --- Steadfast
    image('land', 0, g.top).setOrigin(0, 0).setScale(g.s).setAlpha(0.6);
    const towns = [0, 1, 2, 3].map((i) =>
      image(`towns.${i}`, 0, g.top).setOrigin(0, 0).setScale(g.s).setAlpha(0.6),
    );
    const wide = lay.kind === 'desktop';
    // --- the Cradle, going down behind the curve of the world, astern
    const cx = w * (wide ? 0.275 : 0.2);
    const cy = g.top + groundDrop(cx / g.s, g.gw) * g.s;
    const cradle = image('cradle.0').setOrigin(0.5, 1).setScale(g.s);
    // --- the fleet: in from astern over the slip, then away until it is only lights
    // (a phone's own window hides the sky it covers: there all this goes by over her back)
    const from = wide
      ? { x: 0.16 * w, y: lay.enemy.y + lay.enemy.h * 0.68 }
      : { x: -0.1 * w, y: sky.y + sky.h * 0.3 };
    const to =
      lay.kind === 'desktop'
        ? { x: w * 0.42, y: lay.enemy.y + lay.enemy.h * 0.24 }
        : { x: sky.x + sky.w * 0.8, y: sky.y + sky.h * 0.14 };
    const by = wide
      ? { x: (from.x + to.x) / 2, y: to.y + (from.y - to.y) * 0.35 }
      : { x: sky.x + sky.w * 0.9, y: from.y };
    const ships = FLEET.map(([, , look]) => image(`ship.${look}`).setVisible(false));
    const lights = scene.add.graphics().setPosition(to.x, to.y);
    far.add(lights);
    let shown = -1;
    // who is lost first is anybody's guess, but it is always the same one
    const order = [...Array(61).keys()].sort((a, b) => hash(a, 3, 980) - hash(b, 3, 980));
    // --- slip nine itself: two towers, which only the first of the way still has
    const towers = [true, false].map((lit, i) => {
      const key = shipbattleKeys.tower(lit);
      ensureBattleTexture(scene, key);
      const o = scene.add.image(0, sky.y, key).setOrigin(i, 0).setAlpha(0.6);
      far.add(o);
      return o;
    });
    // --- the tug
    for (let f = 0; f < TUG.frames; f++) ensureBattleTexture(scene, shipbattleKeys.tug(f));
    const tug = scene.add
      .image(0, 0, shipbattleKeys.tug(0))
      .setOrigin(TUG.ax / TUG.w, TUG.ay / TUG.h);
    far.add(tug);
    const glare = image('glare').setVisible(false);

    draw = (p) => {
      const still = reducedMotion();
      const dark = townsDark(p);
      towns.forEach((o, i) => o.setVisible(i >= dark));

      cradle
        .setTexture(K(cradleLit(p) ? 'cradle.1' : 'cradle.0'))
        .setVisible(p >= 0.2)
        .setAlpha(cradleLit(p) ? 1 : 0.7)
        .setPosition(Math.round(cx), Math.round(cy + 6 + (p - 0.2) * 16 * g.s));
      towers.forEach((o, i) => {
        o.setVisible(p < 0.35).setX(Math.round(sky.x + i * sky.w - p * w * (i === 0 ? 1.1 : 3)));
      });

      const at = fleetAt(p);
      const k = at < 0 ? 0 : still ? 0.55 : at;
      ships.forEach((o, i) => {
        o.setVisible(at >= 0);
        if (at < 0) return;
        const [along, across] = FLEET[i]!;
        // the far end of the way is far off: they close up and grow small
        const near = (1 - k) ** 1.5;
        const size = 0.28 + 1.5 * near;
        const unit = 70 * size * (wide ? 1.15 : 0.7);
        const bend = (a: number, b: number, c: number): number =>
          a * (1 - k) ** 2 + 2 * b * k * (1 - k) + c * k * k;
        const x = bend(from.x, by.x, to.x) + along * unit;
        const y = bend(from.y, by.y, to.y) + across * unit * 0.45;
        o.setPosition(Math.round(x), Math.round(y))
          .setScale(size * (wide ? 1.15 : 0.7))
          .setAlpha(0.9);
      });

      const n = fleetLights(p);
      if (n !== shown) {
        shown = n;
        lights.clear();
        // the same ships, always: one goes out, the others stand where they stood
        const across = wide ? 150 : 76;
        const dot = wide ? 2 : 1.5;
        for (let i = 0; i < 61; i++) {
          const row = i % 7;
          const col = Math.floor(i / 7) - 4;
          const x = col * (across / 9) + row * 2 + (hash(i, 1, 980) - 0.5) * 7;
          const y = (row - 3) * (across / 26) + (hash(i, 2, 980) - 0.5) * 4;
          if (order.indexOf(i) >= n) continue;
          lights
            .fillStyle(i % 5 === 0 ? 0xfff2cf : 0xf0c070, 1)
            .fillRect(Math.round(x), Math.round(y), dot, dot);
        }
      }

      const s = scene.scenery();
      const stern = scene.tugPoint();
      const span = TUG.w * s.zoom;
      const pushing = tugPushes(p);
      const past = Math.max(0, p - 0.715);
      const off = still ? 0 : Math.min(1, past / 0.07);
      tug.setVisible(p >= 0.1 && (still ? p < 0.76 : off < 1));
      if (tug.visible) {
        const frame = pushing ? motionStep(scene.time.now, 170) % 2 : 2;
        const key = shipbattleKeys.tug(frame);
        if (tug.texture.key !== key) tug.setTexture(key);
        // her stern out of view: the tug is seen in the open sky as it falls back
        const hidden = stern.x < span * 0.5 + 8 || stern.y > lay.view.y + lay.view.h - 8;
        const x = hidden
          ? wide
            ? ahead.x - span * 0.6
            : sky.x + sky.w * 0.78
          : stern.x - (pushing ? 0 : 10 * s.zoom);
        const y = hidden ? (wide ? ahead.y + ahead.h * 0.62 : g.top - 10) : stern.y;
        tug
          .setVisible(!hidden || !pushing)
          .setScale(s.zoom)
          .setPosition(
            Math.round(x - off * off * (x + span * 0.2)),
            Math.round(y + off * 26 * s.zoom),
          );
        glare
          .setVisible(tug.visible && tugFlash(p))
          .setScale(Math.max(1, s.zoom * 2.2))
          .setPosition(tug.x - (TUG.ax - 92) * s.zoom, tug.y - (TUG.ay - 11) * s.zoom);
      } else glare.setVisible(false);
    };
  }
  // a turned or resized screen builds the battle again, and the last one took its pictures with it
  const here = painted.then(() =>
    scene.textures.exists(K('land')) || !far.active ? undefined : paintHarbour(scene),
  );
  void here.then(() => {
    if (!far.active) return;
    for (const [o, key] of waiting) o.setTexture(key);
    far.setVisible(true);
    step = draw;
  });
  return () => step?.(scene.session.state.jump / 18500);
}
