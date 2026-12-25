import Phaser from 'phaser';
import { t } from '../../i18n';
import {
  describeEvent,
  getUnit,
  isTileVisible,
  type BattleEvent,
  type BattleState,
  type Pos,
  type ShotEvent,
  unitLabel,
} from '../../shared/battle';
import type { SpeedMode } from './BattleHud';
import type { AbilityFx } from './AbilityFx';
import { cuesFor, statusIds, unitArtKind, unitPixelKind } from './battleFxModel';
import { IsoRenderer, standHeight } from './IsoRenderer';
import type { UnitSprite } from './UnitSprite';
import {
  HULL_BOX,
  PLOUGH_CORE,
  PLOUGH_LEG,
  PLOUGH_STEP_MS,
  PLOUGH_WINDUP_MS,
  coreExposed,
  isPlough,
  mortarMark,
  strideOf,
} from './ploughRig';
import { arcPoint, ploughBearing } from './landmark';
import { knownLandmarks } from '../../shared/battle/plough';
import { motionTween } from '../motion';

/** How long the mortar's traced arc stays up, and how long the camera takes to follow the shell. */
const TRACE_HOLD_MS = 2000;
const TRACE_FLIGHT_MS = 700;

export interface EventPlayerHooks {
  speed(): SpeedMode;
  reduceMotion(): boolean;
  log(line: string): void;
  /** M4k: what a pod's appearance says instead of "Contact", or null. */
  contact?(podId: string): string | null;
  banner(text: string): void;
  /** A line over the board for a moment; absent in tests. */
  notice?(text: string): void;
  alive(): boolean;
  /** The ability effects of the board (decals, domes, one-off effects); absent in tests. */
  fx?(): AbilityFx | null;
}

/**
 * Plays engine events one after another: movement along the path, tracer shots, floating numbers,
 * shield breaks, downed/death, overwatch, pod contact. Everything here is cosmetic; the caller
 * snaps all sprites to the final state when it is done, so skipping can never desync the board.
 */
