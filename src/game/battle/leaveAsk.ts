/**
 * M4k: the tap confirm before the last soldier walks out of a call's battle while people are still on the ground.
 * *Keep fighting* comes first. The dim behind it takes every tap, so the board and the HUD wait for the answer.
 */
import Phaser from 'phaser';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_MONO, fontPx } from '../ui/theme';
import { HudButton } from './HudButton';
import { isModal, mute } from '../access/model';

export class LeaveAsk {
  private root: Phaser.GameObjects.Container | null = null;
  private onKeep: (() => void) | null = null;
  private place: (() => void) | null = null;

  constructor(private readonly scene: Phaser.Scene) {
    // A scene that closes with the question open takes its resize listener with it.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.hide());
  }

  get shown(): boolean {
    return this.root !== null;
  }

  show(o: {
    text: string;
    size: () => { w: number; h: number };
    leave: () => void;
    keep: () => void;
  }) {
    this.hide();
    const dim = this.scene.add.rectangle(0, 0, 10, 10, 0x000000, 0.6).setOrigin(0, 0);
    dim.setInteractive();
    isModal(mute(dim));
    const box = new HoloRect(this.scene, 'alert', true);
    const text = this.scene.add
      .text(0, 0, o.text, {
        fontFamily: FONT_MONO,
        fontSize: fontPx(14),
        color: COLORS.text,
        align: 'center',
      })
      .setOrigin(0.5, 0)
      .setResolution(DPR);
    const keep = new HudButton(this.scene, {
      labelKey: 'battle.call.leave.keep',
      width: 100,
      height: 52,
      primary: true,
      onClick: () => this.keep(),
    });
    const leave = new HudButton(this.scene, {
      labelKey: 'battle.call.leave.yes',
      width: 100,
      height: 48,
      onClick: () => {
        this.hide();
        o.leave();
      },
    });
    this.onKeep = o.keep;
    this.root = this.scene.add.container(0, 0, [dim, box, text, keep, leave]).setDepth(1400);
    this.place = () => {
      const { w, h } = o.size();
      const bw = Math.min(340, w - 24);
      text.setWordWrapWidth(bw - 28);
      const bh = 16 + text.height + 14 + 52 + 10 + 48 + 16;
      const x = Math.round((w - bw) / 2);
      const y = Math.round((h - bh) / 2);
      dim.setSize(w, h);
      dim.input?.hitArea.setTo(0, 0, w, h);
      box.setPosition(x, y).setSize(bw, bh);
      text.setPosition(x + bw / 2, y + 16);
      keep.resize(bw - 28, 52).setPosition(x + 14, y + 16 + text.height + 14);
      leave.resize(bw - 28, 48).setPosition(x + 14, keep.y + 62);
    };
    this.place();
    this.scene.scale.on('resize', this.place);
  }

  /** The answer is to stay (also Escape). */
  keep(): void {
    const then = this.onKeep;
    this.hide();
    then?.();
  }

  hide(): void {
    if (this.place) this.scene.scale.off('resize', this.place);
    this.root?.destroy(true);
    this.root = null;
    this.onKeep = null;
    this.place = null;
  }

  /** The buttons' rectangles, for automation. */
  debugRects(): Record<'keep' | 'leave', { x: number; y: number; w: number; h: number }> | null {
    if (!this.root) return null;
    const [, , , keep, leave] = this.root.list as HudButton[];
    const rect = (b: HudButton) => ({ x: b.x, y: b.y, w: b.width, h: b.height });
    return { keep: rect(keep!), leave: rect(leave!) };
  }
}
