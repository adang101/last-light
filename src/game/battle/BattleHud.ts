import Phaser from 'phaser';
import { gesture, lastPointerTouch } from '../ui/pointer';
import { forHand } from '../opening/director';
import { TapScroll } from '../ui/TapScroll';
import { EndTurnControl, HOLD_MS } from './endTurnControl';
import { t } from '../../i18n';
import type { ActionOption, ActionType, BattlePhase, BattleUnit } from '../../shared/battle';
import { isTouchPrimary } from '../settings';
import { DPR } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, MIN_TAP, fontPx, textPx, textScale } from '../ui/theme';
import { fitText } from '../ui/fit';
import { HudButton } from './HudButton';
import { AbilityBarView, SLOT, barWidth, barFit } from './AbilityBarView';
import type { BarSlot } from './abilityBar';
import { UNIT_COLORS } from './UnitSprite';
import { motionTween } from '../motion';
import { isModal, mute } from '../access/model';
import { announce } from '../access/announce';

export type SpeedMode = 'x1' | 'x2' | 'skip';

/** Abilities in bar order; the first six get hotkeys 1-6, Medkit and Revive get 7 and 8, Evac 9. */
export const ABILITY_ORDER: readonly Exclude<ActionType, 'endTurn'>[] = [
  'move',
  'dash',
  'shoot',
  'overwatch',
  'hunker',
  'reload',
  'useItem',
  'revive',
  'evac',
];

/** Extra ability of missions with an interact objective (hotkey 0). */
const ELLIPSIS = String.fromCharCode(0x2026);
export const INTERACT_ABILITY = 'interact' as const;

export { HOLD_MS };

export interface HudCallbacks {
  onBack(): void;
  onRotate(): void;
  onZoom(): void;
  onMap(): void;
  onLog(): void;
  onSpeed(): void;
  onNext(): void;
  onAction(type: Exclude<ActionType, 'endTurn'>): void;
  onDisabledAction(reasonKey: string): void;
  /** A tap on slot `i` of the soldier ability bar. */
  onAbility(i: number): void;
  onConfirm(): void;
  onCancel(): void;
  onEndTurn(): void;
  onPlayAgain(): void;
  onResultBack(): void;
}

