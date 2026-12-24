/**
 * The counterattack banners: a card for each Aegis strike that needs the player (the colony and map tabs), above the
 * mission banner. An inbound strike has Defend, Auto and Leave under its words, with the odds; a landed force or an
 * open battle has Fight (Continue) and Show. The words and the buttons come from `strikeText.ts`; this only places
 * them. At most two cards show (one on a narrow screen); the rest wait behind a "+1 more". While a sheet is open a
 * card shrinks to a one-line chip, so a sheet never covers live buttons. Leave takes two taps ("Confirm leave" for
 * three seconds), since it cedes the hex.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO } from '../ui/theme';
import { HUD_DEPTH } from '../colony/ColonyHud';
import type { StrikeActionId, StrikeLine } from './strikeText';

const MAX_CARDS = 2;
const PAD = 10;
const GAP = 6;
const BTN_GAP = 6;
/** Leave must be tapped twice within this long. */
export const LEAVE_CONFIRM_MS = 3000;

export interface StrikePlace {
  /** A narrow screen: one card only, the rest behind "+N more". */
  narrow?: boolean;
  /** A sheet is open: show one line (a chip) instead of cards with buttons. */
  chip?: boolean;
}

export interface StrikeUiHost {
  /** Answer an inbound strike: Defend, Auto or Leave. */
  respond(attackId: string, response: 'defend' | 'auto' | 'leave'): void;
  /** Start (or resume) the hand-played defense. */
  fight(attackId: string): void;
  /** Go to the target hex on the Map tab. */
  show(hex: string): void;
  /** Open the drop sheet for this warning on the Map tab (M4e). */
  dropDefend(attackId: string): void;
  /** The chip was tapped: close the sheets so the cards come back. */
  expand(): void;
  /** Something about the cards changed on its own (a Leave armed or expired): lay them out again. */
  changed(): void;
}

interface Card {
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
  buttons: Button[];
  line: StrikeLine | null;
  sig: string;
  wrapW: number;
  chip: boolean;
}

const toneCss = (tone: StrikeLine['tone']): string =>
  tone === 'bad' ? COLORS.dangerCss : tone === 'warn' ? COLORS.amberCss : COLORS.text;