export class EventPlayer {
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly renderer: IsoRenderer,
    private readonly hooks: EventPlayerHooks,
  ) {}

  /** Milliseconds after speed and reduce-motion scaling (0 = apply instantly). */
  private dur(ms: number): number {
    const speed = this.hooks.speed();
    if (speed === 'skip') return 0;
    let d = speed === 'x2' ? ms / 2 : ms;
    if (this.hooks.reduceMotion()) d = Math.min(d, 120) * 0.5;
    return d;
  }

  /** A pause for the eye: kept under reduced motion (nothing moves in it), dropped at Skip. */
  private hold(ms: number): Promise<void> {
    if (this.hooks.speed() === 'skip') return Promise.resolve();
    return new Promise((resolve) => this.scene.time.delayedCall(ms, resolve));
  }

  private wait(ms: number): Promise<void> {
    const d = this.dur(ms);
    if (d <= 0) return Promise.resolve();
    return new Promise((resolve) => this.scene.time.delayedCall(d, resolve));
  }

  private tween(
    config: Phaser.Types.Tweens.TweenBuilderConfig,
    ms: number,
    apply: () => void,
  ): Promise<void> {
    const d = this.dur(ms);
    if (d <= 0 || this.hooks.reduceMotion()) {
      apply();
      return d > 0 ? this.wait(ms) : Promise.resolve();
    }
    return new Promise((resolve) => {
      motionTween(this.scene, { ...config, duration: d, onComplete: () => resolve() });
    });
  }

  async play(before: BattleState, after: BattleState, events: BattleEvent[]): Promise<void> {
    const seen = (p: Pos) => isTileVisible(before, p) || isTileVisible(after, p);
    let lastTarget: string | null = null;
    let erased: Pos[] = [];
    this.events = events;
    this.strode.clear();
    for (const e of events) {
      if (!this.hooks.alive()) return;
      if (e.type === 'shot') lastTarget = e.targetId;
      if (e.type === 'cover_destroyed') erased = e.tiles;
      if (e.type === 'splash' && getUnit(after, e.unitId)?.defId === PLOUGH_CORE)
        this.mark = lastTarget = mortarMark(after, e.targetIds, erased);
      const line = describeEvent(after, e, t, (id) => this.nameFor(id, before, after, seen));
      const hideLine =
        e.type === 'moved' &&
        getUnit(after, e.unitId)?.team === 'enemy' &&
        !e.path.some((p) => seen(p));
      // the machine walks as one: its core speaks for the legs
      const legLine = e.type === 'moved' && getUnit(after, e.unitId)?.defId === PLOUGH_LEG;
      if (line && !hideLine && !legLine) this.hooks.log(line);
      await this.handle(e, before, after, seen);
      const fx = this.hooks.fx?.() ?? null;
      if (fx) {
        for (const cue of cuesFor(e, after)) {
          const who = cue.kind === 'splash' ? cue.unitId : 'unitId' in cue ? cue.unitId : null;
          // effects of units in the fog are not shown (they would give the unit away)
          const at = who ? getUnit(after, who) : undefined;
          // (the Plough is a known place: what its mortar does is shown)
          const known = knownLandmarks(before).some((l) => l.unitId === who);
          if (at && at.team === 'enemy' && !known && !this.isSeen(at.id, before, after, seen))
            continue;
          await fx.play(cue, after, lastTarget);
        }
      }
      if (e.type === 'turret_built') this.sprite(e.turretId)?.setVisible(true);
    }
  }

  private events: readonly BattleEvent[] = [];
  /** Who the Plough's mortar is falling on. */
  private mark: string | null = null;
  /** Moves already shown as part of the Plough's stride. */
  private readonly strode = new Set<BattleEvent>();

  /** The Plough walks: all its parts together, a tile at a time, the hull looking where it goes. */
  private async walkPlough(
    e: BattleEvent,
    after: BattleState,
    seen: (p: Pos) => boolean,
  ): Promise<void> {
    if (this.strode.has(e)) return;
    const moves = strideOf(after, this.events, e);
    const parts = moves.flatMap((m) => {
      this.strode.add(m);
      const s = this.sprite(m.unitId);
      const to = m.path[m.path.length - 1];
      return s && to ? [{ s, from: m.from, to }] : [];
    });
    const lead = parts.find((q) => q.s.defId === PLOUGH_CORE) ?? parts[0];
    if (!lead) return;
    const shown = parts.some((q) => seen(q.from) || seen(q.to));
    const place = (k: number): void => {
      for (const q of parts) {
        q.s.gx = q.from.x + 0.5 + (q.to.x - q.from.x) * k;
        q.s.gy = q.from.y + 0.5 + (q.to.y - q.from.y) * k;
      }
    };
    // The core is known wherever it stands: it walks as a shape when out of sight, and the camera stays put.
    const core = lead.s.defId === PLOUGH_CORE ? lead : null;
    for (const q of parts) q.s.setVisible(q === core || seen(q.to) || (shown && seen(q.from)));
    core?.s.setSilhouette(!shown);
    if (shown || core) {
      lead.s.faceToward(lead.to.x + 0.5, lead.to.y + 0.5);
      const at = this.renderer.toWorld(lead.to.x + 0.5, lead.to.y + 0.5, 0);
      if (shown) await this.panIntoView({ x: at.x, y: at.y - 60 }, 260);
      const tiles = Math.max(Math.abs(lead.to.x - lead.from.x), Math.abs(lead.to.y - lead.from.y));
      await this.tween(
        {
          targets: { k: 0 },
          k: 1,
          ease: 'Sine.easeInOut',
          onUpdate: (tw: Phaser.Tweens.Tween) => place(tw.getValue() ?? 0),
        },
        tiles * PLOUGH_STEP_MS,
        () => place(1),
      );
    }
    place(1);
    for (const q of parts) {
      q.s.gz = standHeight(after.grid.tiles[q.to.y]?.[q.to.x] ?? 'open');
      q.s.setSilhouette(q === core && !seen(q.to));
      q.s.setVisible(q === core || seen(q.to));
      if (shown && q.s !== lead.s && q.s.visible)
        void this.renderer.burst(this.renderer.toWorld(q.s.gx, q.s.gy, 0), 0xbb8a5e, 26, 320);
    }
    if (shown) await this.wait(160);
  }

  /** The Plough's mortar: the hull turns to its mark, the tube lays and fires. */
  private async layMortar(core: UnitSprite, mark: string | null): Promise<void> {
    const t0 = mark ? this.sprite(mark) : undefined;
    if (t0) core.faceToward(t0.gx, t0.gy);
    core.laying = true;
    await this.wait(PLOUGH_WINDUP_MS);
    core.laying = false;
    core.aiming = true;
    const mouth = { x: core.x, y: core.y - HULL_BOX.top };
    if (this.dur(1) > 0)
      void this.renderer.tracer(mouth, { x: mouth.x + 14, y: mouth.y - 190 }, 0x7ff0e2, 240);
    await this.wait(320);
    core.aiming = false;
  }

  /**
   * A mortar fired from out of sight is traced home: its arc drawn from the machine to where it falls, the camera
   * following the shell down, and the bearing said in words.
   */
  private async traceMortar(
    core: UnitSprite,
    mark: string | null,
    before: BattleState,
  ): Promise<void> {
    const r = this.renderer;
    const to = mark ? this.sprite(mark) : undefined;
    if (!to) return;
    const bearing = ploughBearing(before);
    const from = { x: core.x, y: core.y - HULL_BOX.top };
    const end = { x: to.x, y: to.y - 12 };
    if (bearing) {
      const line = t('battle.plough.fire_from', {
        count: bearing.dist,
        dir: t(`battle.dir.${bearing.dir}`),
      });
      this.hooks.log(line);
      this.hooks.notice?.(line);
    }
    await this.panIntoView(from, 280, true);
    await this.hold(350);
    const lift = 90;
    r.trace(from, end, lift, TRACE_HOLD_MS);
    await this.tween(
      {
        targets: { k: 0 },
        k: 1,
        ease: 'Sine.easeInOut',
        onUpdate: (tw: Phaser.Tweens.Tween) => {
          if (!this.hooks.reduceMotion()) r.panTo(arcPoint(from, end, tw.getValue() ?? 0, 0));
        },
      },
      TRACE_FLIGHT_MS,
      () => undefined,
    );
    await this.panIntoView(end, 0, true);
    await this.hold(550);
  }

  /** A part of the Plough breaks and stays on the board; the core brings what still stands down with it. */
  private async fellPlough(s: UnitSprite, after: BattleState): Promise<void> {
    if (s.wrecked) return;
    const r = this.renderer;
    const still = this.hooks.reduceMotion();
    const snap = async (leg: UnitSprite): Promise<void> => {
      void r.burst({ x: leg.x, y: leg.y - 40 }, 0xffa23a, 40, 380);
      if (!still && this.dur(1) > 0)
        motionTween(this.scene, {
          targets: leg,
          fxX: { from: 6, to: 0 },
          duration: this.dur(260),
          ease: 'Bounce.easeOut',
        });
      await this.wait(260);
      leg.status = 'dead';
      leg.redraw();
      void r.burst({ x: leg.x, y: leg.y - 8 }, 0xbb8a5e, 46, 420);
    };
    if (s.defId === PLOUGH_LEG) {
      await snap(s);
      const core = [...r.sprites.values()].find((c) => c.defId === PLOUGH_CORE && !c.wrecked);
      if (core?.pixelKind === 'plough_core' && coreExposed(after)) {
        this.refreshLook(core.unitId, after);
        if (core.visible) {
          void r.floatText(core.gx, core.gy, core.gz + 2, t('battle.float.core_open'), '#ffb06a', {
            size: 18,
            ms: 1300,
          });
          void r.burst({ x: core.x, y: core.y - 92 }, 0xffa23a, 60, 520);
        }
        await this.wait(500);
      }
      return;
    }
    const legs = [...r.sprites.values()].filter((l) => l.defId === PLOUGH_LEG && !l.wrecked);
    const ground = { x: s.x, y: s.y };
    void r.burst({ x: s.x, y: s.y - 92 }, 0xffa23a, 80, 520);
    await this.wait(360);
    for (const l of legs) void snap(l);
    await this.tween({ targets: s, fall: 70, ease: 'Quad.easeIn' }, 520, () => {
      s.fall = 0;
    });
    s.fall = 0;
    s.status = 'dead';
    s.redraw();
    for (const dx of [-34, 0, 34])
      void r.burst({ x: ground.x + dx, y: ground.y - 6 + Math.abs(dx) / 6 }, 0xbb8a5e, 64, 620);
    await this.wait(520);
  }

  /** Put a sprite's art and markers back in line with the state it is in after the event (cloak, rage, legs). */
  private refreshLook(id: string, after: BattleState): void {
    const s = this.sprite(id);
    const u = getUnit(after, id);
    if (!s || !u) return;
    s.setLook(unitArtKind(u), unitPixelKind({ ...u, hp: s.hp }, coreExposed(after)));
    s.setStatuses(statusIds(u));
  }

  /** A unit the squad can currently see (or is part of). Fog-hidden enemies are not. */
  private isSeen(id: string, before: BattleState, after: BattleState, seen: (p: Pos) => boolean) {
    const u = getUnit(after, id) ?? getUnit(before, id);
    if (!u) return false;
    if (u.team === 'player') return true;
    const b = getUnit(before, id);
    return seen(u.pos) || (!!b && seen(b.pos));
  }

  /** Log name: fog-hidden enemies are an unknown contact, so the log never leaks them. */
  private nameFor(
    id: string,
    before: BattleState,
    after: BattleState,
    seen: (p: Pos) => boolean,
  ): string {
    const u = getUnit(after, id) ?? getUnit(before, id);
    // the Plough is known by name wherever it is (M4g)
    const known = knownLandmarks(before).some((l) => l.unitId === id);
    if (u && !known && !this.isSeen(id, before, after, seen))
      return t('battle.unit.unknown_contact');
    return unitLabel(u, t);
  }

  /**
   * Smoothly pan the camera so a world point is on screen (instant under reduce-motion or Skip).
   * Only used for things the player can see; at zoom 1 the whole board is already in view.
   */
  private async panIntoView(
    target: { x: number; y: number },
    ms = 300,
    force = false,
  ): Promise<void> {
    const r = this.renderer;
    if (r.wholeBoard || (!force && r.isInView(target, 110))) return;
    const prev = r.getView();
    await this.tween(
      {
        targets: { k: 0 },
        k: 1,
        ease: 'Sine.easeInOut',
        onUpdate: (tw: Phaser.Tweens.Tween) => {
          const k = tw.getValue() ?? 0;
          r.panTo({
            x: prev.x + (target.x - prev.x) * k,
            y: prev.y + (target.y - prev.y) * k,
          });
        },
      },
      ms,
      () => r.panTo(target),
    );
    r.panTo(target);
  }

  private sprite(id: string): UnitSprite | undefined {
    return this.renderer.sprites.get(id);
  }

  private async handle(
    e: BattleEvent,
    before: BattleState,
    after: BattleState,
    seen: (p: Pos) => boolean,
  ): Promise<void> {
    const r = this.renderer;
    switch (e.type) {
      case 'turn_started':
        if (e.phase === 'enemy') {
          this.hooks.banner(t('battle.log.turn_enemy', { turn: e.turn }));
          await this.wait(450);
        }
        return;
      case 'moved': {
        const s = this.sprite(e.unitId);
        if (!s) return;
        const unit = getUnit(after, e.unitId);
        if (unit && isPlough(unit)) return this.walkPlough(e, after, seen);
        const enemy = unit?.team === 'enemy';
        const anySeen = !enemy || seen(e.from) || e.path.some((p) => seen(p));
        const stepMs = e.dash ? 70 : 110;
        for (const p of e.path) {
          const z = standHeight(after.grid.tiles[p.y]?.[p.x] ?? 'open');
          if (enemy) s.setVisible(seen(p));
          s.faceToward(p.x + 0.5, p.y + 0.5);
          if (anySeen) {
            if (!enemy || seen(p)) {
              const w = r.toWorld(p.x + 0.5, p.y + 0.5, z);
              await this.panIntoView({ x: w.x, y: w.y - 20 }, 220);
            }
            await this.tween(
              { targets: s, gx: p.x + 0.5, gy: p.y + 0.5, gz: z, ease: 'Linear' },
              stepMs,
              () => {
                s.gx = p.x + 0.5;
                s.gy = p.y + 0.5;
                s.gz = z;
              },
            );
          } else {
            s.gx = p.x + 0.5;
            s.gy = p.y + 0.5;
            s.gz = z;
          }
        }
        return;
      }
      case 'boss_phase': {
        r.addMissingSprites(after);
        const boss = this.sprite(e.unitId);
        if (boss) {
          void r.burst({ x: boss.x, y: boss.y - 24 }, 0x5fe0d6, 60, 700);
          void r.floatText(boss.gx, boss.gy, boss.gz, t('battle.float.cloaked'), '#8ff0e6', {
            size: 16,
            ms: 1300,
          });
        }
        this.hooks.banner(t('battle.banner.boss_phase'));
        await this.wait(900);
        return;
      }
      case 'pod_activated': {
        const sprites = e.unitIds.map((id) => this.sprite(id)).filter((s): s is UnitSprite => !!s);
        // Only members the squad can actually see are shown: a noise wake in the fog reveals nothing.
        const shown = sprites.filter((s) => this.isSeen(s.unitId, before, after, seen));
        for (const s of shown) s.setVisible(true);
        const first = shown[0];
        // M4k: a call's second wave says so, and the first contact says what a false call was.
        const said = this.hooks.contact?.(e.podId) ?? null;
        if (said) this.hooks.banner(said);
        else if (shown.length) this.hooks.banner(t('battle.banner.contact'));
        if (shown.length) {
          const prev = r.getView();
          const target = first ? { x: first.x, y: first.y - 20 } : null;
          const pan = !!target && !r.wholeBoard && !r.isInView(target, 110);
          if (pan && target) await this.panIntoView(target, 350);
          this.flashPod(shown);
          await this.wait(pan ? 600 : 700);
          if (pan) await this.panIntoView(prev, 350, true);
        }
        return;
      }
      case 'overwatch_set': {
        const s = this.sprite(e.unitId);
        if (s) {
          s.overwatch = true;
          s.redraw();
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.overwatch'), '#f2b84b', { size: 15 });
          await this.wait(350);
        }
        return;
      }
      case 'overwatch_triggered': {
        const s = this.sprite(e.unitId);
        const target = this.sprite(e.targetId);
        const focus = [e.unitId, e.targetId].find((id) => this.isSeen(id, before, after, seen));
        const fs = focus ? this.sprite(focus) : undefined;
        if (fs) await this.panIntoView({ x: fs.x, y: fs.y - 20 });
        if (target) target.setVisible(true);
        if (s) {
          s.overwatch = false;
          s.redraw();
          s.setVisible(true);
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.overwatch'), '#f2b84b', { size: 15 });
          await this.wait(300);
        }
        return;
      }
      case 'shot':
        await this.shot(e, before, after, seen);
        return;
      case 'shield_broken': {
        const s = this.sprite(e.unitId);
        if (s) {
          s.shield = 0;
          s.redraw();
          void r.burst({ x: s.x, y: s.y - 22 }, 0x2fe0cc, 30, 350);
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.shield_break'), '#7ff0e2', {
            size: 16,
          });
          await this.wait(350);
        }
        return;
      }
      case 'unit_downed': {
        const s = this.sprite(e.unitId);
        if (s && this.isSeen(e.unitId, before, after, seen)) {
          await this.panIntoView({ x: s.x, y: s.y - 20 });
        }
        if (s) {
          s.status = 'downed';
          s.redraw();
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.downed'), '#ff8a7a', { size: 18 });
          await this.wait(450);
        }
        return;
      }
      case 'unit_died': {
        const s = this.sprite(e.unitId);
        if (s && this.isSeen(e.unitId, before, after, seen)) {
          await this.panIntoView({ x: s.x, y: s.y - 20 });
        }
        if (s?.machine) return this.fellPlough(s, after);
        if (s) {
          s.status = 'dead';
          s.redraw();
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.dead'), '#ff8a7a', { size: 18 });
          await this.tween({ targets: s, alpha: 0, ease: 'Linear' }, 350, () => s.setAlpha(0));
          s.setVisible(false);
          s.setAlpha(1);
        }
        return;
      }
      case 'hunkered': {
        const s = this.sprite(e.unitId);
        if (s) {
          s.hunkered = true;
          s.redraw();
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.hunker'), '#9ecbff', { size: 15 });
          await this.wait(300);
        }
        return;
      }
      case 'reloaded': {
        const s = this.sprite(e.unitId);
        if (s) {
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.reload'), '#e8eef8', { size: 15 });
          await this.wait(300);
        }
        return;
      }
      case 'healed': {
        const s = this.sprite(e.targetId);
        if (s) {
          s.hp = Math.min(s.maxHp, s.hp + e.amount);
          s.redraw();
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.heal', { n: e.amount }), '#4ade80');
          await this.wait(450);
        }
        return;
      }
      case 'revived': {
        const s = this.sprite(e.targetId);
        if (s) {
          s.status = 'active';
          s.hp = e.hp;
          s.redraw();
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.revived'), '#4ade80');
          await this.wait(450);
        }
        return;
      }
      case 'evacuated': {
        const s = this.sprite(e.unitId);
        if (s) {
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.evac'), '#7ff0e2', { size: 18 });
          await this.tween({ targets: s, alpha: 0, ease: 'Linear' }, 450, () => s.setAlpha(0));
          s.status = 'evacuated';
          s.setVisible(false);
          s.setAlpha(1);
        }
        return;
      }
      case 'interacted': {
        const s = this.sprite(e.unitId);
        if (after.hardLight?.poiId === e.poiId) {
          this.hooks.banner(t('battle.call.light_out'));
          this.hooks.log(t('battle.call.light_out'));
        }
        if (s) {
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.interact'), '#ffb23e');
          await this.wait(550);
        }
        return;
      }
      case 'hazard_damage': {
        const s = this.sprite(e.unitId);
        if (s) {
          s.hp = Math.max(0, s.hp - e.amount);
          s.redraw();
          if (s.machine) this.refreshLook(e.unitId, after);
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.damage', { n: e.amount }), '#e6a2ff');
          await this.wait(350);
        }
        return;
      }
      case 'burst': {
        const s = this.sprite(e.unitId);
        if (s) {
          void r.burst({ x: s.x, y: s.y - 20 }, 0xc9a2ff, 52, 400);
          await this.wait(250);
        }
        return;
      }
      case 'panicked': {
        const s = this.sprite(e.unitId);
        if (s) {
          s.panicked = true;
          s.redraw();
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.panic'), '#ff9a3c', { size: 16 });
          await this.wait(300);
        }
        return;
      }
      case 'grit_gained': {
        const s = this.sprite(e.unitId);
        if (s) void r.floatText(s.gx, s.gy, s.gz, t('battle.float.grit'), '#f2b84b', { size: 14 });
        return;
      }
      case 'ability_used': {
        const s = this.sprite(e.unitId);
        if (s) {
          void r.floatText(s.gx, s.gy, s.gz, t(`ability.${e.abilityId}.name`), '#ffe08a', {
            size: 15,
            ms: 1100,
          });
          await this.wait(220);
        }
        return;
      }
      case 'suppressed': {
        this.refreshLook(e.targetId, after);
        const s = this.sprite(e.targetId);
        if (s && this.isSeen(e.targetId, before, after, seen)) {
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.suppressed'), '#f2b84b', { size: 15 });
          await this.wait(250);
        }
        return;
      }
      case 'turret_built': {
        r.addMissingSprites(after);
        this.sprite(e.turretId)?.setVisible(false); // the build sparks play first, then the turret stands there
        return;
      }
      case 'dome_raised': {
        this.hooks.fx?.()?.sync(after, null);
        const s = this.sprite(e.unitId);
        if (s) void r.floatText(s.gx, s.gy, s.gz, t('battle.float.dome'), '#7ff0e2', { size: 15 });
        return;
      }
      case 'cover_built': {
        const s = this.sprite(e.unitId);
        if (s) void r.floatText(s.gx, s.gy, s.gz, t('battle.float.cover'), '#f2b84b', { size: 15 });
        return;
      }
      case 'enemy_called': {
        r.addMissingSprites(after);
        for (const id of e.unitIds) this.sprite(id)?.setVisible(false); // the call-in beam plays first
        const s = this.sprite(e.unitId);
        if (s && this.isSeen(e.unitId, before, after, seen)) {
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.called'), '#ff8a7a', { size: 16 });
        }
        return;
      }
      case 'legs_destroyed': {
        this.refreshLook(e.unitId, after);
        const s = this.sprite(e.unitId);
        if (s && this.isSeen(e.unitId, before, after, seen)) {
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.legs'), '#ffb06a', { size: 17 });
          await this.wait(350);
        }
        return;
      }
      case 'enraged': {
        this.refreshLook(e.unitId, after);
        const s = this.sprite(e.unitId);
        if (s && this.isSeen(e.unitId, before, after, seen)) {
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.enraged'), '#ff9a3c', { size: 18 });
          await this.wait(350);
        }
        return;
      }
      case 'splash': {
        const s = this.sprite(e.unitId);
        if (s && !s.silhouette)
          void r.floatText(s.gx, s.gy, s.gz, t('battle.float.splash'), '#ffb06a', { size: 16 });
        if (s?.defId === PLOUGH_CORE) {
          const core = getUnit(after, e.unitId);
          // where it stood when it fired (it walks on afterwards)
          const inSight = !!core && seen(getUnit(before, e.unitId)?.pos ?? core.pos);
          await this.layMortar(s, this.mark);
          if (!inSight) await this.traceMortar(s, this.mark, before);
        }
        return;
      }
      case 'shield_recharged': {
        const s = this.sprite(e.unitId);
        if (s) {
          s.shield = Math.min(s.maxShield, s.shield + e.amount);
          s.redraw();
        }
        return;
      }
      default:
        return;
    }
  }

  private flashPod(sprites: UnitSprite[]): void {
    for (const s of sprites) {
      void this.renderer.burst({ x: s.x, y: s.y - 20 }, 0xff5a4a, 44, 500);
      void this.renderer.floatText(s.gx, s.gy, s.gz, t('battle.float.contact'), '#ff8a7a', {
        size: 16,
        ms: 1100,
      });
    }
  }

  private async shot(
    e: ShotEvent,
    before: BattleState,
    after: BattleState,
    seen: (p: Pos) => boolean,
  ): Promise<void> {
    const r = this.renderer;
    const a = this.sprite(e.attackerId);
    const tg = this.sprite(e.targetId);
    if (!a || !tg) return;
    const tz = tg.gz + (tg.defId === PLOUGH_CORE ? 1.8 : 0); // numbers fly off the hull, not from under it
    // Keep the shot in view, but only count units the squad can actually see.
    const pts = [
      this.isSeen(e.attackerId, before, after, seen) ? a : null,
      this.isSeen(e.targetId, before, after, seen) ? tg : null,
    ].filter((x): x is UnitSprite => !!x);
    if (pts.length && pts.some((u) => !r.isInView({ x: u.x, y: u.y - 20 }, 70))) {
      const cx = pts.reduce((n, u) => n + u.x, 0) / pts.length;
      const cy = pts.reduce((n, u) => n + u.y - 20, 0) / pts.length;
      await this.panIntoView({ x: cx, y: cy }, 300, true);
    }
    // Attackers outside the fog are revealed for their shot so the player sees where it came from.
    a.setVisible(true);
    tg.setVisible(true);
    a.faceToward(tg.gx, tg.gy);
    a.aiming = true;
    const from = { x: a.x, y: a.y + a.chestY };
    const to = { x: tg.x, y: tg.y + tg.chestY };
    const aim =
      e.result !== 'miss'
        ? to
        : { x: to.x + (to.x - from.x) * 0.25 + 10, y: to.y - 10 + (to.y - from.y) * 0.25 };
    const color = a.team === 'player' ? 0xffe08a : 0x7ff0e2;
    if (this.dur(1) > 0) void r.tracer(from, aim, color, 260);
    await this.wait(170);
    if (e.result === 'miss') {
      void r.floatText(tg.gx, tg.gy, tz, t('battle.float.miss'), '#c8d2e6', { size: 17 });
      await this.wait(400);
      a.aiming = false;
      return;
    }
    void r.burst(
      { x: to.x, y: to.y },
      e.crit ? 0xffa23a : 0xffffff,
      e.crit ? 34 : e.graze ? 12 : 24,
      300,
    );

    tg.playHit();
    if (!this.hooks.reduceMotion() && this.dur(1) > 0) {
      motionTween(this.scene, {
        targets: tg,
        fxX: { from: 5, to: 0 },
        duration: this.dur(200),
        ease: 'Bounce.easeOut',
      });
    }
    if (e.shieldDamage > 0) {
      tg.shield = Math.max(0, tg.shield - e.shieldDamage);
      void r.floatText(
        tg.gx,
        tg.gy,
        tz,
        t(e.graze ? 'battle.float.graze_shield' : 'battle.float.shield_damage', {
          n: e.shieldDamage,
        }),
        '#7ff0e2',
        { size: 15 },
      );
    }
    if (e.healthDamage > 0 || e.shieldDamage === 0) {
      tg.hp = Math.max(0, tg.hp - e.healthDamage);
      const key = e.crit
        ? 'battle.float.crit'
        : e.graze
          ? 'battle.float.graze'
          : 'battle.float.damage';
      void r.floatText(
        tg.gx,
        tg.gy,
        tz,
        t(key, { n: e.healthDamage }),
        e.crit ? '#ffa23a' : e.graze ? '#f2d27a' : '#ffffff',
        {
          size: e.crit ? 22 : 18,
          rise: 32,
        },
      );
    }
    tg.redraw();
    if (tg.machine) this.refreshLook(tg.unitId, after);
    await this.wait(450);
    a.aiming = false;
  }
}
