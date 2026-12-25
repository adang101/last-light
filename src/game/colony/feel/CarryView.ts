/**
 * A person in the hand (M4k): they dangle and swing from the pointer, every room that can take them lights up with
 * what they would add there, and the one under them lights brightest.
 */
import Phaser from 'phaser';
import { t } from '../../../i18n';
import { mute } from '../../access/model';
import { DPR } from '../../ui/display';
import { COLORS, FONT_DISPLAY, fontPx } from '../../ui/theme';
import { resourceName } from '../colonyText';
import type { Rect } from '../layout';
import { hanging, stepSwing, type Swing } from './crewMotion';
import type { DropPlan } from './assign';

export interface Offer {
  roomId: string;
  rect: Rect;
  /** An incident: they would answer it. */
  respond: boolean;
  plan: DropPlan | null;
}

/** The words over a lit room. */
export function offerText(o: Offer): string {
  if (o.respond) return t('ui.drop.respond');
  const p = o.plan!;
  if (p.actions.length === 0) return t('ui.drop.here');
  let what: string;
  if (p.gain === null || !p.resource) what = t('ui.drop.crew');
  else {
    const amount = Math.round(p.gain * 10) / 10;
    what = t(amount < 0 ? 'ui.drop.loss' : 'ui.drop.gain', {
      amount,
      resource: resourceName(p.resource as Parameters<typeof resourceName>[0]),
    });
  }
  return p.swapId ? t('ui.drop.swap', { what }) : what;
}

export class CarryView {
  readonly g: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private offers: Offer[] = [];
  private swing: Swing = hanging();
  private lastX = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layer: Phaser.GameObjects.Container,
  ) {
    this.g = scene.add.graphics();
    layer.add(this.g);
  }

  start(x: number): void {
    this.swing = hanging();
    this.lastX = x;
    this.offers = [];
  }

  offer(offers: Offer[]): void {
    this.offers = offers;
  }

  get offered(): readonly Offer[] {
    return this.offers;
  }

  /** The label of one room, for checks. */
  labelFor(roomId: string): string | null {
    const o = this.offers.find((x) => x.roomId === roomId);
    return o ? offerText(o) : null;
  }

  /** The swing for this frame (`x` is the pointer's screen x). Straight under reduced motion. */
  angle(x: number, dtMs: number, still: boolean): number {
    this.swing = still ? hanging() : stepSwing(this.swing, x - this.lastX, dtMs);
    this.lastX = x;
    return this.swing.angle;
  }

  /** Light the rooms; `over` is the one under the pointer, taken or not. */
  draw(over: { id: string; rect: Rect } | null, zoom: number): void {
    const g = this.g.clear();
    let n = 0;
    for (const o of this.offers) {
      const hot = over?.id === o.roomId;
      const r = o.rect;
      const color = o.respond ? COLORS.danger : COLORS.amber;
      g.fillStyle(color, hot ? 0.28 : 0.12).fillRect(r.x, r.y, r.w, r.h);
      g.lineStyle(hot ? 5 : 2, color, hot ? 1 : 0.85).strokeRect(
        r.x + 2,
        r.y + 2,
        r.w - 4,
        r.h - 4,
      );
      let label = this.labels[n];
      if (!label) {
        label = mute(
          this.scene.add
            .text(0, 0, '', {
              fontFamily: FONT_DISPLAY,
              fontSize: fontPx(14),
              fontStyle: 'bold',
              color: '#ffe2a8',
              backgroundColor: '#05080d',
              padding: { x: 5, y: 2 },
              align: 'center',
            })
            .setOrigin(0.5, 1)
            .setResolution(DPR * 1.5),
        );
        this.layer.add(label);
        this.labels.push(label);
      }
      // the same size on screen at every zoom, wrapped inside its room
      label.setScale(1 / zoom).setWordWrapWidth(Math.max(60, r.w * zoom - 8));
      label
        .setText(offerText(o))
        .setPosition(r.x + r.w / 2, r.y + r.h - 6)
        .setVisible(true);
      n++;
    }
    if (over && !this.offers.some((o) => o.roomId === over.id)) {
      const r = over.rect;
      g.lineStyle(4, COLORS.danger, 1).strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    }
    for (; n < this.labels.length; n++) this.labels[n]!.setVisible(false);
  }

  clear(): void {
    this.offers = [];
    this.g.clear();
    for (const l of this.labels) l.setVisible(false);
  }
}
