/**
 * The hand on the ship (M4k): presses, drags, flicks, the wheel, the trackpad, two fingers and the mouse's hover,
 * turned into camera moves and the scene's deeds. What a press means is `pointer.ts`; where the view goes is
 * `camera.ts`; this file only listens.
 */
import Phaser from 'phaser';
import { DPR, pointerXY } from '../../ui/display';
import { reducedMotion } from '../../motion';
import type { View, Viewport } from '../layout';
import {
  NO_COVER,
  clampScroll,
  dragView,
  fling,
  flickVelocity,
  halt,
  releaseZoom,
  zoomTo,
  type Camera,
  type Cover,
  type Sample,
  type World,
} from './camera';
import {
  WheelReader,
  buttonName,
  dragKind,
  isDrag,
  type Button,
  type DragKind,
  type Hit,
} from './pointer';

export interface Target {
  kind: Hit;
  id: string;
}

export type CursorName = 'default' | 'pointer' | 'grab' | 'grabbing';

export interface ShipInputHost {
  /** The cutaway is showing and may be touched. */
  active(): boolean;
  /** A card or a list is up: the wheel and the hover leave the ship alone. */
  dialog(): boolean;
  camera(): Camera;
  world(): World;
  viewport(): Viewport;
  /** What the open panel lies over. */
  cover(): Cover;
  steps(): readonly number[];
  /** Redraw from the camera. */
  moved(): void;
  /** What is at a screen point, in the uncovered part of the view. */
  target(x: number, y: number): Target;
  browsing(): boolean;
  canCarry(colonistId: string): boolean;
  /** A tap: a press that never became a drag. */
  tap(x: number, y: number): void;
  /** A tap that began on no part of the ship (on a sheet or a bar). */
  tapOff(pointer: Phaser.Input.Pointer): void;
  rightClick(x: number, y: number, overShip: boolean): void;
  carryStart(colonistId: string, x: number, y: number): void;
  carryMove(x: number, y: number): void;
  carryEnd(x: number, y: number): void;
  carryCancel(): void;
  /** Collect the tray at this point, if there is one; `taken` are those this drag has already tried. */
  sweep(x: number, y: number, taken: Set<string>): void;
  /** The mouse is over this (null: over something that is not the ship, or gone). */
  hover(target: Target | null, x: number, y: number): void;
  /** The world's catch-all tap zone. */
  zone(): Phaser.GameObjects.Zone;
}

interface Press {
  pointer: number;
  x: number;
  y: number;
  button: Button;
  touch: boolean;
  hit: Target;
  kind: DragKind | null;
  from: View;
  lastX: number;
  lastY: number;
  samples: Sample[];
  /** A sweep tries each tray once, whatever the answer. */
  taken: Set<string>;
}

/** When the input happened (not when this frame got to it). */
export const timeOf = (p: Phaser.Input.Pointer): number =>
  (p.event as Event | undefined)?.timeStamp ?? performance.now();

/** A sweep looks this often along the pointer's path (screen px). */
const SWEEP_STEP = 12;

export class ShipInput {
  private press: Press | null = null;
  private pinch: { dist: number; zoom: number; x: number; y: number } | null = null;
  private readonly wheel = new WheelReader();
  private mouse: { x: number; y: number } | null = null;
  private cursor = '';
  private readonly off: (() => void)[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: ShipInputHost,
  ) {
    const input = scene.input;
    if (input.manager.pointersTotal < 3) input.addPointer(1); // the manager outlives a restart
    input.mouse?.disableContextMenu();
    host.zone().on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    const move = (p: Phaser.Input.Pointer) => this.onMove(p);
    const up = (p: Phaser.Input.Pointer) => this.onUp(p);
    input.on('pointermove', move);
    input.on('pointerup', up);
    input.on('pointerupoutside', up);
    this.off.push(() => {
      input.off('pointermove', move);
      input.off('pointerup', up);
      input.off('pointerupoutside', up);
    });
    const canvas = scene.game.canvas;
    const listen = (type: string, fn: (e: Event) => void) => {
      canvas.addEventListener(type, fn, { passive: false });
      this.off.push(() => canvas.removeEventListener(type, fn));
    };
    listen('wheel', (e) => this.onWheel(e as WheelEvent));
    // the middle button would start the browser's own scrolling
    listen('mousedown', (e) => {
      if ((e as MouseEvent).button === 1) e.preventDefault();
    });
    listen('mouseleave', () => {
      this.mouse = null;
      host.hover(null, 0, 0);
    });
  }

  destroy(): void {
    for (const f of this.off) f();
    this.off.length = 0;
    this.setCursor('');
  }

  /** A pointer holds the view: the camera does not glide or spring under it. */
  get holding(): boolean {
    return this.pinch !== null || this.press?.kind === 'pan';
  }

  get dragging(): DragKind | null {
    return this.press?.kind ?? null;
  }

