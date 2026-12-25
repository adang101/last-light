/**
 * The board's ability effects (M4b): tile decals (overwatch, Kill Zone, domes, scorch, rebuilt cover and the targeting
 * previews), aura rings, Shield Domes, and the one-off effects of events (cast flash, scan pulse, splash, call-in, build
 * sparks, shattered shield, a Breaker's legs). Textures come from `battleFxArt`; what to show comes from `battleFxModel`.
 * Everything is cosmetic and respects reduced motion (a still flash instead of a tween).
 */
import Phaser from 'phaser';
import type { BattleState, Pos } from '../../shared/battle';
import { getUnit } from '../../shared/battle';
import type { ClassId } from '../../shared/types';
import { CLASS_COLOR } from '../soldiers/art';
import { auraFor, boardDecals } from './battleFxModel';
import type { Decal, FxCue } from './battleFxModel';
import {
  BUILD_FRAMES,
  CALL_IN_FRAMES,
  DOME_ORIGIN_Y,
  DOME,
  SPLASH_FRAMES,
  SPLASH_ORIGIN_Y,
  SPLASH,
  fxKeys,
} from './fxArt';
import type { DecalId } from './fxArt';
import type { IsoRenderer } from './IsoRenderer';
import { TILE_H, TILE_W } from './iso';
import { motionTween } from '../motion';

const DEPTH_DECAL = -480;
const DEPTH_AURA = -470;
const DEPTH_DOME = 8998;
const DEPTH_FX = 20000;
const DECAL_ALPHA = 0.85;

const tileKey = (p: Pos): string => `${p.x},${p.y}`;

export interface FxHooks {
  speed(): 'x1' | 'x2' | 'skip';
  reduceMotion(): boolean;
}

export class AbilityFx {
  private readonly decals: Phaser.GameObjects.Image[] = [];
  private readonly rings: Phaser.GameObjects.Image[] = [];
  private readonly domes: Phaser.GameObjects.Image[] = [];
  /** Decals that stay for the battle (scorch) or the turn (rebuilt cover): tile key -> decal id. */
  private readonly kept = new Map<string, DecalId>();
  private preview: Decal[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly r: IsoRenderer,
    private readonly hooks: FxHooks,
  ) {}

  private has(key: string): boolean {
    return this.scene.textures.exists(key);
  }

  private ground(p: Pos): { x: number; y: number } {
    return this.r.toWorld(p.x + 0.5, p.y + 0.5, this.r.tileTopZ(p));
  }

  private dur(ms: number): number {
    const speed = this.hooks.speed();
    if (speed === 'skip') return 0;
    return speed === 'x2' ? ms / 2 : ms;
  }

  // --- persistent layers ---------------------------------------------------------------------------------

  /** Tiles a targeting preview marks (the area an ability would affect, or where it can be aimed). */
  setPreview(decals: Decal[]): void {
    this.preview = decals;
  }

  /** Keep a decal on a tile (scorch for the battle; rebuilt cover until the next player turn). */
  keep(id: DecalId, tiles: readonly Pos[]): void {
    for (const p of tiles) this.kept.set(tileKey(p), id);
  }

  /** The next player turn starts: rebuilt cover is old news. */
  newTurn(): void {
    for (const [k, id] of this.kept) if (id === 'rebuilt') this.kept.delete(k);
  }