export interface HudModel {
  turn: number;
  phase: BattlePhase;
  /** Null until every pod has been revealed: the count is not known before that. */
  enemiesLeft: number | null;
  unit: BattleUnit | null;
  unitIsSelected: boolean;
  options: ActionOption[] | null;
  activeAction: ActionType | null;
  detail: string | null;
  hasPending: boolean;
  busy: boolean;
  speed: SpeedMode;
  zoom: 1 | 2 | 3;
  mapShown: boolean;
  logOpen: boolean;
  /** Mission objective line (already translated); null = the default eliminate line. */
  objective?: string | null;
  /** A landmark's line under the top bar (M4g: where the Plough is); null or absent = none. */
  landmark?: string | null;
  /** The selected soldier's special abilities (up to six); empty or absent hides the bar. */
  bar?: BarSlot[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const LOG_LINE_H = 15;
/** The least share of the screen's height the board keeps (M4h): under it, the controls fold away (`compact`). */
export const BOARD_SHARE = 0.45;
/** Height of the top bar; the camera buttons and the minimap sit below it. */
const TOP_H = 56;

const clip = (full: string, n: number): string => `${full.slice(0, n).trimEnd()}\u2026`;

/** Set single-line text, ellipsised so it never exceeds `maxW` (no wrapping under neighbouring controls). */
function fitLine(obj: Phaser.GameObjects.Text, full: string, maxW: number): void {
  obj.setText(full);
  if (obj.width <= maxW) return;
  let lo = 0;
  let hi = full.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    obj.setText(clip(full, mid));
    if (obj.width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  obj.setText(clip(full, lo));
}

/** What a soldier's card says about their state. */
function unitFlags(u: BattleUnit): string[] {
  const flags: string[] = [];
  if (u.status === 'downed') flags.push(t('battle.status.downed', { turns: u.bleedTurns ?? 0 }));
  if (u.overwatch) flags.push(t('battle.status.overwatch'));
  if (u.hunkered) flags.push(t('battle.status.hunkered'));
  if (u.panicked) flags.push(t('battle.status.panicked'));
  if (u.grit) flags.push(t('battle.status.grit'));
  if (u.shieldBroken > 0) flags.push(t('battle.status.shield_broken'));
  if (u.fleeing) flags.push(t('battle.status.fleeing'));
  return flags;
}

/** All the on-screen controls of the battle. Text is always t(key). Positions come from layout(). */
export class BattleHud {
  readonly root: Phaser.GameObjects.Container;
  mapArea: Rect = { x: 0, y: 0, w: 100, h: 100 };
  private w = 0;
  private h = 0;
  private wide = false;
  private textW = 200;
  private touch: boolean;
  private model: HudModel | null = null;

  private readonly topBg: HoloRect;
  private readonly turnText: Phaser.GameObjects.Text;
  private readonly objectiveText: Phaser.GameObjects.Text;
  private readonly landmarkText: Phaser.GameObjects.Text;
  private readonly backBtn: HudButton;
  private readonly logBtn: HudButton;
  private readonly speedBtn: HudButton;
  private readonly rotateBtn: HudButton;
  private readonly zoomBtn: HudButton;
  private readonly mapBtn: HudButton;

  private readonly panelBg: HoloRect;
  private readonly panelGfx: Phaser.GameObjects.Graphics;
  private readonly nameText: Phaser.GameObjects.Text;
  private readonly hpText: Phaser.GameObjects.Text;
  private readonly shieldText: Phaser.GameObjects.Text;
  private readonly statText: Phaser.GameObjects.Text;
  private readonly flagText: Phaser.GameObjects.Text;
  private readonly apLabel: Phaser.GameObjects.Text;
  private readonly nextBtn: HudButton;

  private readonly abilityBtns = new Map<string, HudButton>();
  /** Ability buttons in bar order (the interact button joins on missions that have one). */
  private order: Exclude<ActionType, 'endTurn'>[] = [...ABILITY_ORDER];
  private readonly endBtn: HudButton;
  private readonly confirmBtn: HudButton;
  private readonly cancelBtn: HudButton;

  private readonly detailBg: HoloRect;
  private readonly detailText: Phaser.GameObjects.Text;
  private readonly toastText: Phaser.GameObjects.Text;
  private toastTimer?: Phaser.Time.TimerEvent;
  private readonly bannerText: Phaser.GameObjects.Text;

  private readonly logBg: HoloRect;
  private readonly logTitle: Phaser.GameObjects.Text;
  private readonly logText: Phaser.GameObjects.Text;
  private logLines: string[] = [];
  private logScroll = 0;
  private logOpen = false;

  private readonly resultBg: Phaser.GameObjects.Rectangle;
  private readonly resultPanel: HoloRect;
  private readonly resultTitle: Phaser.GameObjects.Text;
  private readonly resultStats: Phaser.GameObjects.Text;
  private readonly againBtn: HudButton;
  private readonly resultBackBtn: HudButton;

  /**
   * Folded controls (M4h), for a portrait screen where the standing ones would leave the board under `BOARD_SHARE`: the
   * soldier on one card, the abilities in a tray that opens over the board and closes after a choice, the camera
   * buttons behind View and the landmark's line behind Notes.
   */
  private compact = false;
  private actionsOpen = false;
  private viewOpen = false;
  private notesOpen = false;
  private readonly trayBg: HoloRect;
  private readonly actionsBtn: HudButton;
  private readonly viewBtn: HudButton;
  private readonly notesBtn: HudButton;
  /** The soldier card has a row for states (compact only). */
  private flagRow = false;

  private chosenId: string | null = null;
  private readonly endTurn = new EndTurnControl();
  private readonly bar: AbilityBarView;
  /** The battle has soldiers with special abilities: the bar's row is reserved. */
  private barOn = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly cb: HudCallbacks,
  ) {
    this.touch = isTouchPrimary() || !scene.sys.game.device.os.desktop;
    const dpr = DPR;
    // Headings (bold = true) use the condensed sans; everything else is monospace.
    const text = (size: number, color: string = COLORS.text, bold = false) =>
      scene.add
        .text(0, 0, '', {
          fontFamily: bold ? FONT_DISPLAY : FONT_MONO,
          fontStyle: bold ? 'bold' : 'normal',
          fontSize: fontPx(bold ? Math.round(size * 1.15) : size),
          letterSpacing: bold ? 1 : 0,
          color,
        })
        .setResolution(dpr);

    this.topBg = new HoloRect(scene, 'bar', true);
    this.turnText = text(15, COLORS.text, true);
    this.objectiveText = text(12, COLORS.textDim);
    this.landmarkText = text(12, '#bdf4ee');
    this.landmarkText.setBackgroundColor('#07181b').setPadding(8, 5, 8, 5).setVisible(false);
    this.landmarkText.setOrigin(1, 0);
    this.backBtn = new HudButton(scene, {
      labelKey: 'battle.hud.back',
      width: 64,
      height: 44,
      onClick: cb.onBack,
    });
    this.logBtn = new HudButton(scene, {
      labelKey: 'battle.hud.log',
      width: 52,
      height: 44,
      onClick: cb.onLog,
    });
    this.speedBtn = new HudButton(scene, {
      labelKey: 'battle.hud.speed_x1',
      width: 72,
      height: 44,
      fontSize: 13,
      onClick: cb.onSpeed,
    });
    this.rotateBtn = new HudButton(scene, {
      labelKey: 'battle.hud.rotate',
      sub: this.touch ? '' : t('battle.hud.key_rotate'),
      width: 76,
      height: 48,
      onClick: cb.onRotate,
    });
    this.zoomBtn = new HudButton(scene, {
      labelKey: 'battle.hud.zoom_1',
      width: 76,
      height: 48,
      onClick: cb.onZoom,
    });
    this.mapBtn = new HudButton(scene, {
      labelKey: 'battle.hud.map_hide',
      width: 76,
      height: 48,
      onClick: cb.onMap,
    });

    this.panelBg = new HoloRect(scene, 'panel', true);
    this.panelGfx = scene.add.graphics();
    this.nameText = text(14, COLORS.text, true);
    this.hpText = text(12);
    this.shieldText = text(12, '#7ff0e2');
    this.statText = text(12, COLORS.textDim);
    this.flagText = text(12, '#f2b84b');
    this.apLabel = text(12, COLORS.textDim);
    this.nextBtn = new HudButton(scene, {
      labelKey: 'battle.hud.next',
      sub: this.touch ? undefined : t('battle.hud.key_next'),
      width: 60,
      height: 50,
      fontSize: 14,
      onClick: cb.onNext,
    });

    for (const type of [...ABILITY_ORDER, INTERACT_ABILITY]) {
      const btn = new HudButton(scene, {
        labelKey: `battle.action.${type}`,
        sub: '',
        width: 90,
        height: 48,
        fontSize: 14,
        onClick: () => {
          this.actionsOpen = false;
          this.applyFold();
          cb.onAction(type);
        },
      });
      btn.disabledClick = () => {
        const opt = this.model?.options?.find((o) => o.type === type);
        cb.onDisabledAction(opt?.reasonKey ?? forHand('battle.hint.select', lastPointerTouch()));
      };
      btn.reason = () => {
        const opt = this.model?.options?.find((o) => o.type === type);
        return opt?.reasonKey ? t(opt.reasonKey) : gesture('battle.hint.select');
      };
      this.abilityBtns.set(type, btn);
    }
    this.endBtn = new HudButton(scene, {
      labelKey: 'battle.hud.end_turn',
      sub: this.holdHint(),
      width: 200,
      height: 56,
      fontSize: 17,
      primary: true,
      onHoldStart: () => this.holdStart(),
      onHoldEnd: () => this.holdCancel(),
      onClick: () => this.tapEndTurn(),
    });
    this.confirmBtn = new HudButton(scene, {
      labelKey: 'battle.hud.confirm',
      width: 150,
      height: 56,
      fontSize: 18,
      primary: true,
      onClick: cb.onConfirm,
    });
    this.cancelBtn = new HudButton(scene, {
      labelKey: 'battle.hud.cancel',
      width: 100,
      height: 56,
      fontSize: 16,
      onClick: cb.onCancel,
    });

    this.trayBg = new HoloRect(scene, 'panel', true);
    const fold = (labelKey: string, onClick: () => void) =>
      new HudButton(scene, { labelKey, width: 76, height: 48, onClick });
    this.actionsBtn = fold('battle.hud.actions', () => this.toggleFold('actions'));
    this.viewBtn = fold('battle.hud.view', () => this.toggleFold('view'));
    this.notesBtn = fold('battle.hud.notes', () => this.toggleFold('notes'));

    this.detailBg = new HoloRect(scene, 'alert', true);
    this.detailText = text(13);
    this.toastText = text(14, '#ffe1a6', true);
    this.toastText.setBackgroundColor('#241703').setPadding(10, 6, 10, 6).setVisible(false);
    this.bannerText = text(32, '#ffb23e', true);
    this.bannerText.setStroke('#05070c', 7).setVisible(false);

    this.logBg = new HoloRect(scene, 'panel', true);
    this.logTitle = text(12, COLORS.textDim, true);
    this.logText = text(12, '#cfd8ea');
    this.logText.setOrigin(0, 1);

    this.resultBg = scene.add
      .rectangle(0, 0, 10, 10, 0x000000, 0.65)
      .setOrigin(0, 0)
      .setInteractive();
    isModal(mute(this.resultBg));
    this.resultPanel = new HoloRect(scene, 'alert', true);
    this.resultTitle = text(38, '#ffb23e', true).setOrigin(0.5);
    this.resultStats = text(14).setOrigin(0.5).setAlign('center');
    this.againBtn = new HudButton(scene, {
      labelKey: 'battle.result.again',
      width: 240,
      height: 56,
      fontSize: 18,
      primary: true,
      onClick: cb.onPlayAgain,
    });
    this.resultBackBtn = new HudButton(scene, {
      labelKey: 'battle.result.back',
      width: 240,
      height: 50,
      fontSize: 16,
      onClick: cb.onResultBack,
    });

    this.root = scene.add.container(0, 0, [
      this.topBg,
      this.turnText,
      this.objectiveText,
      this.backBtn,
      this.logBtn,
      this.speedBtn,
      this.rotateBtn,
      this.zoomBtn,
      this.mapBtn,
      this.panelBg,
      this.panelGfx,
      this.nameText,
      this.hpText,
      this.shieldText,
      this.statText,
      this.flagText,
      this.apLabel,
      this.nextBtn,
      this.viewBtn,
      this.notesBtn,
      this.actionsBtn,
      this.trayBg,
      ...this.abilityBtns.values(),
      this.endBtn,
      this.confirmBtn,
      this.cancelBtn,
      this.detailBg,
      this.detailText,
      this.landmarkText,
      this.logBg,
      this.logTitle,
      this.logText,
      this.toastText,
      this.bannerText,
      this.resultBg,
      this.resultPanel,
      this.resultTitle,
      this.resultStats,
      this.againBtn,
      this.resultBackBtn,
    ]);
    this.bar = new AbilityBarView(scene, this.root, {
      onTap: (i) => {
        this.actionsOpen = false;
        this.applyFold();
        cb.onAbility(i);
      },
    });
    this.root.setDepth(1000);
    this.showResult(null);
    this.logBg.on('wheel', (_p: unknown, _dx: number, dy: number) =>
      this.scrollLog(dy > 0 ? -1 : 1),
    );
    let lastY = 0;
    this.logBg.on('pointerdown', (p: Phaser.Input.Pointer) => (lastY = p.y));
    this.logBg.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const dy = p.y - lastY;
      if (Math.abs(dy) >= LOG_LINE_H) {
        this.scrollLog(dy > 0 ? 1 : -1);
        lastY = p.y;
      }
    });
  }

