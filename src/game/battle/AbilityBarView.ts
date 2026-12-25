/**
 * The battle HUD's ability bar: up to six 56 px slots (the frame of the ability's state, its glyph, the cooldown number
 * in the frame's dial and per-battle pips). A slot that cannot be used still takes a tap: the scene says why. The
 * slots, their states and the reasons come from `abilityBar` (pure); this only draws them.
 */
import Phaser from 'phaser';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY } from '../ui/theme';
import { ABILITY_FRAME, ABILITY_ICON_SLOT, COOLDOWN_PLATE, USES_PIPS } from '../soldiers/art';
import { BAR_MAX, barFit, SLOT_GAP } from './abilityBar';
import type { BarSlot } from './abilityBar';
import { objectRect, speaks } from '../access/model';
import { t } from '../../i18n';

export const SLOT = ABILITY_FRAME.w;
export { barFit, SLOT_GAP };

/** Width of a bar with `n` slots. */
export const barWidth = (n: number, gap = SLOT_GAP): number => n * SLOT + Math.max(0, n - 1) * gap;

class SlotView extends Phaser.GameObjects.Container {
  private readonly frame: Phaser.GameObjects.Image;
  private readonly icon: Phaser.GameObjects.Image;
  private readonly dial: Phaser.GameObjects.Text;
  private readonly pips: Phaser.GameObjects.Graphics;
  private readonly cost: Phaser.GameObjects.Text;
  private readonly hit: Phaser.GameObjects.Rectangle;
  private readonly pick: () => void;
  private slotNow: BarSlot | null = null;

  constructor(scene: Phaser.Scene, onTap: () => void) {
    super(scene, 0, 0);
    this.pick = onTap;
    this.frame = scene.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setDisplaySize(SLOT, SLOT);
    this.icon = scene.add
      .image(ABILITY_ICON_SLOT.x, ABILITY_ICON_SLOT.y, '__DEFAULT')
      .setOrigin(0, 0)
      .setDisplaySize(ABILITY_ICON_SLOT.w, ABILITY_ICON_SLOT.h);
    this.dial = scene.add
      .text(COOLDOWN_PLATE.x + COOLDOWN_PLATE.w / 2, COOLDOWN_PLATE.y + COOLDOWN_PLATE.h / 2, '', {
        fontFamily: FONT_DISPLAY,
        fontStyle: 'bold',
        fontSize: '14px',
        color: COLORS.text,
      })
      .setOrigin(0.5)
      .setResolution(DPR);
    this.pips = scene.add.graphics();
    // The AP cost, small in the top-left corner (a long press on the bar names the ability in the toast).
    this.cost = scene.add
      .text(5, 3, '', {
        fontFamily: FONT_DISPLAY,
        fontStyle: 'bold',
        fontSize: '11px',
        color: COLORS.text,
      })
      .setResolution(DPR);
    this.hit = scene.add.rectangle(0, 0, SLOT, SLOT, 0xffffff, 0.01).setOrigin(0, 0);
    this.add([this.frame, this.icon, this.pips, this.cost, this.dial, this.hit]);
    this.setSize(SLOT, SLOT);
    this.hit.setInteractive({ useHandCursor: true });
    this.hit.on('pointerup', () => this.pick());
    speaks(this.hit, () => {
      const s = this.slotNow;
      if (!s) return null;
      return {
        id: this.hit,
        label: t('ui.access.ability', { name: t(`ability.${s.abilityId}.name`), ap: s.ap }),
        enabled: s.available,
        ...(s.reasonKey ? { reason: t(s.reasonKey) } : {}),
        press: () => this.pick(),
        rect: () => objectRect(this.hit),
      };
    });
    scene.add.existing(this);
  }

  show(s: BarSlot, dim: boolean): void {
    this.slotNow = s;
    const scene = this.scene;
    const ok = scene.textures.exists(s.frameKey) && scene.textures.exists(s.iconKey);
    this.frame.setVisible(ok);
    this.icon.setVisible(ok);
    if (ok) {
      this.frame.setTexture(s.frameKey).setDisplaySize(SLOT, SLOT);
      this.icon
        .setTexture(s.iconKey)
        .setDisplaySize(ABILITY_ICON_SLOT.w, ABILITY_ICON_SLOT.h)
        .setAlpha(dim ? Math.min(s.iconAlpha, 0.55) : s.iconAlpha)
        .setTint(dim && s.frame === 'ready' ? 0x9aa4ac : s.iconTint);
    }
    this.cost.setText(String(s.ap));
    this.dial.setText(s.frame === 'cooldown' && s.cooldown > 0 ? String(s.cooldown) : '');
    this.pips.clear();
    if (s.uses !== null && s.usesLeft !== null && s.frame !== 'spent') {
      const gap = 3;
      const w = Math.min(10, (USES_PIPS.w - gap * (s.uses - 1)) / s.uses);
      const total = s.uses * w + (s.uses - 1) * gap;
      const x0 = USES_PIPS.x + (USES_PIPS.w - total) / 2;
      for (let i = 0; i < s.uses; i++) {
        const lit = i < s.usesLeft;
        if (lit)
          this.pips
            .fillStyle(COLORS.amber, 1)
            .fillRect(x0 + i * (w + gap), USES_PIPS.y, w, USES_PIPS.h);
        else
          this.pips
            .lineStyle(1, COLORS.amber, 0.8)
            .strokeRect(x0 + i * (w + gap) + 0.5, USES_PIPS.y + 0.5, w - 1, USES_PIPS.h - 1);
      }
    }
  }
}

export interface BarHooks {
  /** Slot `i` was tapped (available or not: the scene decides what to say). */
  onTap(i: number): void;
}

export class AbilityBarView {
  private readonly slots: SlotView[] = [];
  private shown: BarSlot[] = [];
  private x = 0;
  private y = 0;
  private gap = SLOT_GAP;
  private on = true;

  constructor(scene: Phaser.Scene, root: Phaser.GameObjects.Container, hooks: BarHooks) {
    for (let i = 0; i < BAR_MAX; i++) {
      const v = new SlotView(scene, () => hooks.onTap(i));
      v.setVisible(false);
      this.slots.push(v);
      root.add(v);
    }
  }

  /** The bar's top-left corner on screen. */
  place(x: number, y: number, gap = SLOT_GAP): void {
    this.x = x;
    this.y = y;
    this.gap = gap;
    this.slots.forEach((s, i) => s.setPosition(x + i * (SLOT + gap), y));
  }

  /** Screen rectangle taken by the slots that are shown (zero width when none). */
  rect(): { x: number; y: number; w: number; h: number } {
    const n = this.on ? this.shown.length : 0;
    return { x: this.x, y: this.y, w: barWidth(n, this.gap), h: SLOT };
  }

  /** Show these slots; `off` dims the whole bar (the enemy's phase, an action playing). */
  update(slots: BarSlot[], off: boolean): void {
    this.shown = slots;
    this.slots.forEach((v, i) => {
      const s = slots[i];
      v.setVisible(this.on && s !== undefined);
      if (s) v.show(s, off || (!s.available && s.frame === 'ready'));
    });
  }

  /** Put the whole bar away, or bring it back (the folded HUD's tray). */
  setShown(on: boolean): void {
    this.on = on;
    this.slots.forEach((v, i) => v.setVisible(on && this.shown[i] !== undefined));
  }

  /** Centre of slot `i` (dev hook and tests). */
  point(i: number): { x: number; y: number } | null {
    return i < this.shown.length
      ? { x: this.x + i * (SLOT + this.gap) + SLOT / 2, y: this.y + SLOT / 2 }
      : null;
  }
}