export class StrikeUi {
  private readonly cards: Card[] = [];
  private lines: StrikeLine[] = [];
  /** The strike whose Leave was tapped once: a second tap before `until` confirms. */
  private armed: { id: string; until: number } | null = null;
  /** Screen rectangle the cards take (zero height while hidden). */
  rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: StrikeUiHost,
  ) {
    for (let i = 0; i < MAX_CARDS; i++) this.cards.push(this.makeCard());
    this.hideAll();
  }

  private makeCard(): Card {
    const scene = this.scene;
    const bg = scene.add
      .rectangle(0, 0, 10, 40, 0x2a0f0c, 0.95)
      .setOrigin(0, 0)
      .setStrokeStyle(2, COLORS.danger, 0.95)
      .setDepth(HUD_DEPTH + 6)
      .setInteractive({ useHandCursor: true });
    const card: Card = {
      bg,
      text: scene.add
        .text(0, 0, '', {
          fontFamily: FONT_DISPLAY,
          fontSize: '15px',
          fontStyle: 'bold',
          color: COLORS.dangerCss,
        })
        .setResolution(DPR)
        .setDepth(HUD_DEPTH + 7),
      detail: scene.add
        .text(0, 0, '', { fontFamily: FONT_MONO, fontSize: '11px', color: COLORS.textDim })
        .setResolution(DPR)
        .setDepth(HUD_DEPTH + 7),
      buttons: [],
      line: null,
      sig: '',
      wrapW: 0,
      chip: false,
    };
    bg.on('pointerup', () => {
      if (card.chip) {
        this.host.expand();
        return;
      }
      const tap = card.line?.tap;
      if (card.line && tap) this.run(card.line, tap);
    });
    return card;
  }

  private run(line: StrikeLine, id: StrikeActionId): void {
    if (id === 'leave') {
      const now = this.scene.time.now;
      if (this.armed?.id !== line.attackId || now >= this.armed.until) {
        this.armed = { id: line.attackId, until: now + LEAVE_CONFIRM_MS };
        this.host.changed();
        this.scene.time.delayedCall(LEAVE_CONFIRM_MS, () => {
          if (this.armed && this.scene.time.now >= this.armed.until) {
            this.armed = null;
            this.host.changed();
          }
        });
        return;
      }
      this.armed = null;
    }
    if (id === 'fight') this.host.fight(line.attackId);
    else if (id === 'show') this.host.show(line.hex);
    else if (id === 'drop') this.host.dropDefend(line.attackId);
    else this.host.respond(line.attackId, id);
  }

  private button(card: Card, i: number): Button {
    while (card.buttons.length <= i) {
      const index = card.buttons.length;
      const b = new Button(this.scene, 0, 0, {
        labelKey: 'ui.strike.action.auto',
        fontSize: 13,
        minHeight: 40,
        onClick: () => {
          const a = card.line?.actions[index];
          if (card.line && a) this.run(card.line, a.id);
        },
      }).setDepth(HUD_DEPTH + 8);
      b.setVisible(false);
      card.buttons.push(b);
    }
    return card.buttons[i]!;
  }

  private hideAll(): void {
    for (const c of this.cards) {
      c.bg.setVisible(false).disableInteractive();
      c.text.setVisible(false);
      c.detail.setVisible(false);
      for (const b of c.buttons) b.setVisible(false);
      c.line = null;
      c.sig = '';
    }
    this.rect = { ...this.rect, h: 0 };
  }

  /** The lines to show (most urgent first). Returns true when their words or buttons changed. */
  setLines(lines: StrikeLine[]): boolean {
    const sig = (ls: StrikeLine[]): string =>
      ls
        .map(
          (l) =>
            `${l.attackId}|${l.status}|${l.text}|${l.detail}|${l.actions.map((a) => `${a.id}${a.enabled}${a.labelKey}`).join(',')}`,
        )
        .join('\n');
    const changed = sig(lines) !== sig(this.lines);
    this.lines = lines;
    if (lines.length === 0) this.hideAll();
    return changed;
  }

  get current(): readonly StrikeLine[] {
    return this.lines;
  }

  /** Put the cards at a top-left corner, `w` wide; returns the height they take (0 when hidden). */
  place(x: number, y: number, w: number, visible: boolean, mode: StrikePlace = {}): number {
    if (!visible || this.lines.length === 0) {
      this.hideAll();
      this.rect = { x, y, w, h: 0 };
      return 0;
    }
    let cy = y;
    const chip = mode.chip === true;
    const shown = this.lines.slice(0, chip || mode.narrow ? 1 : MAX_CARDS);
    const more = this.lines.length - shown.length;
    this.cards.forEach((card, i) => {
      const line = shown[i];
      if (!line) {
        card.bg.setVisible(false).disableInteractive();
        card.text.setVisible(false);
        card.detail.setVisible(false);
        for (const b of card.buttons) b.setVisible(false);
        card.line = null;
        return;
      }
      card.line = line;
      card.chip = chip;
      const tail =
        i === shown.length - 1 && more > 0 ? ` ${t('ui.strike.more', { count: more })}` : '';
      if (chip) {
        const textSig = `chip|${line.chip}${tail}|${w}`;
        if (textSig !== card.sig) {
          card.sig = textSig;
          card.text
            .setFontSize(13)
            .setText(line.chip + tail)
            .setColor(toneCss(line.tone))
            .setWordWrapWidth(w - PAD * 2);
        }
        card.text.setPosition(x + PAD, cy + 6).setVisible(true);
        card.detail.setVisible(false);
        for (const b of card.buttons) b.setVisible(false);
        const ch = card.text.height + 12;
        card.bg
          .setPosition(x, cy)
          .setSize(w, ch)
          .setVisible(true)
          .setInteractive({ useHandCursor: true });
        card.bg.input?.hitArea.setTo(0, 0, w, ch);
        cy += ch + GAP;
        return;
      }
      const textSig = `${line.text}|${line.detail}${tail}|${w}`;
      if (textSig !== card.sig) {
        card.sig = textSig;
        card.text
          .setFontSize(15)
          .setText(line.text)
          .setColor(toneCss(line.tone))
          .setWordWrapWidth(w - PAD * 2);
        card.detail.setText(line.detail + tail).setWordWrapWidth(w - PAD * 2);
      }
      const hasDetail = card.detail.text.trim() !== '';
      let h = PAD - 2 + card.text.height + 2;
      card.text.setPosition(x + PAD, cy + PAD - 2).setVisible(true);
      card.detail.setPosition(x + PAD, cy + h).setVisible(hasDetail);
      if (hasDetail) h += card.detail.height + 2;
      h += 6;
      // the buttons share one row
      const n = line.actions.length;
      const bw = Math.floor((w - PAD * 2 - BTN_GAP * (n - 1)) / n);
      line.actions.forEach((a, k) => {
        const b = this.button(card, k);
        const arming = a.id === 'leave' && this.armed?.id === line.attackId;
        b.setLabel(arming ? 'ui.strike.action.leave_confirm' : a.labelKey)
          .setStyle({
            ...(a.primary !== undefined ? { primary: a.primary } : {}),
            ...(a.danger !== undefined ? { danger: a.danger } : {}),
            width: bw,
          })
          .setMinHeight(40)
          .setEnabled(a.enabled)
          .setVisible(true);
      });
      // one height for the row (a label that wraps makes its button taller than the others)
      const rowH = Math.max(40, ...line.actions.map((_, k) => card.buttons[k]!.height));
      line.actions.forEach((_, k) => {
        card.buttons[k]!.setMinHeight(rowH).setPosition(
          x + PAD + bw / 2 + k * (bw + BTN_GAP),
          cy + h + rowH / 2,
        );
      });
      for (let k = n; k < card.buttons.length; k++) card.buttons[k]!.setVisible(false);
      const bh = card.buttons[0]?.height ?? 44;
      h += bh + PAD - 2;
      card.bg.setPosition(x, cy).setSize(w, h).setVisible(true);
      if (line.tap) card.bg.setInteractive({ useHandCursor: true });
      else card.bg.disableInteractive();
      card.bg.input?.hitArea.setTo(0, 0, w, h);
      cy += h + GAP;
    });
    const total = cy - y - GAP;
    this.rect = { x, y, w, h: total };
    return total;
  }

  /** Screen centre of a banner button (dev hook and tests); null when it is not shown. */
  buttonPoint(attackId: string, action: StrikeActionId): { x: number; y: number } | null {
    const card = this.cards.find((c) => c.line?.attackId === attackId);
    const i = card?.line?.actions.findIndex((a) => a.id === action) ?? -1;
    const b = card && i >= 0 ? card.buttons[i] : undefined;
    return b?.visible ? { x: b.x, y: b.y } : null;
  }

  debug() {
    return {
      rect: { ...this.rect },
      lines: this.lines.map((l) => ({
        id: l.attackId,
        status: l.status,
        text: l.text,
        detail: l.detail,
        actions: l.actions.map((a) => ({ id: a.id, enabled: a.enabled })),
      })),
    };
  }
}