  /** Show the interact button (missions with an interact objective). Call before the first layout. */
  setInteractEnabled(on: boolean): void {
    this.order = on ? [...ABILITY_ORDER, INTERACT_ABILITY] : [...ABILITY_ORDER];
    if (this.w > 0) this.layout(this.w, this.h);
  }

  /** Reserve a row for the ability bar (battles whose soldiers have special abilities). Call before the first layout. */
  setBarEnabled(on: boolean): void {
    this.barOn = on;
    if (this.w > 0) this.layout(this.w, this.h);
  }

  // ---------------------------------------------------------------- layout

  layout(w: number, h: number): Rect {
    this.w = w;
    this.h = h;
    this.wide = w >= 900 && w > h * 1.15;
    const pad = 8;
    const topH = this.topBarHeight(w);
    this.topH = topH;
    this.topBg.setPosition(0, 0).setSize(w, topH);
    this.backBtn.setPosition(pad, 6);
    this.speedBtn.setPosition(w - pad - 72, 6);
    this.logBtn.setPosition(w - pad - 72 - 6 - 52, 6);
    const textX = pad + 64 + 10;
    const textW = this.logBtn.x - 8 - textX;
    this.textW = textW;
    this.turnText.setPosition(textX, 6);

    let bottomTop: number;
    const mapW = w;
    this.noteH = this.noteStrip(w);
    // five abilities to a row, not four, where the strip would otherwise fold the controls
    this.tight = false;
    this.tight = h - this.stackH(w, h) - 4 - topH - this.noteH < h * BOARD_SHARE;
    this.compact = !this.wide && h - this.stackH(w, h) - 4 - topH - this.noteH < h * BOARD_SHARE;
    if (this.compact) bottomTop = this.layoutCompact(w, h);
    else if (this.wide) {
      const barH = 88;
      bottomTop = h - barH;
      const panelW = 372;
      this.placePanel(pad, bottomTop + 8, panelW, barH - 16);
      const endW = 210;
      const abilX = pad + panelW + pad;
      const abilW = w - abilX - endW - pad * 2;
      const gap = 6;
      const n = this.order.length;
      const bw = Math.min(110, (abilW - gap * (n - 1)) / n);
      const totalW = bw * n + gap * (n - 1);
      const startX = abilX + (abilW - totalW) / 2;
      this.order.forEach((type, i) => {
        (this.abilityBtns.get(type) as HudButton)
          .resize(bw, 56)
          .setPosition(startX + i * (bw + gap), bottomTop + (barH - 56) / 2);
      });
      this.placeActionRow(w - endW - pad, bottomTop + (barH - 56) / 2, endW);
      this.bar.place(w - pad - barWidth(6), bottomTop - 4 - SLOT);
      this.detailAnchor = { x: pad, bottom: bottomTop - 8, w: 360 };
    } else {
      const rowH = 56;
      const { panelH, abilH, cols } = this.classic(w, h);
      const g = 6;
      const barH = this.barOn ? SLOT + g : 0;
      const stack = this.stackH(w, h);
      bottomTop = h - stack;
      this.placePanel(pad, bottomTop, w - pad * 2, panelH);
      const fit = barFit(w);
      this.bar.place(fit.x, bottomTop + panelH + g, fit.gap);
      const bw = (w - pad * 2 - g * (cols - 1)) / cols;
      this.order.forEach((type, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        (this.abilityBtns.get(type) as HudButton)
          .resize(bw, abilH)
          .setPosition(pad + col * (bw + g), bottomTop + panelH + g + barH + row * (abilH + g));
      });
      this.placeActionRow(pad, h - pad - rowH, w - pad * 2);
      this.detailAnchor = { x: pad, bottom: bottomTop - 6, w: w - pad * 2 };
    }
    // Unfolded, the landmark's line has a strip of its own under the top bar and the board starts below it.
    const boardTop = topH + (this.compact ? 0 : this.noteH);
    // Camera buttons sit at the top-left of the map, out of the way of the detail card.
    this.rotateBtn.setPosition(pad, boardTop + 8);
    // large text leaves the board less height: the three camera buttons share one row
    const oneRow = textScale() > 1;
    this.zoomBtn.setPosition(
      oneRow ? pad + (76 + 6) * 2 : pad,
      oneRow ? boardTop + 8 : boardTop + 62,
    );
    this.mapBtn.setPosition(pad + 76 + 6, boardTop + 8);
    if (this.compact) {
      this.viewBtn.setPosition(pad, topH + 8);
      this.rotateBtn.setPosition(pad + 82, topH + 8);
      this.mapBtn.setPosition(pad + 82 * 2, topH + 8);
      this.zoomBtn.setPosition(pad + 82 * 3, topH + 8);
      this.notesBtn.setPosition(w - pad - 76, topH + 8);
    }

    // Log panel
    const logW = this.wide ? 272 : w - pad * 2;
    const logH = this.wide ? 260 : Math.min(220, h * 0.28);
    this.logBg.setPosition(w - pad - logW, topH + 6).setSize(logW, logH);
    this.logTitle.setPosition(this.logBg.x + 8, this.logBg.y + 4);
    this.logText.setPosition(this.logBg.x + 8, this.logBg.y + logH - 6).setWordWrapWidth(logW - 16);

    this.toastText
      .setPosition(w / 2, this.detailAnchor.bottom - 8)
      .setOrigin(0.5, 1)
      .setWordWrapWidth(w - 40);
    this.bannerText
      .setPosition(w / 2, h * 0.3)
      .setOrigin(0.5)
      .setAlign('center');
    this.bannerText.setWordWrapWidth(Math.max(120, w - 32), true);

    this.resultBg.setSize(w, h);
    this.resultBg.input?.hitArea.setTo(0, 0, w, h);
    const rpw = Math.min(340, w - 24);
    this.resultPanel.setPosition(w / 2 - rpw / 2, h / 2 - 165).setSize(rpw, 330);
    this.resultTitle.setPosition(w / 2, h / 2 - 115);
    this.resultStats.setPosition(w / 2, h / 2 - 50).setWordWrapWidth(Math.min(340, w - 24) - 30);
    this.againBtn.setPosition(w / 2 - 120, h / 2 + 10);
    this.resultBackBtn.setPosition(w / 2 - 120, h / 2 + 80);

    // On wide screens an open log takes its own column so it never covers the board.
    const boardW = this.wide && this.logOpen ? this.logBg.x - 6 : mapW;
    this.mapArea = { x: 0, y: boardTop, w: boardW, h: bottomTop - boardTop - 4 };
    // The landmark's line: in its strip, or (folded, behind Notes) over the board under the camera buttons.
    this.landmarkText
      .setPosition(boardW - pad, this.compact ? topH + 60 : topH + 4)
      .setWordWrapWidth(this.compact ? boardW - 3 * pad : boardW - 2 * pad - 16);
    this.applyLogVisibility();
    if (this.model) this.update(this.model);
    return this.mapArea;
  }