  /** Redraw decals, aura rings and domes from the state; call after every state change, rotation or zoom. */
  sync(state: BattleState, selectedId: string | null): void {
    const decals: Decal[] = [
      ...boardDecals(state),
      ...[...this.kept].map(([k, id]): Decal => {
        const [x, y] = k.split(',').map(Number) as [number, number];
        return { id, pos: { x, y } };
      }),
      ...this.preview,
    ];
    let n = 0;
    for (const d of decals) {
      const key = fxKeys.decal(d.id);
      if (!this.has(key)) continue;
      const img = this.pool(this.decals, n++, key, DEPTH_DECAL);
      const g = this.ground(d.pos);
      img
        .setPosition(g.x, g.y)
        .setDisplaySize(TILE_W, TILE_H)
        .setAlpha(DECAL_ALPHA)
        .setVisible(true);
    }
    this.hide(this.decals, n);

    // aura rings: the selected soldier's auras, and an enraged Bulwark's heat
    const rings: { id: ReturnType<typeof auraFor>; unit: { pos: Pos } }[] = [];
    const sel = selectedId ? getUnit(state, selectedId) : undefined;
    if (sel && sel.status === 'active') {
      for (const a of sel.abilities ?? []) {
        const au = auraFor(a);
        if (au) rings.push({ id: au, unit: sel });
      }
    }
    for (const u of state.units) {
      if (u.enraged && u.status === 'active') {
        rings.push({ id: { id: 'enraged', radius: 2 }, unit: u });
      }
    }
    let m = 0;
    for (const ring of rings) {
      if (!ring.id) continue;
      const key = fxKeys.aura(ring.id.id);
      if (!this.has(key)) continue;
      const img = this.pool(this.rings, m++, key, DEPTH_AURA);
      const g = this.ground(ring.unit.pos);
      img
        .setPosition(g.x, g.y)
        .setDisplaySize(ring.id.radius * TILE_W, ring.id.radius * TILE_H)
        .setAlpha(0.8)
        .setVisible(true);
    }
    this.hide(this.rings, m);

    // domes
    let d = 0;
    for (const dome of state.domes ?? []) {
      if (dome.turns <= 0 || !this.has(fxKeys.dome)) continue;
      const img = this.pool(this.domes, d++, fxKeys.dome, DEPTH_DOME).setOrigin(
        0.5,
        DOME_ORIGIN_Y / DOME.h,
      );
      const g = this.ground(dome.pos);
      const k = (2 * dome.radius + 1) / 3;
      img
        .setPosition(g.x, g.y)
        .setDisplaySize(DOME.w * k, DOME.h * k)
        .setAlpha(0.9)
        .setVisible(true);
    }
    this.hide(this.domes, d);
  }

  private pool(list: Phaser.GameObjects.Image[], i: number, key: string, depth: number) {
    let img = list[i];
    if (!img) {
      img = this.scene.add.image(0, 0, key).setDepth(depth);
      this.r.world.add(img);
      list[i] = img;
    }
    return img.setTexture(key);
  }

  private hide(list: Phaser.GameObjects.Image[], from: number): void {
    for (let i = from; i < list.length; i++) list[i]?.setVisible(false);
  }

  // --- one-off effects -------------------------------------------------------------------------------------

  private wait(ms: number): Promise<void> {
    const d = this.dur(ms);
    if (d <= 0) return Promise.resolve();
    return new Promise((resolve) => this.scene.time.delayedCall(d, resolve));
  }

  private spawn(key: string, at: { x: number; y: number }): Phaser.GameObjects.Image | null {
    if (!this.has(key)) return null;
    const img = this.scene.add.image(at.x, at.y, key).setDepth(DEPTH_FX);
    this.r.world.add(img);
    return img;
  }

  /** Show an image for `ms`, fading and growing it unless motion is reduced. */
  private async flashImage(
    img: Phaser.GameObjects.Image | null,
    ms: number,
    grow: number,
  ): Promise<void> {
    if (!img) return;
    const d = this.dur(ms);
    if (d <= 0) {
      img.destroy();
      return;
    }
    if (this.hooks.reduceMotion()) {
      await this.wait(Math.min(ms, 240));
      img.destroy();
      return;
    }
    await new Promise<void>((resolve) => {
      motionTween(this.scene, {
        targets: img,
        alpha: { from: 1, to: 0 },
        scaleX: img.scaleX * grow,
        scaleY: img.scaleY * grow,
        duration: d,
        onComplete: () => {
          img.destroy();
          resolve();
        },
      });
    });
  }

  /** Play a frame sequence (splash, call-in, build) in one spot. */
  private async frames(
    keys: string[],
    at: { x: number; y: number },
    origin: { x: number; y: number },
    size: { w: number; h: number },
    k: number,
    ms: number,
    onFrame?: (i: number) => void,
  ): Promise<void> {
    const img = this.spawn(keys[0] as string, at);
    if (!img) {
      for (let i = 0; i < keys.length; i++) onFrame?.(i);
      return;
    }
    img.setOrigin(origin.x, origin.y).setDisplaySize(size.w * k, size.h * k);
    const still = this.hooks.reduceMotion();
    const list = still ? [keys[Math.floor(keys.length / 2)] as string] : keys;
    for (let i = 0; i < list.length; i++) {
      if (this.has(list[i] as string)) img.setTexture(list[i] as string);
      onFrame?.(i);
      await this.wait(still ? 220 : ms);
    }
    img.destroy();
  }

