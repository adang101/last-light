/**
 * The prologue's screens in the colony (M4j): the full-screen captions and cards (Steadfast and its fall), the rooms
 * trial's step-by-step guide, the plot strip over the cutaway with its card row, and the choice of the room to hold
 * when the three lances fall. What each says comes from the pure `prologueModel`; this file only draws it and sends
 * the commands it names (`engage`, `playLiveFire`, `beginPrologue`) through the host. The strip and the guide reserve
 * room under the top bar (`reserve()`): the scene lays the cutaway out in what is left.
 */
import { ensureStoryArt, releaseStoryArt } from '../story/artSource';
import Phaser from 'phaser';
import { t } from '../../i18n';
import type { ColonyAction, ColonyErrorKey, ColonyState } from '../../shared/colony';
import { engagementView, reactorOnline } from '../../shared/engagement';
import type { EngagementView } from '../../shared/engagement';
import { SCRIPTS } from '../../data/engagement/scripts';
import { HUD_DEPTH } from '../colony/ColonyHud';
import type { Rect } from '../colony/layout';
import { HoloRect } from '../ui/holo';
import type { HoloVariant } from '../ui/holo';
import { Button } from '../ui/Button';
import { pageBlocks } from '../ui/fit';
import { DPR, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx, textScale } from '../ui/theme';
import { prologueKeys } from '../pixel/prologue';
import { CAST_COLOR, PORTRAIT, storyKeys } from '../story/art';
import { speakerName } from '../story/storyModel';
import { ensureEngagementIcon, ensurePrologueTexture } from './prologueArt';
import {
  cardRow,
  contactAt,
  hasStrip,
  lastModel,
  prologueCard,
  prologuePhase,
  roomsGuide,
  stripHeadline,
  stripLayout,
  validTarget,
  STRIP_H,
} from './prologueModel';
import type {
  CardCommand,
  CardRowEntry,
  PrologueCardModel,
  ProloguePhase,
  StripLayout,
} from './prologueModel';
import { loopFrame, motionTween, wave } from '../motion';
import { isModal, mute, objectRect, speaks, spokenText } from '../access/model';

export interface PrologueHost {
  readonly state: ColonyState;
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  /** The y under the top bar where the prologue's bands start. */
  top(): number;
  /** Screen rectangle of a room (CSS px), or null when it is out of the picture. */
  roomRect(roomId: string): Rect | null;
  /** Screen rectangle of the Build button, or null while it is not showing. */
  buildRect(): Rect | null;
  /** Bring a room into view (the cutaway scrolls to it). */
  focusRoom(roomId: string): void;
  /** Hand-play the live-fire range: leaves the colony for the battle scene. */
  startRange(): void;
  /** The bands changed height: lay the colony out again. */
  changed(): void;
  /** Something else covers the screen (a battle is starting). */
  busy(): boolean;
  /** Any other sheet is open over the colony (the guide folds away so it never hides a live button). */
  sheetOpen(): boolean;
}

const CARD_DEPTH = HUD_DEPTH + 40;
const BAND_DEPTH = HUD_DEPTH + 3;
const EDGE = 8;
/** Heights of the strip's parts (CSS px). */
const TITLE_H = 22;
const HEADER_H = 26;
const CARD_H = 76;
const GAP = 6;
/** Pips are 8 art px, shown at 12 CSS px. */
const PIP = 12;
/** Frames of the strip's animation per second. */
const FRAME_MS = 420;

type Obj = Phaser.GameObjects.GameObject;