  /** The measures of the standing controls on a portrait screen. */
  private classic(w: number, h: number): { panelH: number; abilH: number; cols: number } {
    const large = textScale() > 1;
    // with large text a button holds its name over its cost
    return {
      panelH: large ? this.largePanelH() : 64,
      abilH: large ? 58 : 48,
      cols: this.abilityCols(w, h),
    };
  }

  /** The height the standing controls take from the bottom of a portrait screen. */
  private stackH(w: number, h: number): number {
    const { panelH, abilH, cols } = this.classic(w, h);
    const rows = Math.ceil(this.order.length / cols);
    const barH = this.barOn ? SLOT + 6 : 0;
    return panelH + 6 + barH + (abilH + 6) * rows + 6 + 56 + 8;
  }

  /** The folded controls: the soldier's card and one row of buttons; the tray stands over the board. */
  private layoutCompact(w: number, h: number): number {
    const pad = 8;
    const g = 6;
    const name = Math.ceil(textPx(16) * 1.35);
    const row = Math.ceil(textPx(12) * 1.35);
    const panelH = Math.max(64, name + row * (this.flagRow ? 3 : 2) + 8);
    const rowH = 56;
    const bottomTop = h - (panelH + g + rowH + pad);
    this.placePanel(pad, bottomTop, w - pad * 2, panelH);
    const abilH = textScale() > 1 ? 58 : 48;
    const cols = 4;
    const rows = Math.ceil(this.order.length / cols);
    const barH = this.barOn ? SLOT + g : 0;
    const trayH = g + barH + (abilH + g) * rows;
    const trayY = bottomTop - 4 - trayH;
    this.trayBg.setPosition(pad - 4, trayY).setSize(w - (pad - 4) * 2, trayH);
    const fit = barFit(w);
    this.bar.place(fit.x, trayY + g, fit.gap);
    const bw = (w - pad * 2 - g * (cols - 1)) / cols;
    this.order.forEach((type, i) => {
      (this.abilityBtns.get(type) as HudButton)
        .resize(bw, abilH)
        .setPosition(
          pad + (i % cols) * (bw + g),
          trayY + g + barH + Math.floor(i / cols) * (abilH + g),
        );
    });
    this.detailAnchor = { x: pad, bottom: bottomTop - 6, w: w - pad * 2 };
    return bottomTop;
  }

  /** The row under the soldier's card: Actions beside End turn, or beside Cancel and Confirm. */
  private placeFoldRow(): void {
    const pad = 8;
    const y = this.h - pad - 56;
    const actionsW = 96;
    this.actionsBtn.resize(actionsW, 56).setPosition(pad, y);
    const x = pad + actionsW + 6;
    const room = this.w - x - pad;
    this.endBtn.resize(room, 56).setPosition(x, y);
    const cancelW = 92;
    this.cancelBtn.resize(cancelW, 56).setPosition(x, y);
    this.confirmBtn.resize(room - cancelW - 6, 56).setPosition(x + cancelW + 6, y);
  }

  private toggleFold(which: 'actions' | 'view' | 'notes'): void {
    if (which === 'actions') this.actionsOpen = !this.actionsOpen;
    if (which === 'view') this.viewOpen = !this.viewOpen;
    if (which === 'notes') this.notesOpen = !this.notesOpen;
    if (this.model) this.update(this.model);
  }

