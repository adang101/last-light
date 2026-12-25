/**
 * The story's screens in the colony (M3e part 4): two chips (Wren's goals, a waiting event), the sheet they open
 * (Wren's objectives, an event card, the wake choice, Hold the Landfall's night), and the full-screen cards
 * (the prologue, each chapter, Hale's arrival). The words and choices come from the pure `storyModel`; this file
 * only draws them and runs the commands they name. One sheet at a time: the scene closes the others first.
 */
import Phaser from 'phaser';
import type { ColonyAction, ColonyErrorKey, ColonyState, WreckChoice } from '../../shared/colony';
import { campaignView, convoyView, wakeView, wreckView } from '../../shared/colony';
import { DetailPanel, HUD_DEPTH } from '../colony/ColonyHud';
import type { PanelPlace } from '../colony/ColonyHud';
import type { PanelAction } from '../colony/interaction';
import type { Rect } from '../colony/layout';
import { Button } from '../ui/Button';
import { pageBlocks } from '../ui/fit';
import { DPR, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx, textScale } from '../ui/theme';
import {
  CAST_COLOR,
  CHAPTER_CARD,
  PORTRAIT,
  TITLE_BAND,
  isPixelCard,
  pixelCardScale,
  portraitKey,
} from './art';
import { ensureStoryArt, releaseStoryArt } from './artSource';
import {
  ENDING_ACT_TWO_ID,
  actTwoEndingDue,
  convoySheet,
  endingWaitsOn,
  resultSeenId,
  wreckSheet,
} from './actTwoModel';
import type { ConvoyStep } from './actTwoModel';
import type { HoldStep } from './storyModel';
import {
  endingDue,
  eventChip,
  eventResultSheet,
  eventSheet,
  holdSheet,
  nextCard,
  speakerName,
  wakeSheet,
  wrenChip,
  wrenSheet,
} from './storyModel';
import type { CardModel, ChipModel, StoryAction, StorySheet } from './storyModel';
import type { StoryMemory } from './storyMemory';
import type { WakeChoice, HoldSacrifice } from '../../shared/colony';
import { isModal, mute } from '../access/model';

export interface StoryHost {
  readonly state: ColonyState;
  minute(): number;
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  /** The area the chips sit in (the viewport of the current tab), or null while the colony is not showing. */
  frame(): Rect | null;
  place(): PanelPlace;
  /** Close every other sheet before this one opens. */
  closeOthers(): void;
  /** Something else covers the screen (a battle is starting, the after-action sheet), so a card must wait. */
  busy(): boolean;
  /** Any other sheet, list or mode is open: the chips would sit on top of it. */
  sheetOpen(): boolean;
  /** Show an act's ending; absent: the latest finished one. */
  openEnding(act?: 1 | 2): void;
  /** The after-action sheet on screen: its mission, `''` for another sheet of that panel, null when closed. */
  resultOpen(): string | null;
  /** Open a resolved mission's after-action sheet. */
  showResult(missionId: string): void;
  /** Act II's jumps (M4g): a hex's sheet, its mission briefing, the Research tab, the build menu, a room, the Map. */
  showHex(hex: string): void;
  openBrief(hex: string): void;
  openResearch(): void;
  openBuild(): void;
  openSquads(): void;
  showRoom(roomId: string): void;
  openMap(): void;
  /** The sheet moved or closed: lay the bars out again. */
  changed(): void;
}

type View =
  | { kind: 'none' }
  | { kind: 'wren' }
  | { kind: 'event' }
  | { kind: 'result'; eventId: string; choice: number }
  | { kind: 'wake'; pick: WakeChoice | null }
  | { kind: 'hold'; step: HoldStep }
  | { kind: 'wreck'; pick: WreckChoice | null }
  | { kind: 'convoy'; step: ConvoyStep };

const CARD_DEPTH = HUD_DEPTH + 40;
/** From this width (and wider than tall) a card is laid out in two columns. */
const WIDE_CARD_W = 820;

type CardText = (
  x: number,
  y: number,
  s: string,
  size: number,
  color: string,
  width: number,
  font?: string,
) => Phaser.GameObjects.Text;
const EDGE = 8;