export class PrologueUi {
  private readonly dismissed = new Set<string>();
  private card: PrologueCardModel | null = null;
  private cardObjs: Obj[] = [];
  private bandObjs: Obj[] = [];
  private fxObjs: Obj[] = [];
  private readonly marks: Phaser.GameObjects.Graphics;
  private sig = '';
  private cardSig = '';
  private reserveNow = 0;
  private target: number | null = null;
  private layout: StripLayout | null = null;
  private scale = 1;
  private stripRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  private focused = '';
  /** Where each tappable thing is (screen centres), for the dev hook and tests. */
  private points = new Map<string, { x: number; y: number }>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: PrologueHost,
  ) {
    this.marks = scene.add.graphics().setDepth(BAND_DEPTH + 1);
  }

  // --- state ---------------------------------------------------------------------------------------------------
  get cardOpen(): boolean {
    return this.card !== null;
  }

  /** Px the bands take under the top bar. */
  reserve(): number {
    return this.reserveNow;
  }

  phase(): ProloguePhase {
    return prologuePhase(this.host.state);
  }

  /** What is on screen (dev hook and tests). */
  debug(): {
    phase: ProloguePhase;
    card: string | null;
    reserve: number;
    target: number | null;
    buttons: string[];
    points: Record<string, { x: number; y: number }>;
  } {
    return {
      phase: this.phase(),
      card: this.card?.id ?? null,
      reserve: this.reserveNow,
      target: this.target,
      buttons: this.card?.buttons.map((b) => b.id) ?? [],
      points: Object.fromEntries(this.points),
    };
  }

  /** Run a card button as a tap would (dev hook and tests). */
  tapCard(id: string): boolean {
    const b = this.card?.buttons.find((x) => x.id === id);
    if (!b || !this.card) return false;
    this.runCard(this.card, b.command);
    return true;
  }

  /** Esc closes nothing here: the prologue's cards are the way forward. */
  escape(): boolean {
    return false;
  }

  // --- per frame -----------------------------------------------------------------------------------------------
  update(time: number): void {
    const s = this.host.state;
    const phase = prologuePhase(s);
    const { w, h } = viewSize(this.scene);
    const model = this.host.busy() ? null : prologueCard(s, this.dismissed);
    const frame = loopFrame(time, FRAME_MS, 2);
    const sig = [
      phase,
      model?.id ?? '',
      w,
      h,
      this.host.top(),
      this.host.sheetOpen() ? 1 : 0,
      hasStrip(phase) ? this.stripSig(frame) : this.guideSig(),
    ].join('|');
    if (sig !== this.sig) {
      this.sig = sig;
      this.rebuild(model, frame);
    }
    this.drawMarks(time);
  }

  relayout(): void {
    this.sig = '';
  }

  private guideSig(): string {
    const g = roomsGuide(this.host.state);
    return g ? `${g.stage}|${g.progress}` : '';
  }

  private stripSig(frame: number): string {
    const v = engagementView(this.host.state);
    if (!v) return '';
    return [
      v.id,
      v.exchange,
      v.charge,
      v.brace ? 1 : 0,
      v.launched ? 1 : 0,
      v.wing,
      v.spool,
      v.last ? 1 : 0,
      v.contacts.map((c) => c.hull).join(','),
      v.intent.join(','),
      this.target ?? '',
      frame,
    ].join('.');
  }

  // --- drawing -------------------------------------------------------------------------------------------------
  private rebuild(model: PrologueCardModel | null, frame: number): void {
    const prevReserve = this.reserveNow;
    this.clearBand();
    this.points = new Map([...this.points].filter(([k]) => k.startsWith('card:')));
    const { w, h } = viewSize(this.scene);
    const cardSig = model ? `${model.id}|${w}|${h}` : '';
    if (cardSig !== this.cardSig) {
      this.clearCardObjs();
      this.cardSig = cardSig;
      this.cardFrom = 0;
      if (model) this.drawCard(model);
    }
    this.card = model;
    const phase = this.phase();
    let reserve = 0;
    if (phase === 'rooms') reserve = this.drawGuide();
    else if (hasStrip(phase)) reserve = this.drawStrip(frame);
    this.reserveNow = reserve;
    if (reserve > 0 && phase !== 'rooms') {
      // solid under the band so the colony's world never shows through the strip and the cards
      this.add(
        this.bandObjs,
        this.scene.add
          .rectangle(0, this.host.top(), w, reserve, 0x05080d, 1)
          .setOrigin(0, 0)
          .setScrollFactor(0)
          .setDepth(BAND_DEPTH - 1),
      );
    }
    if (reserve !== prevReserve) this.host.changed();
  }

  private clearBand(): void {
    for (const o of this.bandObjs) o.destroy();
    this.bandObjs = [];
  }

  private add<T extends Obj>(list: Obj[], o: T): T {
    list.push(o);
    return o;
  }

  private text(
    list: Obj[],
    x: number,
    y: number,
    str: string,
    size: number,
    color: string,
    width: number,
    depth: number,
    font = FONT_MONO,
    bold = false,
  ): Phaser.GameObjects.Text {
    return this.add(
      list,
      this.scene.add
        .text(x, y, str, {
          fontFamily: font,
          fontSize: fontPx(size),
          ...(bold ? { fontStyle: 'bold' } : {}),
          color,
          wordWrap: { width },
        })
        .setResolution(DPR)
        .setDepth(depth),
    );
  }

  private panel(list: Obj[], r: Rect, variant: HoloVariant, depth: number): HoloRect {
    return this.add(
      list,
      new HoloRect(this.scene, variant).setSize(r.w, r.h).setPosition(r.x, r.y).setDepth(depth),
    );
  }

  /** An icon or art image from a texture key, shown whole-pixel scaled. */
  private image(
    list: Obj[],
    key: string,
    x: number,
    y: number,
    w: number,
    h: number,
    depth: number,
  ): Phaser.GameObjects.Image {
    return this.add(
      list,
      this.scene.add.image(x, y, key).setOrigin(0, 0).setDisplaySize(w, h).setDepth(depth),
    );
  }

  private icon(
    list: Obj[],
    id: string,
    x: number,
    y: number,
    size: number | null,
    depth: number,
  ): Phaser.GameObjects.Image | null {
    const ic = ensureEngagementIcon(this.scene, id, DPR);
    if (!ic) return null;
    const px = size ?? ic.size;
    return this.image(list, ic.key, x, y, px, px, depth);
  }

  // --- the full-screen cards -----------------------------------------------------------------------------------
  private drawCard(card: PrologueCardModel): void {
    this.clearCardObjs();
    const scene = this.scene;
    const list = this.cardObjs;
    const { w, h } = viewSize(scene);
    const veil = this.add(
      list,
      scene.add
        .rectangle(0, 0, w, h, 0x05070b, 1)
        .setOrigin(0, 0)
        .setDepth(CARD_DEPTH)
        .setInteractive(),
    );
    veil.setScrollFactor(0);
    isModal(mute(veil));
    const col = Math.min(w - 24, 420);
    const left = (w - col) / 2;
    // the art: a Steadfast backdrop at its stage, or a chapter card
    const key =
      card.art.kind === 'steadfast' ? prologueKeys.steadfast(card.art.stage) : card.art.key;
    let y = 0;
    if (this.cardArt !== key) this.dropCardArt();
    if (card.art.kind === 'steadfast') ensurePrologueTexture(scene, key);
    else {
      ensureStoryArt(scene, key, DPR);
      this.cardArt = key;
    }
    if (scene.textures.exists(key)) {
      const src = scene.textures.get(key).getSourceImage();
      const sw = src.width;
      const sh = src.height;
      // large text: a smaller picture leaves the words their room
      const k = Math.min(w / sw, (h * (textScale() > 1 ? 0.3 : 0.44)) / sh);
      const aw = Math.round(sw * k);
      const ah = Math.round(sh * k);
      this.image(list, key, (w - aw) / 2, 0, aw, ah, CARD_DEPTH + 1);
      y = ah + 12;
    }
    y = Math.max(y, 24);
    const kicker = this.text(list, left, y, card.kicker, 12, COLORS.textDim, col, CARD_DEPTH + 2);
    y += Math.max(18, kicker.height + 3);
    const title = this.text(
      list,
      left,
      y,
      card.title,
      24,
      COLORS.text,
      col,
      CARD_DEPTH + 2,
      FONT_DISPLAY,
    );
    y += Math.max(34, title.height + 6);
    // who speaks, with their small portrait beside the lines
    const pw = 64;
    const ph = (pw * PORTRAIT.h) / PORTRAIT.w;
    this.image(
      list,
      storyKeys.portrait(card.speaker, 'neutral'),
      left,
      y + 2,
      pw,
      ph,
      CARD_DEPTH + 1,
    );
    const tx = left + pw + 10;
    const tw = col - pw - 10;
    const name = this.text(
      list,
      tx,
      y,
      speakerName(card.speaker),
      12,
      `#${CAST_COLOR[card.speaker].toString(16).padStart(6, '0')}`,
      tw,
      CARD_DEPTH + 2,
    );
    let ty = y + name.height + 4;
    // large text: the lines that do not fit above the buttons wait on the next page
    const floor = textScale() > 1 ? h - 90 : Infinity;
    let shown = 0;
    const blocks = pageBlocks(card.lines);
    for (const line of blocks.slice(this.cardFrom)) {
      const o = this.text(list, tx, ty, line, 13, COLORS.text, tw, CARD_DEPTH + 2);
      if (shown > 0 && ty + o.height > floor) {
        o.destroy();
        break;
      }
      ty += o.height + 6;
      shown++;
    }
    const next = this.cardFrom + shown;
    if (next < blocks.length) {
      const more = this.add(
        list,
        new Button(scene, w / 2, h - 40, {
          labelKey: 'ui.access.more_words',
          fontSize: 15,
          minWidth: 160,
          primary: true,
          onClick: () => {
            this.cardFrom = next;
            this.drawCard(card);
          },
        }).setDepth(CARD_DEPTH + 3),
      );
      more.setScrollFactor(0);
      return;
    }
    y = Math.max(ty, y + ph) + 14;
    // buttons: one primary, others beside it (with large text, each on its own line)
    const stacked = textScale() > 1 && card.buttons.length > 1;
    const n = stacked ? 1 : card.buttons.length;
    const bw = stacked ? col : Math.min(150, (col - (n - 1) * 8) / n);
    const total = n * bw + (n - 1) * 8;
    const step = textScale() > 1 ? 62 : 0;
    const under = stacked ? (card.buttons.length - 1) * step : 0;
    const by0 = Math.min(h - 34 - under, y + (step ? 30 : 22));
    card.buttons.forEach((b, i) => {
      const bx = (w - total) / 2 + bw / 2 + (stacked ? 0 : i * (bw + 8));
      const by = by0 + (stacked ? i * step : 0);
      this.points.set(`card:${b.id}`, { x: bx, y: by });
      const btn = this.add(
        list,
        new Button(scene, bx, by, {
          labelKey: b.labelKey,
          fontSize: 15,
          width: bw,
          primary: b.primary ?? false,
          onClick: () => this.runCard(card, b.command),
        }).setDepth(CARD_DEPTH + 3),
      );
      btn.setScrollFactor(0);
    });
  }

  /** The story card illustration that is in memory. */
  private cardArt: string | null = null;

  private dropCardArt(): void {
    if (this.cardArt) releaseStoryArt(this.scene, this.cardArt);
    this.cardArt = null;
  }

  /** The first of the card's lines on its page. */
  private cardFrom = 0;

  private clearCardObjs(): void {
    for (const k of [...this.points.keys()]) if (k.startsWith('card:')) this.points.delete(k);
    for (const o of this.cardObjs) o.destroy();
    this.cardObjs = [];
  }

  private runCard(card: PrologueCardModel, c: CardCommand): void {
    if (c.kind === 'dispatch') {
      const err = this.host.dispatch(c.action);
      if (err) return;
    } else if (c.kind === 'range') {
      this.host.startRange();
    } else {
      this.dismissed.add(card.id);
    }
    this.clearCardObjs();
    this.dropCardArt();
    this.card = null;
    this.cardSig = '';
    this.sig = '';
  }

  // --- the rooms trial's guide ---------------------------------------------------------------------------------
  private drawGuide(): number {
    const g = roomsGuide(this.host.state);
    if (!g) return 0;
    const { w } = viewSize(this.scene);
    const list = this.bandObjs;
    const top = this.host.top() + 4;
    const inner = w - 2 * EDGE - 20;
    const folded = this.host.sheetOpen();
    const y0 = top;
    const hold = this.panel(list, { x: EDGE, y: y0, w: w - 2 * EDGE, h: 10 }, 'alert', BAND_DEPTH);
    let y = y0 + 6;
    const heading = this.text(
      list,
      EDGE + 12,
      y,
      g.title,
      10,
      COLORS.textDim,
      inner,
      BAND_DEPTH + 1,
    );
    let below = heading.height + 1;
    if (g.progress) {
      const count = this.text(
        list,
        w - EDGE - 12,
        y - 1,
        g.progress,
        11,
        COLORS.amberCss,
        200,
        BAND_DEPTH + 1,
      ).setOrigin(1, 0);
      // large text: on its own line when the two do not fit side by side
      if (heading.width + count.width + 8 > inner) {
        count.setY(y + below);
        below += count.height;
      }
    }
    y += Math.max(14, below);
    const goal = this.text(
      list,
      EDGE + 12,
      y,
      g.goal,
      folded ? 16 : 19,
      COLORS.text,
      inner,
      BAND_DEPTH + 1,
      FONT_DISPLAY,
      true,
    );
    y += goal.height + 2;
    if (!folded) {
      const hint = this.text(list, EDGE + 12, y, g.hint, 12, COLORS.textDim, inner, BAND_DEPTH + 1);
      y += hint.height + 4;
      if (g.action) {
        const act = g.action;
        this.points.set('guide:action', { x: w - EDGE - 12 - 70, y: y + 17 });
        const b = this.add(
          list,
          new Button(this.scene, w - EDGE - 12 - 70, y + 17, {
            labelKey: act.labelKey,
            fontSize: 13,
            minHeight: 34,
            padX: 14,
            primary: true,
            onClick: () => this.host.dispatch(act.action),
          }).setDepth(BAND_DEPTH + 2),
        );
        // a button taller or wider than designed (large text) moves to stay whole
        b.setPosition(Math.min(b.x, w - EDGE - 12 - b.width / 2), y + Math.max(17, b.height / 2));
        this.points.set('guide:action', { x: b.x, y: b.y });
        y += Math.max(38, b.height + 4);
      }
    }
    const height = Math.round(y + 6 - y0);
    hold.setSize(w - 2 * EDGE, height);
    this.focusTarget(g.target);
    return height + 8;
  }

  /** Scroll the cutaway to the room a step points at, once per target. */
  private focusTarget(target: { kind: string; roomId?: string }): void {
    const id = target.kind === 'room' ? (target.roomId ?? '') : '';
    if (id === this.focused) return;
    this.focused = id;
    if (id) this.host.focusRoom(id);
  }

  // --- the plot strip ------------------------------------------------------------------------------------------
  private stripScale(w: number): number {
    return Math.max(1, Math.min(3, Math.floor(w / 390)));
  }

  private drawStrip(frame: number): number {
    const s = this.host.state;
    const v = engagementView(s);
    if (!v) return 0;
    const { w } = viewSize(this.scene);
    const list = this.bandObjs;
    const scale = this.stripScale(w);
    this.scale = scale;
    const top = this.host.top();
    const head = stripHeadline(s, v);
    // title row
    let y = top + 2;
    const back = this.panel(list, { x: 0, y: top, w, h: 10 }, 'bar', BAND_DEPTH);
    const titleText = this.text(
      list,
      EDGE,
      y + 2,
      head.title,
      14,
      COLORS.text,
      w,
      BAND_DEPTH + 1,
      FONT_DISPLAY,
      true,
    );
    const right = [head.counter, head.tracker].filter(Boolean).join(' \u00b7 ');
    const count = this.text(list, w - EDGE, y + 4, right, 11, COLORS.textDim, w, BAND_DEPTH + 1);
    count.setOrigin(1, 0);
    // large text: the count takes its own line when the two do not fit side by side
    const wraps = titleText.width + count.width + 3 * EDGE > w;
    if (wraps) count.setY(y + 2 + titleText.height);
    y += Math.max(TITLE_H, titleText.height + (wraps ? count.height : 0) + 4);
    // header row: intent marker and the contacts' hull pips
    const layout = stripLayout(v, Math.floor(w / scale), { frame });
    this.layout = layout;
    let headY = y;
    let wordsH = 0;
    if (head.intent && !v.last) {
      const mk = this.icon(list, 'intent', EDGE, headY, 24, BAND_DEPTH + 2);
      if (mk)
        wordsH = this.text(
          list,
          EDGE + 28,
          headY + 5,
          head.intent,
          11,
          COLORS.dangerCss,
          w * 0.55,
          BAND_DEPTH + 2,
        ).height;
    } else if (v.last) {
      wordsH = this.text(
        list,
        EDGE,
        headY + 5,
        t('ui.prologue.last.title'),
        12,
        COLORS.dangerCss,
        w * 0.5,
        BAND_DEPTH + 2,
      ).height;
    }
    // large text: the hull pips go under the words
    if (textScale() > 1 && wordsH > 0) headY += wordsH + 2;
    for (const hd of layout.headers) {
      if (hd.maxHull <= 0) continue;
      const n = Math.min(hd.maxHull, 10);
      const rowW = n * PIP;
      let px = Math.round(hd.cx * scale - rowW / 2);
      px = Math.max(4, Math.min(w - 4 - rowW, px));
      for (let i = 0; i < n; i++) {
        const filled = i < hd.hull;
        const id = filled ? (hd.hostile ? 'hull.hostile' : 'hull.neutral') : 'hull.struck';
        const ic = ensureEngagementIcon(this.scene, id, DPR);
        if (ic) this.image(list, ic.key, px + i * PIP, headY + 7, PIP, PIP, BAND_DEPTH + 2);
      }
    }
    y = headY + HEADER_H;
    back.setSize(w, y - top + STRIP_H * scale + 4);
    // the strip art over its starfield
    const sx = 0;
    const sw = w;
    const sh = STRIP_H * scale;
    this.stripRect = { x: sx, y, w: sw, h: sh };
    ensurePrologueTexture(this.scene, prologueKeys.band);
    const band = this.add(
      list,
      this.scene.add
        .tileSprite(sx, y, sw, sh, prologueKeys.band)
        .setOrigin(0, 0)
        .setTileScale(scale, scale)
        .setDepth(BAND_DEPTH + 1),
    );
    band.setInteractive({ useHandCursor: false });
    band.on('pointerup', (p: Phaser.Input.Pointer) => this.tapStrip(p.x - sx, p.y - y));
    mute(band);
    // each contact of the engagement is a target to choose
    for (const sp of layout.sprites) {
      const i = sp.contact;
      if (i === undefined) continue;
      const mark = this.add(list, this.scene.add.zone(sx + sp.x * scale, y + sp.y * scale, 1, 1));
      speaks(mark, () => ({
        id: `contact:${i}`,
        label: t(this.target === i ? 'ui.access.contact_on' : 'ui.access.contact', { n: i + 1 }),
        enabled: true,
        press: () => {
          this.target = i;
          this.sig = '';
        },
        rect: () => ({
          x: sx + sp.x * scale,
          y: y + sp.y * scale,
          w: sp.w * scale,
          h: sp.h * scale,
        }),
      }));
    }
    for (const sp of layout.sprites) {
      if (sp.contact !== undefined) {
        this.points.set(`contact:${sp.contact}`, {
          x: sx + (sp.x + sp.w / 2) * scale,
          y: y + (sp.y + sp.h / 2) * scale,
        });
      }
      if (!ensurePrologueTexture(this.scene, sp.key)) continue;
      const img = this.add(
        list,
        this.scene.add
          .image(sx + (sp.x - sp.cropLeft) * scale, y + sp.y * scale, sp.key)
          .setOrigin(0, 0)
          .setScale(scale)
          .setDepth(BAND_DEPTH + 2),
      );
      if (sp.cropLeft > 0) img.setCrop(sp.cropLeft, 0, sp.w, sp.h);
    }
    // Brace over the Ember
    if (v.brace) {
      const ember = layout.sprites[0]!;
      const key = prologueKeys.brace(frame);
      if (ensurePrologueTexture(this.scene, key)) {
        const b = this.scene.textures.get(key).getSourceImage();
        this.add(
          list,
          this.scene.add
            .image(sx + (ember.x + ember.w / 2) * scale, y + (ember.y + ember.h / 2) * scale, key)
            .setOrigin(0.5)
            .setScale(Math.min(scale, ((ember.w + 16) * scale) / b.width))
            .setDepth(BAND_DEPTH + 3),
        );
      }
    }
    // the last volley: lances from the Vigil to the Ember
    if (v.last) this.drawLances(list, layout, sx, y, scale, frame);
    // the target bracket on the contact the Dawnbreaker is aimed at
    y += sh + GAP;
    // the card row, or the last volley's choice
    const last = lastModel(s);
    if (last) y = this.drawLast(list, y, last);
    else y = this.drawCards(list, y, v);
    return Math.round(y + 4 - top);
  }

  private drawLances(
    list: Obj[],
    layout: StripLayout,
    sx: number,
    y: number,
    scale: number,
    frame: number,
  ): void {
    const ember = layout.sprites[0]!;
    const vigil = layout.sprites.find((q) => q.key.includes('vigil'));
    if (!vigil) return;
    const x0 = ember.x + ember.w - 4;
    const x1 = vigil.x + 6;
    const key = prologueKeys.lance(frame);
    if (!ensurePrologueTexture(this.scene, key)) return;
    const tile = this.scene.textures.get(key).getSourceImage();
    const cy = vigil.y + vigil.h / 2;
    this.add(
      list,
      this.scene.add
        .tileSprite(
          sx + x0 * scale,
          y + (cy - tile.height / 2) * scale,
          (x1 - x0) * scale,
          tile.height * scale,
          key,
        )
        .setOrigin(0, 0)
        .setTileScale(scale, scale)
        .setDepth(BAND_DEPTH + 3),
    );
    const ik = prologueKeys.lanceImpact(frame);
    if (ensurePrologueTexture(this.scene, ik)) {
      this.add(
        list,
        this.scene.add
          .image(sx + (x0 - 8) * scale, y + (cy - 8) * scale, ik)
          .setOrigin(0, 0)
          .setScale(scale)
          .setDepth(BAND_DEPTH + 3),
      );
    }
  }

  private tapStrip(x: number, y: number): void {
    const v = engagementView(this.host.state);
    const layout = this.layout;
    if (!v || !layout) return;
    const i = contactAt(layout, v, x / this.scale, y / this.scale);
    if (i >= 0 && i !== this.target) {
      this.target = i;
      this.sig = '';
    }
  }

  private drawCards(list: Obj[], y: number, v: EngagementView): number {
    const { w } = viewSize(this.scene);
    const online = reactorOnline(this.host.state);
    const aim = validTarget(v, this.target);
    this.target = aim >= 0 ? aim : null;
    const row = cardRow(v, this.target, online);
    const n = row.length;
    const gap = 6;
    // large text: two cards to a row
    const cols = textScale() > 1 ? Math.min(2, n) : n;
    const cw = Math.floor((w - 2 * EDGE - (cols - 1) * gap) / cols);
    let rowY = y;
    let rowH = 0;
    row.forEach((c, i) => {
      if (i > 0 && i % cols === 0) {
        rowY += rowH + gap;
        rowH = 0;
      }
      const x = EDGE + (i % cols) * (cw + gap);
      rowH = Math.max(rowH, this.drawCardButton(list, c, x, rowY, cw));
    });
    // a hint under the contact the gun is aimed at is the bracket in the strip
    return rowY + rowH;
  }

  /** One card of the row; returns its height. */
  private drawCardButton(list: Obj[], c: CardRowEntry, x: number, y: number, w: number): number {
    const d = BAND_DEPTH + 2;
    this.points.set(`cards:${c.id}`, { x: x + w / 2, y: y + CARD_H / 2 });
    const variant: HoloVariant = c.enabled ? (c.id === 'hold' ? 'button' : 'primary') : 'panel';
    const panel = this.panel(list, { x, y, w, h: CARD_H }, variant, d);
    const ink = c.enabled && variant === 'primary' ? COLORS.textOnAccent : COLORS.text;
    const dim = c.enabled && variant === 'primary' ? COLORS.textOnAccent : COLORS.textDim;
    let ty = y + 5;
    if (c.icon) {
      const ic = ensureEngagementIcon(this.scene, c.icon, DPR);
      if (ic) {
        const img = this.image(list, ic.key, x + (w - ic.size) / 2, ty, ic.size, ic.size, d + 1);
        if (!c.enabled) img.setAlpha(0.45);
      }
      ty += 34;
    } else {
      ty += 10;
    }
    const label = this.text(
      list,
      x + w / 2,
      ty,
      t(c.labelKey),
      12,
      c.enabled ? ink : COLORS.textDim,
      w - 8,
      d + 1,
      FONT_DISPLAY,
      true,
    );
    label.setOrigin(0.5, 0).setAlign('center');
    ty += label.height + 1;
    if (c.pips) {
      const pw = c.pips.length * PIP;
      c.pips.forEach((p, i) => {
        const ic = ensureEngagementIcon(this.scene, `charge.${p}`, DPR);
        if (ic) this.image(list, ic.key, x + (w - pw) / 2 + i * PIP, ty, PIP, PIP, d + 1);
      });
      ty += PIP;
    } else if (c.note) {
      const note = this.text(list, x + w / 2, ty, c.note, 10, dim, w - 8, d + 1);
      note.setOrigin(0.5, 0).setAlign('center');
      ty += note.height;
    }
    const h = textScale() > 1 ? Math.max(CARD_H, Math.ceil(ty - y) + 6) : CARD_H;
    panel.setSize(w, h);
    // the hit area
    const hit = this.add(
      list,
      this.scene.add
        .rectangle(x, y, w, h, 0xffffff, 0.01)
        .setOrigin(0, 0)
        .setDepth(d + 2)
        .setInteractive({ useHandCursor: c.enabled }),
    );
    hit.on('pointerup', () => this.play(c));
    speaks(hit, () => ({
      id: c.id,
      label: spokenText([t(c.labelKey), c.note].filter(Boolean).join(', ')),
      enabled: c.enabled,
      press: () => this.play(c),
      rect: () => objectRect(hit),
    }));
    return h;
  }

  /** Play a card: one exchange. */
  private play(c: CardRowEntry): void {
    if (!c.enabled || !c.action) return;
    const before = engagementView(this.host.state);
    const err = this.host.dispatch(c.action);
    if (err) return;
    const after = engagementView(this.host.state);
    this.sig = '';
    if (before && after && this.layout) this.playFx(before, after, c);
  }

  /** The strip's one-shot effects: the Dawnbreaker's beam, the volley's tracers and the wing's falling numbers. */
  private playFx(before: EngagementView, after: EngagementView, played: CardRowEntry): void {
    const layout = this.layout;
    if (!layout) return;
    const scene = this.scene;
    const r = this.stripRect;
    const k = this.scale;
    const ember = layout.sprites[0]!;
    const foes = layout.sprites.filter((q) => q.role === 'contact');
    const foe = foes[foes.length - 1];
    const keep = (o: Obj, ms: number): void => {
      this.fxObjs.push(o);
      scene.time.delayedCall(ms, () => {
        o.destroy();
        this.fxObjs = this.fxObjs.filter((x) => x !== o);
      });
    };
    const img = (key: string, x: number, y: number, ox = 0, oy = 0.5) => {
      if (!ensurePrologueTexture(scene, key)) return null;
      return scene.add
        .image(r.x + x * k, r.y + y * k, key)
        .setOrigin(ox, oy)
        .setScale(k)
        .setDepth(BAND_DEPTH + 4);
    };
    const mid = (sp: { y: number; h: number }): number => sp.y + sp.h / 2;
    if (played.id === 'dawnbreaker') {
      const aimSprite =
        layout.sprites.find((q) => q.contact !== undefined && q.contact === this.target) ?? foe;
      if (aimSprite) {
        const x0 = ember.x + ember.w - 6;
        const x1 = aimSprite.x + 6;
        const cy = mid(ember);
        const key = prologueKeys.beam(1);
        if (ensurePrologueTexture(scene, key)) {
          const tile = scene.textures.get(key).getSourceImage();
          const beam = scene.add
            .tileSprite(
              r.x + x0 * k,
              r.y + (cy - tile.height / 2) * k,
              (x1 - x0) * k,
              tile.height * k,
              key,
            )
            .setOrigin(0, 0)
            .setTileScale(k, k)
            .setDepth(BAND_DEPTH + 4);
          keep(beam, 520);
        }
        const flare = img(prologueKeys.flare(1), x0 - 10, cy, 0, 0.5);
        if (flare) keep(flare, 520);
        const hit = img(prologueKeys.hit(1), x1 - 8, cy, 0, 0.5);
        if (hit) keep(hit, 520);
      }
    }
    // the volley: tracers fly from the first hostile contact to the Ember when the exchange had a volley
    const fired =
      before.intent.length > 0 && after.exchange > before.exchange && foe && before.id !== 'fall';
    if (fired && foe) {
      const kind = before.id === 'exercise' ? 'drill' : 'live';
      const t0 = img(prologueKeys.volley(kind, 0), foe.x - 4, mid(foe), 1, 0.5);
      if (t0) {
        const fromX = r.x + (foe.x - 4) * k;
        const toX = r.x + (ember.x + ember.w - 10) * k;
        t0.setX(fromX);
        motionTween(scene, { targets: t0, x: toX, duration: 420, ease: 'Quad.easeIn' });
        keep(t0, 460);
        const h = img(prologueKeys.hit(2), ember.x + ember.w - 18, mid(ember), 0, 0.5);
        if (h) {
          h.setAlpha(0);
          motionTween(scene, { targets: h, alpha: 1, delay: 360, duration: 60, yoyo: true });
          keep(h, 560);
        }
      }
    }
    // the wing thins: a falling Kindling for each four that wink out
    if (after.wing < before.wing) {
      const wingSprite = layout.sprites.find((q) => q.role === 'wing');
      const cx = wingSprite ? wingSprite.x + wingSprite.w / 2 : ember.x + ember.w;
      const n = Math.min(3, Math.ceil((before.wing - after.wing) / 2));
      for (let i = 0; i < n; i++) {
        const fall = img(
          prologueKeys.kindlingFall(i % 2),
          cx + (i - 1) * 14,
          mid(ember) - 6,
          0.5,
          0.5,
        );
        if (!fall) continue;
        motionTween(scene, {
          targets: fall,
          y: fall.y + 38 * k,
          alpha: 0,
          duration: 800,
          delay: i * 90,
          ease: 'Quad.easeIn',
        });
        keep(fall, 1000);
      }
    }
  }

  private drawLast(
    list: Obj[],
    y: number,
    last: NonNullable<ReturnType<typeof lastModel>>,
  ): number {
    const { w } = viewSize(this.scene);
    const inner = w - 2 * EDGE - 20;
    const h0 = y;
    const bg = this.panel(list, { x: EDGE, y, w: w - 2 * EDGE, h: 10 }, 'danger', BAND_DEPTH + 2);
    let ty = y + 6;
    const hint = this.text(list, EDGE + 12, ty, last.hint, 12, COLORS.text, inner, BAND_DEPTH + 3);
    ty += hint.height + 6;
    const p = this.host.state.vault.prologue;
    const held = p?.saved ? this.host.state.rooms.find((r) => r.id === p.saved) : undefined;
    if (!held) {
      this.points.set('last:wait', { x: w / 2, y: ty + 17 });
      const wait = this.add(
        list,
        new Button(this.scene, w / 2, ty + 17, {
          labelKey: last.waitKey,
          fontSize: 13,
          minHeight: 34,
          padX: 16,
          onClick: () => this.letBridgeChoose(last.minutes),
        }).setDepth(BAND_DEPTH + 4),
      );
      wait.setWrap(wait.width > w - 2 * EDGE ? w - 2 * EDGE - 8 : undefined);
      wait.setY(ty + Math.max(17, wait.height / 2));
      ty += Math.max(40, wait.height + 6);
    }
    bg.setSize(w - 2 * EDGE, Math.round(ty - h0));
    return ty;
  }

  /** The Bridge chooses after the prologue's three minutes: run them. */
  private letBridgeChoose(minutes: number): void {
    for (let i = 0; i < minutes; i++) {
      const p = this.host.state.vault.prologue;
      if (!this.host.state.campaign.opening || (p && p.saved !== null)) break;
      if (this.host.dispatch({ type: 'engage' })) break;
    }
    this.sig = '';
  }

  // --- the red brackets and rings on the cutaway ---------------------------------------------------------------
  private drawMarks(time: number): void {
    const g = this.marks;
    g.clear();
    const s = this.host.state;
    const phase = prologuePhase(s);
    if (this.card) return;
    const pulse = 0.75 + 0.25 * wave(time, 260, 0, 1);
    const bracket = (r: Rect, color: number, a: number): void => {
      const c = 10;
      g.lineStyle(3, color, a);
      const { x, y, w, h } = r;
      g.beginPath();
      for (const [px, py, dx, dy] of [
        [x, y, 1, 1],
        [x + w, y, -1, 1],
        [x, y + h, 1, -1],
        [x + w, y + h, -1, -1],
      ] as const) {
        g.moveTo(px + dx * c, py);
        g.lineTo(px, py);
        g.lineTo(px, py + dy * c);
      }
      g.strokePath();
    };
    if (phase === 'rooms') {
      const guide = roomsGuide(s);
      if (!guide) return;
      const r =
        guide.target.kind === 'room'
          ? this.host.roomRect(guide.target.roomId)
          : guide.target.kind === 'build'
            ? this.host.buildRect()
            : null;
      if (r) bracket({ x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 }, COLORS.amber, pulse);
      return;
    }
    const v = engagementView(s);
    if (!v) return;
    if (v.last) {
      const p = s.vault.prologue;
      for (const id of p?.roomIds ?? []) {
        const r = this.host.roomRect(id);
        if (r && p?.saved !== id) bracket(r, COLORS.danger, pulse);
      }
      return;
    }
    for (const id of v.intent) {
      const r = this.host.roomRect(id);
      if (r) bracket(r, COLORS.danger, pulse);
    }
    // the contact the Dawnbreaker is aimed at
    const layout = this.layout;
    if (layout && v.cards.includes('dawnbreaker')) {
      const aim = validTarget(v, this.target);
      const sp = layout.sprites.find((q) => q.contact === aim);
      const hostile = v.contacts.filter((c) => c.hostile && c.hull > 0).length;
      if (sp && hostile > 1) {
        const r = this.stripRect;
        const k = this.scale;
        bracket(
          {
            x: r.x + (sp.x - 3) * k,
            y: r.y + (sp.y - 3) * k,
            w: (sp.w + 6) * k,
            h: (sp.h + 6) * k,
          },
          COLORS.holo,
          1,
        );
      }
    }
  }

  /** The scene went away (or the prologue is over): nothing stays on screen. */
  destroy(): void {
    this.clearBand();
    this.clearCardObjs();
    this.dropCardArt();
    for (const o of this.fxObjs) o.destroy();
    this.fxObjs = [];
    this.marks.destroy();
  }
}

/** Scripts' exchange counts, re-exported for the screens' tests. */
export const exchangesOf = (id: EngagementView['id']): number => SCRIPTS[id].maxExchanges;