  /** Shut whatever stands open over the board; true when something did. */
  closeTrays(): boolean {
    if (!this.compact || !(this.actionsOpen || this.viewOpen || this.notesOpen)) return false;
    this.actionsOpen = this.viewOpen = this.notesOpen = false;
    if (this.model) this.update(this.model);
    return true;
  }

  get folded(): boolean {
    return this.compact;
  }

  /** Show what the fold has open and hide the rest. */
  private applyFold(): void {
    const tray = !this.compact || this.actionsOpen;
    for (const [type, btn] of this.abilityBtns)
      btn.setVisible(tray && (this.order as readonly string[]).includes(type));
    this.bar.setShown(tray);
    this.trayBg.setVisible(this.compact && this.actionsOpen);
    this.actionsBtn.setVisible(this.compact).setOn(this.actionsOpen);
    this.viewBtn.setVisible(this.compact).setOn(this.viewOpen);
    const camera = !this.compact || this.viewOpen;
    for (const b of [this.rotateBtn, this.zoomBtn, this.mapBtn]) b.setVisible(camera);
    const landmark = !!this.model?.landmark;
    this.notesBtn.setVisible(this.compact && landmark && !this.viewOpen).setOn(this.notesOpen);
    this.landmarkText.setVisible(
      landmark &&
        (this.wide || !this.logOpen) &&
        (!this.compact || (this.notesOpen && !this.viewOpen)),
    );
    if (this.compact && this.actionsOpen) {
      this.detailBg.setVisible(false);
      this.detailText.setVisible(false);
    }
  }

  /** Open or close the log column; the caller re-runs layout() to refit the board. */
  /**
   * Four abilities to a row, or five with large text on a short screen, so the board keeps a strip of its own; not where
   * a name would then not fit its button.
   */
  private abilityCols(w: number, h: number): number {
    if (!(this.tight && this.noteH > 0) && (textScale() <= 1 || h >= 700)) return 4;
    const room = (w - 16 - 6 * 4) / 5 - 6;
    const names = this.order.map((type) => this.abilityBtns.get(type)?.labelNeeds ?? 0);
    return Math.max(...names) <= room ? 5 : 4;
  }

  setLogOpen(open: boolean): void {
    this.logOpen = open;
  }

  /** Screen rectangles of HUD panels floating over the map (detail card, and the log when it overlays). */
  /** The board's part of the screen, as last laid out. */
  get boardArea(): Rect {
    return this.mapArea;
  }

  /** The camera buttons' rectangles (their positions are their top-left corners). */
  cameraRects(): Rect[] {
    return [this.viewBtn, this.notesBtn, this.rotateBtn, this.zoomBtn, this.mapBtn]
      .filter((b) => b.visible)
      .map((b) => ({ x: b.x, y: b.y, w: b.width, h: b.height }));
  }

  /** Top-left of the free map corner under the camera buttons (where the minimap sits). */
  minimapAnchor(): { x: number; y: number } {
    const above = this.compact ? this.viewBtn : this.zoomBtn;
    return { x: 8, y: above.y + 48 + 6 };
  }

  avoidRects(): Rect[] {
    const r: Rect[] = [];
    if (this.detailBg.visible)
      r.push({
        x: this.detailBg.x,
        y: this.detailBg.y,
        w: this.detailBg.width,
        h: this.detailBg.height,
      });
    if (this.wide && this.barOn && this.bar.rect().w > 0) r.push(this.bar.rect());
    const line = this.landmarkRect();
    if (line) r.push(line);
    if (this.trayBg.visible)
      r.push({
        x: this.trayBg.x,
        y: this.trayBg.y,
        w: this.trayBg.width,
        h: this.trayBg.height,
      });
    if (this.logOpen)
      r.push({ x: this.logBg.x, y: this.logBg.y, w: this.logBg.width, h: this.logBg.height });
    return r;
  }

  /** Where the landmark's line stands, or null when it is not shown. */
  landmarkRect(): Rect | null {
    const o = this.landmarkText;
    return o.visible ? { x: o.x - o.width, y: o.y, w: o.width, h: o.height } : null;
  }

  private topH = TOP_H;
  /** The height the landmark's line would take as a strip of its own, as last laid out. */
  private noteH = 0;
  private tight = false;
  /** The objective takes a line of its own, under the buttons. */
  private objectiveBelow = false;

  /** The height a strip for the landmark's line takes; 0 with no line. */
  private noteStrip(w: number): number {
    if (!this.model?.landmark) return 0;
    this.landmarkText.setText(this.model.landmark);
    this.landmarkText.setFontSize(textPx(w < 380 ? 11 : 12)).setWordWrapWidth(w - 8 * 2 - 16);
    return Math.ceil(this.landmarkText.height) + 8;
  }

  private turnLine(): string {
    const m = this.model;
    return m
      ? t('battle.hud.turn_line', { turn: m.turn, phase: t(`battle.hud.phase_${m.phase}`) })
      : '';
  }

  private objectiveLine(): string {
    const m = this.model;
    if (!m) return '';
    const short = this.w < 600;
    const key =
      m.enemiesLeft === null
        ? short
          ? 'battle.objective_short_unknown'
          : 'battle.objective_unknown'
        : short
          ? 'battle.objective_short'
          : 'battle.objective';
    return m.objective ?? t(key, { count: m.enemiesLeft ?? 0 });
  }

  /** The header holds its two lines beside the buttons, or grows to show them whole. */
  private topBarHeight(w: number): number {
    const textX = 8 + 64 + 10;
    const textW = w - 8 - 72 - 6 - 52 - 8 - textX;
    this.turnText.setWordWrapWidth(textScale() > 1 ? textW : null).setText(this.turnLine());
    const turnH = this.turnText.height;
    this.objectiveText.setWordWrapWidth(null).setText(this.objectiveLine());
    this.objectiveBelow =
      this.objectiveText.width > textW || 6 + turnH + 1 + this.objectiveText.height > TOP_H;
    if (!this.objectiveBelow) return TOP_H;
    this.objectiveText.setWordWrapWidth(w - 16);
    return Math.max(TOP_H, 6 + turnH + 4) + this.objectiveText.height + 4;
  }

  private placeHeader(): void {
    this.turnText.setText(this.turnLine());
    if (textScale() <= 1) fitLine(this.turnText, this.turnLine(), this.textW);
    this.objectiveText.setText(this.objectiveLine());
    const under = this.turnText.y + this.turnText.height;
    if (this.objectiveBelow) this.objectiveText.setPosition(8, Math.max(TOP_H - 4, under + 3));
    else this.objectiveText.setPosition(this.turnText.x, under + 1);
  }