  /** A press or two fingers are still down on the ship: nothing may come up over it until they lift. */
  get inHand(): boolean {
    const input = this.scene.input;
    if (this.pinch) return input.pointer1.isDown || input.pointer2.isDown;
    const id = this.press?.pointer;
    return input.manager.pointers.some((p) => p.id === id && p.isDown);
  }

  /** Drop whatever is held (the tab changed, a sheet took over). */
  cancel(): void {
    if (this.press?.kind === 'carry') this.host.carryCancel();
    this.press = null;
    this.pinch = null;
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.host.active()) return;
    const first = this.scene.input.pointer1;
    const second = this.scene.input.pointer2;
    if (first.isDown && second.isDown) return this.startPinch();
    // a second mouse button while one is down is ignored; the same button again means its release was lost
    if (this.press && this.press.button !== buttonName(p.button)) return;
    this.cancel();
    const { x, y } = pointerXY(p);
    const cam = this.host.camera();
    halt(cam);
    this.press = {
      pointer: p.id,
      x,
      y,
      button: buttonName(p.button),
      touch: p.wasTouch,
      hit: this.host.target(x, y),
      kind: null,
      from: { ...cam.view },
      lastX: x,
      lastY: y,
      samples: [{ t: timeOf(p), x, y }],
      taken: new Set(),
    };
    this.refreshCursor();
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.host.active()) return;
    if (this.pinch) return this.movePinch();
    const { x, y } = pointerXY(p);
    if (!p.wasTouch) this.mouse = { x, y };
    // the button came up where nothing heard it (outside the window): let go of what was held
    if (this.press?.pointer === p.id && !p.isDown) this.cancel();
    const press = this.press;
    if (!press || press.pointer !== p.id) {
      if (!p.wasTouch) this.hoverAt(x, y);
      return;
    }
    press.samples.push({ t: timeOf(p), x, y });
    if (press.samples.length > 12) press.samples.shift();
    if (!press.kind) {
      if (!isDrag(x - press.x, y - press.y, press.touch)) return;
      const hit = press.hit;
      press.kind = dragKind(
        hit.kind,
        press.button,
        this.host.browsing(),
        hit.kind === 'person' && this.host.canCarry(hit.id),
      );
      this.host.hover(null, x, y);
      if (press.kind === 'carry') this.host.carryStart(hit.id, x, y);
      if (press.kind === 'sweep') this.host.sweep(press.x, press.y, press.taken);
    }
    if (press.kind === 'pan') {
      const cam = this.host.camera();
      // the zoom may have moved under the hand (a wheel turned mid-drag): take hold again from here
      if (cam.view.zoom !== press.from.zoom) {
        press.from = { ...cam.view };
        press.x = press.lastX;
        press.y = press.lastY;
      }
      cam.view = dragView(
        press.from,
        x - press.x,
        y - press.y,
        this.host.world(),
        this.host.viewport(),
        reducedMotion(),
        this.host.cover(),
      );
      this.host.moved();
    } else if (press.kind === 'carry') this.host.carryMove(x, y);
    else if (press.kind === 'sweep') {
      const dist = Math.hypot(x - press.lastX, y - press.lastY);
      const n = Math.max(1, Math.ceil(dist / SWEEP_STEP));
      for (let i = 1; i <= n; i++) {
        this.host.sweep(
          press.lastX + ((x - press.lastX) * i) / n,
          press.lastY + ((y - press.lastY) * i) / n,
          press.taken,
        );
      }
    }
    press.lastX = x;
    press.lastY = y;
    this.refreshCursor();
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (!this.host.active()) return;
    if (this.pinch) {
      if (!this.scene.input.pointer1.isDown || !this.scene.input.pointer2.isDown) {
        releaseZoom(this.host.camera());
        if (!this.scene.input.pointer1.isDown && !this.scene.input.pointer2.isDown) {
          this.pinch = null;
          this.press = null;
        }
      }
      return;
    }
    const { x, y } = pointerXY(p);
    const press = this.press;
    if (!press) {
      // a press that began on a sheet or a bar
      if (p.button === 2) this.host.rightClick(x, y, false);
      else if (!(p.button > 0)) this.host.tapOff(p);
      return;
    }
    if (press.pointer !== p.id) return;
    if (press.button !== buttonName(p.button)) return;
    this.press = null;
    if (press.kind === null) {
      if (press.button === 'left') this.host.tap(x, y);
      else if (press.button === 'right') this.host.rightClick(x, y, true);
    } else if (press.kind === 'pan') {
      const v = flickVelocity(press.samples, timeOf(p));
      fling(this.host.camera(), v.vx, v.vy, reducedMotion());
    } else if (press.kind === 'carry') this.host.carryEnd(x, y);
    // after a drop no card until the mouse moves: it would hide the person landing
    if (press.kind === 'carry') this.mouse = null;
    else if (!press.touch) this.hoverAt(x, y);
    this.refreshCursor();
  }

  // --- two fingers ------------------------------------------------------------------------------------------
  private fingers(): { dist: number; x: number; y: number } {
    const a = this.scene.input.pointer1;
    const b = this.scene.input.pointer2;
    return {
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y) / DPR),
      x: (a.x + b.x) / 2 / DPR,
      y: (a.y + b.y) / 2 / DPR,
    };
  }

  private startPinch(): void {
    if (this.press?.kind === 'carry') this.host.carryCancel();
    this.press = null;
    const cam = this.host.camera();
    halt(cam);
    const f = this.fingers();
    this.pinch = { dist: f.dist, zoom: cam.view.zoom, x: f.x, y: f.y };
  }

  private movePinch(): void {
    const pinch = this.pinch!;
    if (!this.scene.input.pointer1.isDown || !this.scene.input.pointer2.isDown) return;
    const f = this.fingers();
    const cam = this.host.camera();
    // the two fingers carry the view as well as stretching it
    cam.view = clampScroll(
      {
        zoom: cam.view.zoom,
        scrollX: cam.view.scrollX - (f.x - pinch.x) / cam.view.zoom,
        scrollY: cam.view.scrollY - (f.y - pinch.y) / cam.view.zoom,
      },
      this.host.world(),
      this.host.viewport(),
      this.host.cover(),
    );
    pinch.x = f.x;
    pinch.y = f.y;
    zoomTo(cam, (pinch.zoom * f.dist) / pinch.dist, f.x, f.y, this.host.steps(), true);
    this.host.moved();
  }

  // --- the wheel and the trackpad ---------------------------------------------------------------------------
  private onWheel(e: WheelEvent): void {
    // the page itself never zooms or swipes back from over the game
    e.preventDefault();
    if (!this.host.active() || this.host.dialog()) return;
    const x = e.offsetX;
    const y = e.offsetY;
    const vp = this.host.viewport();
    const cover = this.host.cover() ?? NO_COVER;
    const inside =
      x >= vp.x && x <= vp.x + vp.w - cover.right && y >= vp.y && y <= vp.y + vp.h - cover.bottom;
    if (!inside) return;
    const meaning = this.wheel.read({
      dx: e.deltaX,
      dy: e.deltaY,
      mode: e.deltaMode,
      ctrl: e.ctrlKey,
      shift: e.shiftKey,
      t: performance.now(),
    });
    const cam = this.host.camera();
    if (meaning.kind === 'zoom') {
      const from = cam.zoom && !cam.zoom.settled ? cam.zoom.target : cam.view.zoom;
      zoomTo(cam, from * meaning.factor, x, y, this.host.steps());
    } else {
      halt(cam);
      cam.view = clampScroll(
        {
          zoom: cam.view.zoom,
          scrollX: cam.view.scrollX + meaning.dx / cam.view.zoom,
          scrollY: cam.view.scrollY + meaning.dy / cam.view.zoom,
        },
        this.host.world(),
        vp,
        cover,
      );
      this.host.moved();
    }
  }

  // --- hover and cursor -------------------------------------------------------------------------------------
  /** The topmost thing that takes the pointer at the mouse, when it is not the ship's own zone. */
  private over(): Phaser.GameObjects.GameObject | null {
    const hits = this.scene.input.hitTestPointer(this.scene.input.activePointer);
    const top = hits[0] as Phaser.GameObjects.GameObject | undefined;
    return top && top !== this.host.zone() ? top : null;
  }

  private hoverAt(x: number, y: number): void {
    if (this.press?.kind || this.host.dialog() || this.over()) this.host.hover(null, x, y);
    else this.host.hover(this.host.target(x, y), x, y);
    this.refreshCursor();
  }

  /** Once a frame: the thing under a still mouse may have walked away. */
  update(): void {
    if (!this.host.active()) {
      this.mouse = null;
      return;
    }
    if (this.mouse && !this.press) this.hoverAt(this.mouse.x, this.mouse.y);
  }

  private refreshCursor(): void {
    if (this.press?.kind || this.pinch) return this.setCursor('grabbing');
    const m = this.mouse;
    if (!m) return;
    const ui = this.over();
    if (ui) return this.setCursor(String(ui.input?.cursor || ''));
    if (this.press) return this.setCursor(this.press.hit.kind === 'person' ? 'grabbing' : '');
    if (this.host.dialog()) return this.setCursor('');
    const hit = this.host.target(m.x, m.y).kind;
    this.setCursor(
      hit === 'person' && this.host.browsing() ? 'grab' : hit === 'empty' ? '' : 'pointer',
    );
  }

  private setCursor(name: CursorName | string): void {
    const canvas = this.scene.game.canvas;
    if (name === this.cursor && canvas.style.cursor === name) return;
    this.cursor = name;
    canvas.style.cursor = name;
  }
}