export class StoryUi {
  private readonly panel: DetailPanel;
  private readonly wren: Button;
  private readonly event: Button;
  private view: View = { kind: 'none' };
  private card: CardModel | null = null;
  /** The card on screen is played again from the Codex (M4h): reading it changes nothing. */
  private replayed: (() => void) | null = null;
  private cardObjs: Phaser.GameObjects.GameObject[] = [];
  private sig = '';
  private chipSig = '';

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: StoryHost,
    private readonly memory: StoryMemory,
  ) {
    this.panel = new DetailPanel(scene, () => this.close());
    const chip = (onClick: () => void): Button =>
      new Button(scene, 0, 0, {
        labelKey: 'ui.story.chip.text',
        vars: { text: '' },
        fontSize: 11,
        minHeight: 34,
        padX: 12,
        onClick,
      })
        .setDepth(HUD_DEPTH + 5)
        .setVisible(false);
    scene.events.once('shutdown', () => {
      this.clearCard();
      this.dropCardArt();
    });
    this.wren = chip(() => this.toggle({ kind: 'wren' }));
    this.event = chip(() => this.toggle({ kind: 'event' }));
  }

  // --- state -------------------------------------------------------------------------------------------------
  get isOpen(): boolean {
    return this.view.kind !== 'none';
  }
  get cardOpen(): boolean {
    return this.card !== null;
  }
  /** Screen rectangle of the open sheet (a toast keeps off it), or null. */
  get sheetRect(): Rect | null {
    return this.isOpen && this.panel.visible ? { ...this.panel.rect } : null;
  }
  /** What the chips say (for tests and the dev hook). */
  debug(): { view: string; card: string | null; wren: string | null; event: string | null } {
    const s = this.host.state;
    return {
      view: this.view.kind,
      card: this.card?.id ?? null,
      wren: wrenChip(s, this.host.minute())?.text ?? null,
      event: eventChip(s)?.text ?? null,
    };
  }

  open(view: View): void {
    if (view.kind === 'none') return this.close();
    this.host.closeOthers();
    this.view = view;
    this.sig = '';
    this.panel.resetScroll();
    this.render();
    this.host.changed();
  }

  private toggle(view: View): void {
    if (this.view.kind === view.kind) this.close();
    else this.open(view);
  }

  close(): void {
    if (this.view.kind === 'none') return;
    this.view = { kind: 'none' };
    this.panel.hide();
    this.sig = '';
    this.host.changed();
  }

  /** Esc: the card first, then the sheet. True when something closed. */
  escape(): boolean {
    if (this.card) {
      this.dismissCard();
      return true;
    }
    if (this.isOpen) {
      this.close();
      return true;
    }
    return false;
  }

  // --- the sheet ---------------------------------------------------------------------------------------------
  private build(): StorySheet | null {
    const s = this.host.state;
    const v = this.view;
    switch (v.kind) {
      case 'wren':
        return wrenSheet(s, this.host.minute());
      case 'event':
        return eventSheet(s);
      case 'result':
        return eventResultSheet(v.eventId, v.choice);
      case 'wake':
        return wakeSheet(s, v.pick);
      case 'hold':
        return holdSheet(s, this.host.minute(), v.step);
      case 'wreck':
        return wreckSheet(s, v.pick);
      case 'convoy':
        return convoySheet(s, this.host.minute(), v.step);
      default:
        return null;
    }
  }

  private render(): void {
    const sheet = this.build();
    if (!sheet) {
      if (this.view.kind !== 'none') this.close();
      return;
    }
    const actions = sheet.actions.map((a) => this.panelAction(a));
    this.panel.setActions(actions, false);
    this.panel.show(sheet.rows, {
      ...this.host.place(),
      ...(sheet.actionsFirst ? { actionsFirst: true } : {}),
    });
  }

  private panelAction(a: StoryAction): PanelAction {
    return {
      id: a.id,
      labelKey: a.labelKey,
      ...(a.vars ? { vars: a.vars } : {}),
      enabled: a.enabled,
      ...(a.reasonKey ? { reasonKey: a.reasonKey } : {}),
      ...(a.reasonVars ? { reasonVars: a.reasonVars } : {}),
      ...(a.primary ? { primary: true } : {}),
      ...(a.danger ? { danger: true } : {}),
      onClick: () => this.run(a),
    };
  }

  private run(a: StoryAction): void {
    const c = a.command;
    if (c.kind === 'close') {
      this.close();
      return;
    }
    if (c.kind === 'dispatch') {
      const err = this.host.dispatch(c.action);
      if (err) return;
      this.afterDispatch(c.action);
      return;
    }
    this.step(c.id, c.arg);
  }

  private afterDispatch(action: ColonyAction): void {
    if (action.type === 'answerEvent') {
      this.view = { kind: 'result', eventId: action.eventId, choice: action.choice };
    } else if (action.type === 'chooseWake') {
      this.view = { kind: 'wake', pick: null };
    } else if (action.type === 'holdSacrifice' || action.type === 'startHold') {
      this.view = { kind: 'hold', step: { kind: 'menu' } };
    } else if (action.type === 'startConvoy' || action.type === 'abortConvoy') {
      this.view = { kind: 'convoy', step: { kind: 'menu' } };
    } else if (action.type === 'chooseWreck' || action.type === 'beginActTwo') {
      this.close();
      return;
    }
    this.sig = '';
    this.panel.resetScroll();
    this.render();
    this.host.changed();
  }

  private step(id: string, arg?: string): void {
    switch (id) {
      case 'event':
        this.open({ kind: 'event' });
        return;
      case 'hold':
        this.open({ kind: 'hold', step: { kind: 'menu' } });
        return;
      case 'wake':
        this.open({ kind: 'wake', pick: null });
        return;
      case 'ending':
        this.close();
        this.host.openEnding(arg === '1' ? 1 : arg === '2' ? 2 : undefined);
        return;
      case 'go':
        this.go(arg ?? '');
        return;
      case 'wreck_pick':
        this.view = { kind: 'wreck', pick: arg === 'bury' ? 'bury' : 'strip' };
        break;
      case 'wreck_back':
        this.view = { kind: 'wreck', pick: null };
        break;
      case 'route_pick':
        this.view = {
          kind: 'convoy',
          step: { kind: 'escort', route: arg === 'highway' ? 'highway' : 'river', ids: [] },
        };
        break;
      case 'escort_toggle': {
        const v = this.view;
        if (v.kind !== 'convoy' || v.step.kind !== 'escort' || !arg) return;
        const ids = v.step.ids.includes(arg)
          ? v.step.ids.filter((x) => x !== arg)
          : [...v.step.ids, arg];
        this.view = { kind: 'convoy', step: { ...v.step, ids } };
        this.sig = '';
        this.render();
        return;
      }
      case 'convoy_menu':
        this.view = { kind: 'convoy', step: { kind: 'menu' } };
        break;
      case 'convoy_abort':
        this.view = { kind: 'convoy', step: { kind: 'abort' } };
        break;
      case 'wake_pick':
        this.view = { kind: 'wake', pick: arg === 'volunteers' ? 'volunteers' : 'needed' };
        break;
      case 'wake_back':
        this.view = { kind: 'wake', pick: null };
        break;
      case 'sacrifice_menu':
        this.view = { kind: 'hold', step: { kind: 'menu' } };
        break;
      case 'sacrifice_target':
        this.view = { kind: 'hold', step: { kind: 'target', sacrifice: arg as HoldSacrifice } };
        break;
      case 'sacrifice_confirm': {
        const [kind, target] = (arg ?? '').split('|');
        this.view = {
          kind: 'hold',
          step: {
            kind: 'confirm',
            sacrifice: kind as HoldSacrifice,
            ...(target ? { target } : {}),
          },
        };
        break;
      }
      default:
        return;
    }
    this.panel.resetScroll();
    this.render();
    this.host.changed();
  }

  /** Follow a jump: `hex:<key>`, `brief:<key>`, `room:<id>`, `research`, `build`, `map`, `wreck`, `convoy`. */
  private go(target: string): void {
    const i = target.indexOf(':');
    const where = i < 0 ? target : target.slice(0, i);
    const arg = i < 0 ? '' : target.slice(i + 1);
    if (where === 'wreck') return this.open({ kind: 'wreck', pick: null });
    if (where === 'convoy') return this.open({ kind: 'convoy', step: { kind: 'menu' } });
    this.close();
    if (where === 'hex') this.host.showHex(arg);
    else if (where === 'brief') this.host.openBrief(arg);
    else if (where === 'room') this.host.showRoom(arg);
    else if (where === 'research') this.host.openResearch();
    else if (where === 'squads') this.host.openSquads();
    else if (where === 'build') this.host.openBuild();
    else if (where === 'map') this.host.openMap();
  }

  /** A sheet by name, from a notice (M4h). */
  openView(view: 'event' | 'wake' | 'hold' | 'wreck' | 'convoy' | 'wren'): void {
    if (view === 'wake' || view === 'wreck') this.open({ kind: view, pick: null });
    else if (view === 'hold' || view === 'convoy')
      this.open({ kind: view, step: { kind: 'menu' } });
    else this.open({ kind: view });
  }

  /** The convoy's sheet, from its strip over the Colony and Map tabs. */
  openConvoy(): void {
    this.open({ kind: 'convoy', step: { kind: 'menu' } });
  }

  // --- per frame ---------------------------------------------------------------------------------------------
  /** Keep the chips and the open sheet in step with the state; run the director that shows the cards. */
  update(): void {
    const s = this.host.state;
    const story = s.campaign.mode === 'story';
    if (!story) {
      this.setChips(null, null);
      if (this.isOpen) this.close();
      return;
    }
    this.direct();
    if (this.isOpen) {
      // an event answered by someone else, or a pending one gone: the sheet follows the state
      const v = this.view;
      if (v.kind === 'event' && !eventSheet(s)) this.close();
      else {
        const sig = `${s.minute}|${this.revision(s)}|${s.resources.cryo}|${JSON.stringify(this.view)}`;
        if (sig !== this.sig) {
          this.sig = sig;
          this.render();
        }
      }
    }
    const frame = this.host.frame();
    const hide =
      !frame || this.isOpen || this.card !== null || this.host.busy() || this.host.sheetOpen();
    const wrenModel = hide ? null : wrenChip(s, this.host.minute());
    const eventModel = hide ? null : eventChip(s);
    this.setChips(wrenModel, eventModel, frame);
  }

  /** A cheap fingerprint of what the sheets show: no serialising the whole campaign every frame. */
  private revision(s: ColonyState): string {
    const c = s.campaign;
    const h = c.hold;
    const w = c.wake;
    return [
      c.mode,
      c.chapter,
      c.phase,
      c.done.length,
      c.flags.length,
      c.won.length,
      Object.keys(c.attacks).length,
      c.unlocks.length,
      c.events.pending?.id ?? '',
      c.events.seen.length,
      c.completedAt ?? '',
      h ? `${h.status}${h.waves}${h.attempts}${h.bonus}${h.sacrifice?.kind ?? ''}` : '',
      w ? `${w.choice}${w.remaining}${w.arrived}` : '',
      c.choices.wreck ?? '',
      c.act2 ? `${c.act2.boarding}${c.act2.convoy?.status}${c.act2.convoy?.progress}` : '',
      c.act2?.convoy?.attackId ?? '',
      s.missions.length,
      s.research.active.length + s.research.queue.length,
    ].join('.');
  }

  private setChips(w: ChipModel | null, e: ChipModel | null, frame?: Rect | null): void {
    const sig = `${w?.text}|${w?.tone}|${e?.text}|${frame ? `${frame.x},${frame.y},${frame.w},${frame.h}` : ''}`;
    if (sig === this.chipSig) return;
    this.chipSig = sig;
    for (const [btn, m] of [
      [this.wren, w],
      [this.event, e],
    ] as const) {
      btn.setVisible(m !== null);
      if (m) {
        btn.setLabel('ui.story.chip.text', { text: m.text });
        btn.setStyle(m.tone === 'alert' ? { primary: true } : {});
      }
    }
    if (!frame) return;
    // bottom-left of the viewport: the action cluster owns the bottom-right
    let y = frame.y + frame.h - EDGE - this.wren.height / 2;
    const x = frame.x + EDGE;
    if (w) {
      this.wren.setPosition(x + this.wren.width / 2, y);
      // a frame too low for a chip (large text with a sheet up) shows none: the Colony tab has it
      this.wren.setVisible(y - this.wren.height / 2 >= frame.y);
      y -= this.wren.height + 6;
    }
    if (e) {
      this.event.setPosition(x + this.event.width / 2, y);
      this.event.setVisible(y - this.event.height / 2 >= frame.y);
    }
  }

  /** Screen rectangles of the chips on show (nothing else is laid over them). */
  chipRects(): Rect[] {
    return [this.wren, this.event]
      .filter((b) => b.visible)
      .map((b) => ({ x: b.x - b.width / 2, y: b.y - b.height / 2, w: b.width, h: b.height }));
  }

  relayout(): void {
    this.chipSig = '';
    this.sig = '';
    if (this.isOpen) this.render();
    if (this.card) this.drawCard(this.card);
  }

  refreshText(): void {
    this.relayout();
  }

  // --- the director ------------------------------------------------------------------------------------------
  private direct(): void {
    if (this.card || this.host.busy()) return;
    const s = this.host.state;
    const card = nextCard(s, (id) => this.memory.has(id));
    if (card) {
      this.host.closeOthers();
      this.close();
      this.showCard(card);
      return;
    }
    if (this.directEnding(s)) return;
    // the wreck's choice and the convoy's roads each open their sheet once, when nothing else is open
    if (!this.isOpen && !this.host.sheetOpen()) {
      if (wreckView(s)?.choiceOpen && !this.memory.has('act2:wreck_sheet')) {
        this.memory.mark('act2:wreck_sheet');
        this.open({ kind: 'wreck', pick: null });
        return;
      }
      if (convoyView(s)?.status === 'ready' && !this.memory.has('act2:convoy_sheet')) {
        this.memory.mark('act2:convoy_sheet');
        this.openConvoy();
        return;
      }
    }
    // the wake and the Hold open their sheet once, when their chapter begins
    const c = campaignView(s);
    if (
      !this.isOpen &&
      c.phase === 'chapter' &&
      c.chapter === 4 &&
      wakeView(s).available &&
      !this.memory.has('wake')
    ) {
      this.memory.mark('wake');
      this.open({ kind: 'wake', pick: null });
    } else if (!this.isOpen && c.phase === 'hold' && !this.memory.has('hold')) {
      this.memory.mark('hold');
      this.open({ kind: 'hold', step: { kind: 'menu' } });
    }
  }

  /**
   * An act's ending, after the result that won it has been seen and closed. True when there is one to wait for or
   * to show (nothing else opens then).
   */
  private directEnding(s: ColonyState): boolean {
    const seen = (id: string): boolean => this.memory.has(id);
    const one = endingDue(s, seen);
    if (!one && !actTwoEndingDue(s, seen)) return false;
    const open = this.host.resultOpen();
    const waits = endingWaitsOn(s, seen);
    if (waits) {
      if (open === waits) this.memory.mark(resultSeenId(waits));
      else if (open === null && !this.isOpen && !this.host.sheetOpen()) {
        this.host.showResult(waits);
      }
      return true;
    }
    if (open !== null) return true;
    this.memory.mark(one ? 'ending' : ENDING_ACT_TWO_ID);
    this.host.openEnding();
    return true;
  }

  // --- cards -------------------------------------------------------------------------------------------------
  private showCard(card: CardModel): void {
    this.card = card;
    this.drawCard(card);
  }

  /** Show a card again (M4h): no memory is written and nothing follows it but `after`. */
  replay(card: CardModel, after: () => void): void {
    if (this.card) return;
    this.close();
    this.replayed = after;
    this.pageCard = '';
    this.showCard(card);
    this.host.changed();
  }

  private dismissCard(): void {
    if (!this.card) return;
    const then = this.card.then;
    const replayed = this.replayed;
    this.replayed = null;
    if (!replayed) this.memory.mark(this.card.id);
    this.card = null;
    this.clearCard();
    this.dropCardArt();
    this.chipSig = '';
    this.host.changed();
    if (replayed) return replayed();
    const s = this.host.state;
    if (then === 'wreck') {
      this.memory.mark('act2:wreck_sheet');
      this.open({ kind: 'wreck', pick: null });
    } else if (then === 'boarding') {
      const inc = s.vault.incidents.find((i) => i.id === s.campaign.act2?.boardingId);
      if (inc) this.host.showRoom(inc.roomId);
    }
  }

  private clearCard(): void {
    for (const o of this.cardObjs) o.destroy();
    this.cardObjs = [];
  }

  /** With large text, which card is on screen and where its page starts. */
  private pageCard = '';
  private pageFrom = 0;

  /** The card illustration that is in memory. */
  private cardArt: string | null = null;

  private dropCardArt(): void {
    if (this.cardArt) releaseStoryArt(this.scene, this.cardArt);
    this.cardArt = null;
  }

  /** Start the card's objects again (the layout did not fit). */
  private redraw(): void {
    const veil = this.cardObjs.shift();
    this.clearCard();
    if (veil) this.cardObjs.push(veil);
  }

  private drawCard(card: CardModel, artShare = 0.58): void {
    this.clearCard();
    const scene = this.scene;
    const { w, h } = viewSize(scene);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.cardObjs.push(o);
      return o;
    };
    const veil = add(
      scene.add
        .rectangle(0, 0, w, h, 0x05070b, 1)
        .setOrigin(0, 0)
        .setDepth(CARD_DEPTH)
        .setInteractive(),
    );
    veil.setScrollFactor(0);
    isModal(mute(veil));
    const text = (
      x: number,
      y: number,
      s: string,
      size: number,
      color: string,
      width: number,
      font = FONT_MONO,
    ): Phaser.GameObjects.Text =>
      add(
        scene.add
          .text(x, y, s, {
            fontFamily: font,
            fontSize: fontPx(size),
            color,
            wordWrap: { width },
          })
          .setResolution(DPR)
          .setDepth(CARD_DEPTH + 2),
      );
    // another card's picture goes as this one comes (a redraw of the same card keeps it)
    if (this.cardArt !== card.art) this.dropCardArt();
    ensureStoryArt(scene, card.art, DPR);
    this.cardArt = card.art;
    // a wide screen (M4k): the picture large on one side, the words beside it
    if (w >= WIDE_CARD_W && w > h) return this.drawWideCard(card, add, text, w, h);
    const col = Math.min(w - 24, 420);
    const left = (w - col) / 2;
    let y: number;
    if (card.kind === 'chapter') {
      // large text: a smaller picture leaves the words their room
      const maxH = h * (textScale() > 1 ? Math.min(artShare, 0.3) : artShare);
      const fit = Math.min(w / CHAPTER_CARD.w, maxH / CHAPTER_CARD.h);
      const k = isPixelCard(card.art) ? pixelCardScale(fit, DPR) : fit;
      const aw = CHAPTER_CARD.w * k;
      const ah = CHAPTER_CARD.h * k;
      const ax = (w - aw) / 2;
      add(
        scene.add
          .image(ax, 0, card.art)
          .setOrigin(0, 0)
          .setDisplaySize(aw, ah)
          .setDepth(CARD_DEPTH + 1),
      );
      // the title sits in the band the art leaves for it
      const bx = ax + TITLE_BAND.x * k;
      const by = TITLE_BAND.y * k;
      const bw = TITLE_BAND.w * k;
      if (textScale() > 1) {
        // the band on the art is too small for large words: they stand under the picture
        const kicker = text(left, ah + 8, card.kicker, 12, COLORS.textDim, col);
        const title = text(
          left,
          kicker.y + kicker.height + 2,
          card.title,
          24,
          COLORS.text,
          col,
          FONT_DISPLAY,
        );
        y = title.y + title.height + 8;
      } else {
        text(bx, by + 4, card.kicker, 12, COLORS.textDim, bw);
        text(bx, by + 24, card.title, 24, COLORS.text, bw, FONT_DISPLAY);
        y = ah + 10;
      }
    } else {
      // the portrait is 64 x 72 pixel art: 1.5 x its nominal size is a whole 3x
      const k = 1.5;
      const pw = PORTRAIT.w * k;
      const ph = PORTRAIT.h * k;
      y = Math.max(24, h * 0.1);
      add(
        scene.add
          .image((w - pw) / 2, y, card.art)
          .setOrigin(0, 0)
          .setDisplaySize(pw, ph)
          .setDepth(CARD_DEPTH + 1),
      );
      y += ph + 12;
      const kicker = text(left, y, card.kicker, 12, COLORS.textDim, col);
      y += Math.max(18, kicker.height + 3);
      const title = text(left, y, card.title, 22, COLORS.text, col, FONT_DISPLAY);
      y += Math.max(34, title.height + 6);
    }
    // who speaks, with their small portrait beside the lines
    const who = card.speaker;
    const speakerKey = portraitKey(who, 'neutral', card.act);
    ensureStoryArt(scene, speakerKey, DPR);
    const pw = 64; // the pixel portrait at 1x
    const ph = (pw * PORTRAIT.h) / PORTRAIT.w;
    add(
      scene.add
        .image(left, y + 2, speakerKey)
        .setOrigin(0, 0)
        .setDisplaySize(pw, ph)
        .setDepth(CARD_DEPTH + 1),
    );
    const tx = left + pw + 10;
    const tw = col - pw - 10;
    const name = text(
      tx,
      y,
      speakerName(who),
      12,
      `#${CAST_COLOR[who].toString(16).padStart(6, '0')}`,
      tw,
    );
    let ty = y + name.height + 4;
    // large text: what does not fit above the button waits on the next page
    const floor = textScale() > 1 ? h - 70 : Infinity;
    const blocks = [
      ...pageBlocks(card.lines).map((words) => ({ words, goal: false })),
      ...card.goals.map((words) => ({ words: `> ${words}`, goal: true })),
    ];
    if (this.pageCard !== card.id) {
      this.pageCard = card.id;
      this.pageFrom = 0;
    }
    let next = this.pageFrom;
    let goalsAt = false;
    for (const b of blocks.slice(this.pageFrom)) {
      if (b.goal && !goalsAt) {
        goalsAt = true;
        ty = Math.max(ty, y + ph) + 4;
      }
      const o = b.goal
        ? text(left, ty, b.words, 12, COLORS.amberCss, col)
        : text(tx, ty, b.words, 13, COLORS.text, tw);
      if (next > this.pageFrom && ty + o.height > floor) {
        o.destroy();
        break;
      }
      ty += o.height + (b.goal ? 3 : 6);
      next++;
    }
    const more = next < blocks.length;
    y = goalsAt ? ty : Math.max(ty, y + ph) + 4;
    // an Act II card whose words run past a short screen gets a smaller picture (M4g)
    if (
      textScale() <= 1 &&
      card.act === 2 &&
      card.kind === 'chapter' &&
      y + 56 > h &&
      artShare > 0.3
    ) {
      this.drawCard(card, artShare - 0.07);
      return;
    }
    const btn = add(
      new Button(scene, 0, 0, {
        labelKey: more ? 'ui.access.more_words' : card.buttonKey,
        fontSize: 15,
        minWidth: 160,
        primary: true,
        onClick: () => {
          if (!more) return this.dismissCard();
          this.pageFrom = next;
          this.drawCard(card, artShare);
        },
      }).setDepth(CARD_DEPTH + 3),
    );
    btn.setPosition(w / 2, Math.min(h - Math.max(30, btn.height / 2 + 4), y + 30));
  }

  /** The card from 820 px up: two columns, the same words at a reading size. */
  private drawWideCard(
    card: CardModel,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    text: CardText,
    w: number,
    h: number,
    body = 18,
  ): void {
    const scene = this.scene;
    const gap = Math.round(Math.max(24, w * 0.035));
    const chapter = card.kind === 'chapter';
    const nominal = chapter ? CHAPTER_CARD : PORTRAIT;
    const fit = Math.min(
      (w * (chapter ? 0.46 : 0.36)) / nominal.w,
      (h - 32) / nominal.h,
      chapter ? 2 : 7,
    );
    // whole device px per art px, so the pixel art stays crisp
    const k = !chapter
      ? Math.max(1, Math.floor(fit * DPR)) / DPR
      : isPixelCard(card.art)
        ? pixelCardScale(fit, DPR)
        : fit;
    const aw = nominal.w * k;
    const ah = nominal.h * k;
    const col = Math.round(Math.min(560, w - aw - gap * 3));
    const ax = Math.round((w - aw - gap - col) / 2);
    const ay = Math.round((h - ah) / 2);
    add(
      scene.add
        .image(ax, ay, card.art)
        .setOrigin(0, 0)
        .setDisplaySize(aw, ah)
        .setDepth(CARD_DEPTH + 1),
    );
    const left = ax + aw + gap;
    const column: Phaser.GameObjects.Text[] = [];
    let y = 0;
    const line = (o: Phaser.GameObjects.Text, after: number): Phaser.GameObjects.Text => {
      o.setY(y);
      y += o.height + after;
      column.push(o);
      return o;
    };
    line(text(left, 0, card.kicker, 15, COLORS.textDim, col), 4);
    line(text(left, 0, card.title, 34, COLORS.text, col, FONT_DISPLAY), 18);
    const who = card.speaker;
    const speakerKey = portraitKey(who, 'neutral', card.act);
    ensureStoryArt(scene, speakerKey, DPR);
    const pw = chapter ? 64 : 0;
    const ph = (pw * PORTRAIT.h) / PORTRAIT.w;
    const speakerTop = y;
    const face = chapter
      ? add(
          scene.add
            .image(left, y, speakerKey)
            .setOrigin(0, 0)
            .setDisplaySize(pw, ph)
            .setDepth(CARD_DEPTH + 1),
        )
      : null;
    const tx = left + (chapter ? pw + 14 : 0);
    const tw = col - (chapter ? pw + 14 : 0);
    const color = `#${CAST_COLOR[who].toString(16).padStart(6, '0')}`;
    line(text(tx, 0, speakerName(who), 15, color, tw), 6);
    // words too long for a short screen are set a little smaller, then cut into sentences and paged
    const lines =
      body > 14 ? pageBlocks(card.lines) : card.lines.flatMap((l) => l.split(/(?<=[.!?:])\s+/));
    const blocks = [
      ...lines.map((words) => ({ words, goal: false })),
      ...card.goals.map((words) => ({ words: `> ${words}`, goal: true })),
    ];
    if (this.pageCard !== card.id) {
      this.pageCard = card.id;
      this.pageFrom = 0;
    }
    const floor = h - 90;
    let next = this.pageFrom;
    let goalsAt = false;
    for (const b of blocks.slice(this.pageFrom)) {
      if (b.goal && !goalsAt) {
        goalsAt = true;
        y = Math.max(y, speakerTop + ph) + 8;
      }
      const o = b.goal
        ? text(left, 0, b.words, 16, COLORS.amberCss, col)
        : text(tx, 0, b.words, body, COLORS.text, tw);
      if (next > this.pageFrom && y + o.height > floor) {
        o.destroy();
        break;
      }
      line(o, b.goal ? 5 : 10);
      next++;
    }
    if (body > 14 && (next < blocks.length || y > floor)) {
      this.redraw();
      return this.drawWideCard(card, add, text, w, h, body - 2);
    }
    y = Math.max(y, speakerTop + ph) + 14;
    const more = next < blocks.length;
    const btn = add(
      new Button(scene, 0, 0, {
        labelKey: more ? 'ui.access.more_words' : card.buttonKey,
        fontSize: 18,
        minWidth: 200,
        primary: true,
        onClick: () => {
          if (!more) return this.dismissCard();
          this.pageFrom = next;
          this.drawCard(card);
        },
      }).setDepth(CARD_DEPTH + 3),
    );
    // the column sits level with the middle of the picture
    const top = Math.round(Math.max(16, (h - y - btn.height) / 2));
    for (const o of column) o.setY(o.y + top);
    face?.setY(speakerTop + top);
    btn.setPosition(left + btn.width / 2, top + y + btn.height / 2);
  }

  destroy(): void {
    this.clearCard();
    this.wren.destroy();
    this.event.destroy();
  }
}