  /** The unit card with large text: four rows, their words flowing left to right beside the Next button. */
  private largePanelH(): number {
    const row = Math.ceil(textPx(12) * 1.35);
    return Math.ceil(textPx(16) * 1.35) + row * 4 + 8;
  }

  /** Where the unit card's rows stand: the designed places, or one under another with large text. */
  private panelRows(): { hp: number; shield: number; ap: number; flags: number } {
    const { y } = this.panelRect;
    if (this.compact) {
      const row = Math.ceil(textPx(12) * 1.35);
      const hp = y + 3 + Math.ceil(textPx(16) * 1.35);
      return { hp, shield: hp, ap: hp + row, flags: hp + row * 2 };
    }
    if (textScale() <= 1) return { hp: y + 24, shield: y + 42, ap: y + 6, flags: y + 42 };
    const row = Math.ceil(textPx(12) * 1.35);
    const hp = y + 3 + Math.ceil(textPx(16) * 1.35);
    return { hp, shield: hp + row, ap: hp + row * 2, flags: hp + row * 3 };
  }

  private detailAnchor = { x: 8, bottom: 300, w: 300 };
  private panelRect: Rect = { x: 0, y: 0, w: 100, h: 60 };

  private placePanel(x: number, y: number, w: number, h: number): void {
    this.panelRect = { x, y, w, h };
    this.panelBg.setPosition(x, y).setSize(w, h);
    this.nextBtn.setPosition(x + w - 60 - 6, y + (h - 50) / 2).resize(60, 50);
    const colW = Math.min(w - 60 - 12, 440);
    const split = Math.max(150, colW * 0.5);
    this.nameText.setPosition(x + 8, y + 5);
    this.hpText.setPosition(x + 8, y + 24);
    this.shieldText.setPosition(x + 8, y + 42);
    if (textScale() > 1 || this.compact) return; // large text: `flowPanel` places the words when it knows them
    const c2 = x + split + 24;
    this.apLabel.setPosition(c2, y + 6);
    this.statText.setPosition(c2, y + 24);
    this.flagText.setPosition(c2, y + 42).setWordWrapWidth(Math.max(80, w - (c2 - x) - 70));
  }

  private placeActionRow(x: number, y: number, w: number): void {
    this.endBtn.resize(w, 56).setPosition(x, y);
    const cancelW = Math.min(110, w * 0.36);
    this.cancelBtn.resize(cancelW, 56).setPosition(x, y);
    this.confirmBtn.resize(w - cancelW - 6, 56).setPosition(x + cancelW + 6, y);
  }

  // ---------------------------------------------------------------- update