  /** Play the effect of one cue. `state` is the state after the action (positions are final). */
  async play(cue: FxCue, state: BattleState, lastTarget: string | null): Promise<void> {
    const r = this.r;
    switch (cue.kind) {
      case 'cast': {
        const s = r.sprites.get(cue.unitId);
        if (!s) return;
        const img = this.spawn(fxKeys.cast, { x: s.x, y: s.y + s.chestY });
        if (!img) return;
        const u = getUnit(state, cue.unitId);
        const tint = u ? CLASS_COLOR[u.defId as ClassId] : undefined;
        if (tint !== undefined) img.setTint(tint);
        img.setDisplaySize(40, 40);
        await this.flashImage(img, 380, 1.7);
        return;
      }
      case 'scan': {
        const s = r.sprites.get(cue.unitId);
        if (!s) return;
        const img = this.spawn(fxKeys.scanPulse, { x: s.x, y: s.y });
        if (!img) return;
        const w = 13 * TILE_W;
        const h = 13 * TILE_H;
        img.setDisplaySize(this.hooks.reduceMotion() ? w : 8, this.hooks.reduceMotion() ? h : 4);
        const d = this.dur(600);
        if (d <= 0 || this.hooks.reduceMotion()) {
          await this.wait(240);
          img.destroy();
          return;
        }
        await new Promise<void>((resolve) => {
          motionTween(this.scene, {
            targets: { k: 0 },
            k: 1,
            duration: d,
            ease: 'Cubic.easeOut',
            onUpdate: (tw: Phaser.Tweens.Tween) => {
              const k = tw.getValue() ?? 0;
              img.setDisplaySize(Math.max(8, w * k), Math.max(4, h * k)).setAlpha(1 - k * 0.9);
            },
            onComplete: () => {
              img.destroy();
              resolve();
            },
          });
        });
        return;
      }
      case 'dome':
        // the dome sprite itself is drawn from `state.domes` by `sync`; the cast flash already played
        await this.wait(250);
        return;
      case 'build': {
        const g = this.ground(cue.pos);
        await this.frames(
          Array.from({ length: BUILD_FRAMES }, (_, i) => fxKeys.build(i)),
          g,
          { x: 0.5, y: 0.8 },
          { w: 80, h: 72 },
          1,
          110,
        );
        return;
      }
      case 'rebuilt':
        this.keep('rebuilt', [cue.pos]);
        return;
      case 'callin': {
        await Promise.all(
          cue.unitIds.map(async (id) => {
            const s = r.sprites.get(id);
            const u = getUnit(state, id);
            if (!s || !u) return;
            s.setVisible(false);
            const g = this.ground(u.pos);
            await this.frames(
              Array.from({ length: CALL_IN_FRAMES }, (_, i) => fxKeys.callIn(i)),
              g,
              { x: 0.5, y: 1 },
              { w: 96, h: 200 },
              1,
              120,
              (i) => {
                if (i === 1) s.setVisible(true);
              },
            );
            s.setVisible(true);
            this.keep('drop_zone', [u.pos]);
            this.scene.time.delayedCall(this.dur(900) || 1, () => {
              this.kept.delete(tileKey(u.pos));
              this.sync(state, null);
            });
          }),
        );
        return;
      }
      case 'legs': {
        const s = r.sprites.get(cue.unitId);
        if (!s) return;
        const img = this.spawn(fxKeys.legSparks, { x: s.x, y: s.y });
        img?.setOrigin(0.5, 0.75);
        await this.flashImage(img, 450, 1.2);
        return;
      }
      case 'enrage':
        await this.wait(200);
        return;
      case 'shatter': {
        const s = r.sprites.get(cue.unitId);
        if (!s) return;
        await this.flashImage(
          this.spawn(fxKeys.shieldShatter, { x: s.x, y: s.y + s.chestY }),
          380,
          1.4,
        );
        return;
      }
      case 'splash': {
        const centre =
          (lastTarget ? getUnit(state, lastTarget)?.pos : undefined) ??
          getUnit(state, cue.targetIds[0] ?? '')?.pos ??
          getUnit(state, cue.unitId)?.pos;
        if (!centre) return;
        const tiles: Pos[] = [];
        for (let y = centre.y - 1; y <= centre.y + 1; y++)
          for (let x = centre.x - 1; x <= centre.x + 1; x++)
            if (state.grid.tiles[y]?.[x] !== undefined) tiles.push({ x, y });
        // the turn before, the landing was marked; the marker shows for a beat, then the blast
        this.setPreview(tiles.map((pos) => ({ id: 'mortar_target', pos })));
        this.sync(state, null);
        await this.wait(350);
        this.setPreview([]);
        await this.frames(
          Array.from({ length: SPLASH_FRAMES }, (_, i) => fxKeys.splash(i)),
          this.ground(centre),
          { x: 0.5, y: SPLASH_ORIGIN_Y / SPLASH.h },
          { w: SPLASH.w, h: SPLASH.h },
          1,
          90,
        );
        this.keep('scorch', tiles);
        this.sync(state, null);
        return;
      }
    }
  }
}