  update(m: HudModel): void {
    // the words follow the hand: a finger after a mouse, or the other way round
    this.endBtn.setSub(this.endSub());
    // a preview (what a move or a shot would do) is read out, and so is who is now chosen
    if (m.hasPending && m.detail && m.detail !== this.model?.detail) announce(m.detail);
    const chosen = m.unitIsSelected ? m.unit : null;
    if (chosen && chosen.id !== this.chosenId) {
      this.chosenId = chosen.id;
      announce(
        t('ui.access.chosen', {
          name: chosen.callsign ?? t(chosen.nameKey),
          hp: chosen.hp,
          max: chosen.maxHp,
          ap: chosen.ap,
        }),
      );
    }
    this.model = m;
    const slots = this.barOn ? (m.bar ?? []) : [];
    const flagRow = !!m.unit && unitFlags(m.unit).length > 0;
    if (flagRow !== this.flagRow) {
      this.flagRow = flagRow;
      if (this.compact) return this.layout(this.w, this.h) as never;
    }
    this.bar.update(slots, m.busy || m.phase !== 'player');
    // a header that grew or shrank moves the board and the camera buttons with it
    if (this.topBarHeight(this.w) !== this.topH) return this.layout(this.w, this.h) as never;
    this.placeHeader();
    // a line that came, went or grew moves the board too
    if (this.noteStrip(this.w) !== this.noteH) return this.layout(this.w, this.h) as never;
    this.landmarkText.setText(m.landmark ?? '');
    this.speedBtn.setLabel(`battle.hud.speed_${m.speed}`);
    this.zoomBtn.setLabel(`battle.hud.zoom_${m.zoom}`);
    this.mapBtn
      .setLabel(m.mapShown ? 'battle.hud.map_hide' : 'battle.hud.map_show')
      .setOn(m.mapShown);
    this.logBtn.setOn(m.logOpen);
    this.logOpen = m.logOpen;
    this.applyLogVisibility();
    this.speedBtn.setOn(m.speed !== 'x1');

    // Unit panel
    const u = m.unit;
    this.panelGfx.clear();
    const { x, y } = this.panelRect;
    if (!u) {
      this.nameText.setText(t('battle.hint.select_short'));
      for (const tx of [this.hpText, this.shieldText, this.statText, this.flagText, this.apLabel])
        tx.setText('');
    } else {
      const soldier = u.team === 'player';
      this.nameText.setText(
        soldier
          ? t('battle.hud.unit_soldier', { name: u.callsign ?? '', class: t(u.nameKey) })
          : t('battle.hud.unit_enemy', { name: t(u.nameKey) }),
      );
      // Ellipsize: the name must not run into the AP label's column (390 px wide screens).
      const large = textScale() > 1 || this.compact;
      const rows = this.panelRows();
      const maxW = large ? this.panelRect.w - 60 - 24 : this.apLabel.x - this.nameText.x - 8;
      let label = this.nameText.text;
      while (maxW > 0 && this.nameText.width > maxW && label.length > 1) {
        label = label.slice(0, -1);
        this.nameText.setText(label.trimEnd() + ELLIPSIS);
      }
      this.hpText
        .setText(t('battle.hud.hp', { hp: u.hp, max: u.maxHp }))
        .setPosition(x + 8 + 96, rows.hp);
      const frac = u.maxHp > 0 ? u.hp / u.maxHp : 0;
      const col =
        frac > 0.6 ? UNIT_COLORS.hpGood : frac > 0.3 ? UNIT_COLORS.hpMid : UNIT_COLORS.hpLow;
      // Segmented HP pips (one per hit point, grouped when there are many): filled vs. empty outline.
      const pips = Math.min(Math.max(1, u.maxHp), 16);
      const gap = 2;
      const pw = (90 - gap * (pips - 1)) / pips;
      const lit = frac > 0 ? Math.max(1, Math.ceil(frac * pips)) : 0;
      for (let i = 0; i < pips; i++) {
        const px = x + 8 + i * (pw + gap);
        if (i < lit) this.panelGfx.fillStyle(col, 1).fillRect(px, rows.hp + 3, pw, 8);
        else this.panelGfx.fillStyle(0x2a323a, 1).fillRect(px, rows.hp + 3, pw, 8);
      }
      if (u.maxShield > 0 && !this.compact) {
        this.panelGfx.fillStyle(0x2a323a, 1).fillRect(x + 8, rows.shield + 2, 90, 8);
        this.panelGfx
          .fillStyle(UNIT_COLORS.teal, 1)
          .fillRect(
            x + 8,
            rows.shield + 2,
            90 * Phaser.Math.Clamp(u.shield / u.maxShield, 0, 1),
            8,
          );
        this.shieldText
          .setText(t('battle.hud.shield', { n: u.shield, max: u.maxShield }))
          .setPosition(x + 8 + 96, rows.shield);
      } else
        this.shieldText
          .setText(u.armor > 0 ? t('battle.hud.armor', { n: u.armor }) : '')
          .setPosition(x + 8, rows.shield);
      // AP pips: filled = left, hollow = spent.
      const c2 = large ? x + 8 : this.apLabel.x;
      if (!large) this.statText.setScale(1);
      if (large) this.apLabel.setPosition(c2, rows.ap);
      this.apLabel.setText(soldier ? t('battle.hud.ap') : '');
      if (soldier) {
        for (let i = 0; i < 2; i++) {
          const cx = c2 + this.apLabel.width + 14 + i * 20;
          const cy = large ? rows.ap + this.apLabel.height / 2 : y + 14;
          if (i < u.ap) this.panelGfx.fillStyle(COLORS.amber, 1).fillCircle(cx, cy, 7);
          else this.panelGfx.lineStyle(2, COLORS.amber, 1).strokeCircle(cx, cy, 7);
        }
      }
      const ammo =
        u.ammo === null
          ? t('battle.hud.ammo_unlimited')
          : t('battle.hud.ammo', { cur: u.ammo, max: u.maxAmmo ?? u.ammo });
      this.statText.setText(
        soldier && u.medkits > 0 ? `${ammo}  ${t('battle.hud.medkits', { n: u.medkits })}` : ammo,
      );
      const flags = unitFlags(u);
      this.flagText.setText(flags.join(' · '));
      if (this.compact) this.flowFolded(u, soldier);
      else if (large) {
        // ammo beside the action points, the states on the row under them
        this.statText.setPosition(soldier ? x + 8 + this.apLabel.width + 54 : x + 8, rows.ap);
        fitText(this.statText, this.panelRect.w - 72 - (this.statText.x - x));
        this.flagText.setPosition(x + 8, rows.flags).setWordWrapWidth(this.panelRect.w - 16);
      }
    }
    this.nextBtn.setVisible(true).setEnabled(!m.busy && m.phase === 'player');

    // Abilities
    const showAbilities = m.options !== null;
    for (const [type, btn] of this.abilityBtns) {
      const idx = this.order.indexOf(type as ActionType as (typeof this.order)[number]);
      if (idx < 0) {
        btn.setVisible(false).setEnabled(false);
        continue;
      }
      const opt = m.options?.find((o) => o.type === type);
      const hot = this.touch ? '' : `[${(idx + 1) % 10}] `;
      const cost = opt ? t('battle.hud.ap_cost', { n: opt.apCost }) : '';
      btn.setSub(`${hot}${cost}`.trim());
      btn.setEnabled(!!opt && opt.available && !m.busy && m.phase === 'player');
      btn.setOn(m.activeAction === type);
      if (!showAbilities) btn.setEnabled(false);
    }

    // Action row: End turn, or Cancel + Confirm while something is pending.
    this.endBtn.setVisible(!m.hasPending);
    this.endBtn.setEnabled(!m.busy && m.phase === 'player');
    if (!this.canEndTurn()) this.disarmEndTurn();
    this.confirmBtn.setVisible(m.hasPending);
    this.cancelBtn.setVisible(m.hasPending);
    this.confirmBtn.setEnabled(!m.busy);
    if (this.compact) {
      this.placeFoldRow();
      const active = m.activeAction && this.abilityBtns.has(m.activeAction);
      this.actionsBtn.setSub(active ? t(`battle.action.${m.activeAction}`) : '');
      this.actionsBtn.setEnabled(showAbilities && !m.busy && m.phase === 'player');
      if (!showAbilities || m.busy) this.actionsOpen = false;
    }

    // Detail card (hints, previews)
    // large text on a short screen: the standing how-to-move hint would cover the board and the camera buttons
    const standing =
      (this.compact || (textScale() > 1 && this.h < 700)) &&
      m.detail === gesture('battle.hint.move');
    if (m.detail && !standing) {
      this.detailText.setText(m.detail).setWordWrapWidth(this.detailAnchor.w - 16);
      // a long hint in large text must not climb over the header
      const room = this.detailAnchor.bottom - this.topH - 14;
      for (let size = textPx(13); size >= 13; size--) {
        this.detailText.setFontSize(size);
        if (this.detailText.height <= room) break;
      }
      const hh = this.detailText.height + 12;
      this.detailBg
        .setVisible(true)
        .setSize(this.detailAnchor.w, hh)
        .setPosition(this.detailAnchor.x, this.detailAnchor.bottom - hh);
      this.detailText
        .setVisible(true)
        .setPosition(this.detailAnchor.x + 8, this.detailAnchor.bottom - hh + 6);
    } else {
      this.detailBg.setVisible(false);
      this.detailText.setVisible(false);
    }
    this.applyFold();
  }

  /** The soldier's card when folded: the name, the health and armour, then action points and ammo, then states. */
  private flowFolded(u: BattleUnit, soldier: boolean): void {
    const { x, y, w } = this.panelRect;
    const row = Math.ceil(textPx(12) * 1.35);
    const hp = y + 3 + Math.ceil(textPx(16) * 1.35);
    this.shieldText.setText(
      u.maxShield > 0
        ? t('battle.hud.shield', { n: u.shield, max: u.maxShield })
        : u.armor > 0
          ? t('battle.hud.armor', { n: u.armor })
          : '',
    );
    this.shieldText.setPosition(this.hpText.x + this.hpText.width + 10, hp);
    fitText(this.shieldText, x + w - 72 - this.shieldText.x);
    this.apLabel.setPosition(x + 8, hp + row);
    this.statText.setPosition(soldier ? x + 8 + this.apLabel.width + 54 : x + 8, hp + row);
    fitText(this.statText, x + w - 72 - this.statText.x);
    this.flagText.setPosition(x + 8, hp + row * 2).setWordWrapWidth(null);
    fitText(this.flagText, w - 80);
  }

  /** Frame update: drives the End Turn hold fill. */
  tick(nowMs: number): void {
    const { progress, end } = this.endTurn.tick(nowMs);
    this.endBtn.setProgress(progress);
    if (end) {
      this.showArmed();
      this.cb.onEndTurn();
    }
  }

  private canEndTurn(): boolean {
    const m = this.model;
    return !m || (!m.busy && m.phase === 'player' && !m.hasPending);
  }

  holdStart(): void {
    if (this.canEndTurn()) this.endTurn.press(this.scene.time.now);
  }

  holdCancel(): void {
    this.endTurn.release();
    this.endBtn.setProgress(0);
  }

  /** A tap (or a short press of Space): the first arms Confirm, the second ends the turn. */
  tapEndTurn(): void {
    if (!this.canEndTurn()) return;
    const end = this.endTurn.tap();
    this.showArmed();
    if (end) this.cb.onEndTurn();
  }

  /** Something else was done: an armed Confirm goes back to End Turn. */
  disarmEndTurn(): void {
    if (!this.endTurn.armed) return;
    this.endTurn.disarm();
    this.showArmed();
  }

  /** Under End turn: the gesture, and the key where the device has one. */
  private holdHint(): string {
    return gesture(this.touch ? 'battle.hud.hold_hint' : 'battle.hud.hold_hint_key');
  }

  private endSub(): string {
    return this.endTurn.armed ? gesture('battle.hud.confirm_hint') : this.holdHint();
  }

  private showArmed(): void {
    const armed = this.endTurn.armed;
    if (armed) announce(t('ui.access.end_armed'));
    this.endBtn.setLabel(armed ? 'battle.hud.end_turn_confirm' : 'battle.hud.end_turn');
    this.endBtn.setSub(this.endSub());
  }

  // ---------------------------------------------------------------- log / toast / banner / result

  setLog(lines: string[]): void {
    this.logLines = lines;
    this.logScroll = 0;
    this.renderLog();
  }

  appendLog(line: string): void {
    this.logLines.push(line);
    if (this.logLines.length > 300) this.logLines.shift();
    if (this.logScroll > 0) this.logScroll++;
    this.renderLog();
  }

  scrollLog(delta: number): void {
    this.logScroll = Phaser.Math.Clamp(
      this.logScroll + delta,
      0,
      Math.max(0, this.logLines.length - 1),
    );
    this.renderLog();
  }

  private logTap: TapScroll | null = null;

  /** The tap path for the drag that scrolls the log (M4h): to older lines, then back to the newest. */
  private placeLogTap(): void {
    this.logTap ??= new TapScroll(this.scene, this.logBg.depth + 5, (v) => {
      this.logScroll = Math.round(v);
      this.renderLog();
    });
    const bg = this.logBg;
    const page = Math.max(1, Math.floor((bg.height - 30) / LOG_LINE_H) - 1);
    const max = Math.max(0, this.logLines.length - page - 1);
    const area = { x: bg.x, y: bg.y, w: bg.width, h: bg.height };
    this.logTap.place(this.logOpen ? area : null, this.logScroll, max, page);
  }

  private renderLog(): void {
    this.logTitle.setText(t('battle.hud.log_title'));
    this.placeLogTap();
    if (!this.logOpen) return;
    const innerH = this.logBg.height - 30;
    const end = this.logLines.length - this.logScroll;
    let start = Math.max(0, end - Math.floor(innerH / LOG_LINE_H) - 2);
    this.logText.setText(this.logLines.slice(start, end).join('\n'));
    while (this.logText.height > innerH && start < end - 1) {
      start++;
      this.logText.setText(this.logLines.slice(start, end).join('\n'));
    }
  }

  private applyLogVisibility(): void {
    for (const o of [this.logBg, this.logTitle, this.logText]) o.setVisible(this.logOpen);
    if (this.logOpen) this.renderLog();
    else this.logTap?.hide();
  }

  toast(text: string, ms = 2400): void {
    announce(text);
    this.toastText.setText(text).setVisible(true).setAlpha(1);
    this.toastTimer?.remove();
    this.toastTimer = this.scene.time.delayedCall(ms, () => this.toastText.setVisible(false));
  }

  banner(text: string, reduceMotion: boolean): void {
    announce(text, 'assertive');
    // long lines wrap inside the screen instead of running off both edges
    this.bannerText.setText(text).setVisible(true).setAlpha(1);
    this.scene.tweens.killTweensOf(this.bannerText);
    motionTween(this.scene, {
      targets: this.bannerText,
      alpha: 0,
      delay: reduceMotion ? 600 : 500,
      duration: reduceMotion ? 1 : 700,
      onComplete: () => this.bannerText.setVisible(false),
    });
  }

  showResult(r: { outcome: 'victory' | 'defeat' | 'aborted'; stats: string } | null): void {
    const on = r !== null;
    for (const o of [
      this.resultBg,
      this.resultPanel,
      this.resultTitle,
      this.resultStats,
      this.againBtn,
      this.resultBackBtn,
    ])
      o.setVisible(on);
    if (r) {
      this.resultTitle.setText(t(`battle.result.${r.outcome}`));
      this.resultStats.setText(r.stats);
    }
  }

  /** True when a result panel covers the screen. */
  get resultShown(): boolean {
    return this.resultBg.visible;
  }

  /** Minimum tap size sanity (used by tests / debug). */
  get minTap(): number {
    return MIN_TAP;
  }

  get size(): { w: number; h: number } {
    return { w: this.w, h: this.h };
  }

  /** Button centers for automation. */
  debugRects(): Record<string, Rect> {
    const rect = (b: HudButton): Rect => ({ x: b.x, y: b.y, w: b.width, h: b.height });
    const out: Record<string, Rect> = {
      back: rect(this.backBtn),
      log: rect(this.logBtn),
      speed: rect(this.speedBtn),
      rotate: rect(this.rotateBtn),
      zoom: rect(this.zoomBtn),
      map: rect(this.mapBtn),
      next: rect(this.nextBtn),
      actions: rect(this.actionsBtn),
      view: rect(this.viewBtn),
      notes: rect(this.notesBtn),
      endTurn: rect(this.endBtn),
      confirm: rect(this.confirmBtn),
      cancel: rect(this.cancelBtn),
      again: rect(this.againBtn),
      resultBack: rect(this.resultBackBtn),
    };
    for (const [k, b] of this.abilityBtns) out[k] = rect(b);
    const br = this.bar.rect();
    if (this.barOn && br.w > 0) out.bar = br;
    const line = this.landmarkRect();
    if (line) out.landmark = line;
    return out;
  }

  /** Centre of ability slot `i` (dev hook). */
  barPoint(i: number): { x: number; y: number } | null {
    return this.bar.point(i);
  }
}
