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
import { DPR, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx, textScale } from '../ui/theme';
import { CAST_COLOR, CHAPTER_CARD, PORTRAIT, TITLE_BAND, pixelCardScale, portraitKey } from './art';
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
import { announce } from '../access/announce';
import { isModal, mute } from '../access/model';
import { t } from '../../i18n';
import { fitPages, writtenPages, type Page } from './pages';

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
  /** The player's hand is on the ship (a drag or a carry): what would come up over it waits. */
  handOn(): boolean;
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
/** A story picture's scale: whole device px per art px where it fits, so the pixel art stays crisp. */
const pictureScale = (fit: number): number => {
  const whole = Math.floor(fit * DPR) / DPR;
  // not at the price of a much smaller picture
  return whole >= fit * 0.85 ? whole : fit;
};
const EDGE = 8;
/** From this width (and wider than tall) a card is laid out in two columns, its words at one of these sizes. */
const WIDE_CARD_W = 820;
const WIDE_WORDS = [18, 16, 14] as const;

type CardText = (
  x: number,
  y: number,
  s: string,
  size: number,
  color: string,
  width: number,
  font?: string,
) => Phaser.GameObjects.Text;
/** The share of the screen a chapter's picture may take, and the least it is given up to for the words. */
const ART_SHARE = 0.58;
const ART_SHARE_MIN = 0.3;
/** Below this the title band on the picture cannot hold a title. */
const TITLE_MIN_W = 200;
/** With large text, a shorter screen than this has no room for the large portrait. */
const LARGE_PORTRAIT_H = 740;
/** Between two paragraphs, and what the button needs at the bottom of the screen. */
const PARA_GAP = 8;
const FOOT = 64;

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
  private wanted: Button[] = [];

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
    // Enter goes on, as the button does (with the button in focus, the mirror presses it and this is not heard)
    scene.input?.keyboard?.on('keydown-ENTER', (e: KeyboardEvent) => {
      if (this.card && !e.repeat && !this.host.busy()) this.turnCard();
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
  /** The room the chips that have something to say need, stacked (whether or not there is room for them now). */
  chipSpan(): { w: number; h: number } {
    const up = this.wanted;
    return {
      w: Math.max(0, ...up.map((b) => b.width)),
      h: up.reduce((h, b) => h + b.height, 0) + 6 * Math.max(0, up.length - 1),
    };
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
    this.wanted = [...(w ? [this.wren] : []), ...(e ? [this.event] : [])];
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
    if (this.card || this.host.busy() || this.host.handOn()) return;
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
    this.pageCard = '';
    this.drawCard(card);
    this.readPage();
  }

  /** Show a card again (M4h): no memory is written and nothing follows it but `after`. */
  replay(card: CardModel, after: () => void): void {
    if (this.card) return;
    this.close();
    this.replayed = after;
    this.showCard(card);
    this.host.changed();
  }

  private dismissCard(chosen = false): void {
    // a card that ends in choices is left by one of them alone: not by Enter, Esc or a tap
    if (!this.card || (this.card.choices && !chosen)) return;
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

  /** Skip leaves the scene, or goes to the choices the scene ends in. */
  private skipCard(): void {
    if (!this.card?.choices) return this.dismissCard();
    this.page = this.pages - 1;
    this.drawCard(this.card, this.cardShare);
    this.readPage();
  }

  private choice(
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    card: CardModel,
    c: NonNullable<CardModel['choices']>[number],
    i: number,
    x: number,
    y: number,
    width: number,
  ): void {
    add(
      new Button(this.scene, x, y, {
        labelKey: c.labelKey,
        fontSize: 15,
        width: Math.min(width, 320),
        primary: i === 0,
        onClick: () => {
          // the card goes first, then what was chosen
          const chosen = card.choices?.[i] ?? c;
          this.replayed = () => chosen.run();
          this.dismissCard(true);
        },
      }).setDepth(CARD_DEPTH + 3),
    );
  }

  private clearCard(): void {
    for (const o of this.cardObjs) o.destroy();
    this.cardObjs = [];
  }

  /** The page being read, and how many the card on screen has at this size. */
  private page = 0;
  private pages = 1;

  /** The card illustration that is in memory. */
  private cardArt: string | null = null;

  private dropCardArt(): void {
    if (this.cardArt) releaseStoryArt(this.scene, this.cardArt);
    this.cardArt = null;
  }

  /** On to the next page; after the last one, what the card's button does. */
  private turnCard(): void {
    if (!this.card) return;
    if (this.page + 1 >= this.pages) return this.dismissCard();
    this.page++;
    this.drawCard(this.card, this.cardShare);
    this.readPage();
  }

  /** A screen reader hears each page as it comes; the mirror only calls out a new heading. */
  private readPage(): void {
    announce([this.card?.title ?? '', ...this.pageWords].join(' '), 'polite', Date.now(), true);
  }

  /** The words of the page on screen. */
  private pageWords: string[] = [];
  /** How much of the screen the card's picture takes: less, where the words need the room. */
  private cardShare = ART_SHARE;

  private drawCard(card: CardModel, artShare = ART_SHARE): void {
    this.clearCard();
    this.cardShare = artShare;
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
    // a tap anywhere turns the page; only the button leaves the last one
    let pressed = false; // (a press that began before the card came is not meant for it)
    veil.on('pointerdown', () => (pressed = true));
    veil.on('pointerup', () => {
      if (pressed && this.page + 1 < this.pages) this.turnCard();
    });
    const make = (
      x: number,
      y: number,
      s: string,
      size: number,
      color: string,
      width: number,
      font = FONT_MONO,
    ): Phaser.GameObjects.Text =>
      scene.add
        .text(x, y, s, {
          fontFamily: font,
          fontSize: fontPx(size),
          color,
          wordWrap: { width },
        })
        .setResolution(DPR)
        .setDepth(CARD_DEPTH + 2);
    const text = (...args: Parameters<typeof make>): Phaser.GameObjects.Text => add(make(...args));
    const large = textScale() > 1;
    const heights = new Map<string, number>();
    const high = (s: string, size: number, width: number, font = FONT_MONO): number => {
      const key = `${size}|${width}|${font}|${s}`;
      let v = heights.get(key);
      if (v === undefined) {
        const probe = make(0, 0, s, size, COLORS.text, width, font);
        v = probe.height;
        probe.destroy();
        heights.set(key, v);
      }
      return v;
    };
    const col = Math.min(w - 24, 420);
    const left = (w - col) / 2;
    let y: number;
    // another card's picture goes as this one comes (a redraw of the same card keeps it)
    if (this.cardArt !== card.art) this.dropCardArt();
    ensureStoryArt(scene, card.art, DPR);
    this.cardArt = card.art;
    // a wide screen (M4k): the picture large on one side, the words beside it
    if (w >= WIDE_CARD_W && w > h) return this.drawWideCard(card, add, text, high, w, h);
    let kicker: Phaser.GameObjects.Text;
    if (card.kind === 'picture') {
      const src = scene.textures.exists(card.art) ? scene.textures.get(card.art).getSourceImage() : { width: 320, height: 180 }; // prettier-ignore
      const maxH = h * (large ? 0.22 : 0.34);
      const k = pictureScale(Math.min(w / src.width, maxH / src.height));
      add(
        scene.add
          .image((w - src.width * k) / 2, 0, card.art)
          .setOrigin(0, 0)
          .setDisplaySize(src.width * k, src.height * k)
          .setDepth(CARD_DEPTH + 1),
      );
      kicker = text(left, src.height * k + 8, card.kicker, 12, COLORS.textDim, col);
      const title = text(left, kicker.y + kicker.height + 2, card.title, 22, COLORS.text, col, FONT_DISPLAY); // prettier-ignore
      y = title.y + title.height + 8;
    } else if (card.kind === 'chapter') {
      // large text: a smaller picture leaves the words their room
      const maxH = h * (large ? Math.min(artShare, ART_SHARE_MIN) : artShare);
      const fit = Math.min(w / CHAPTER_CARD.w, maxH / CHAPTER_CARD.h);
      const k = pixelCardScale(fit, DPR);
      const aw = CHAPTER_CARD.w * k;
      const ah = CHAPTER_CARD.h * k;
      const ax = (w - aw) / 2;
      add(
        scene.add
          .image(ax, 0, card.art)
          .setVisible(scene.textures.exists(card.art))
          .setOrigin(0, 0)
          .setDisplaySize(aw, ah)
          .setDepth(CARD_DEPTH + 1),
      );
      // the title sits in the band the art leaves for it
      const bx = ax + TITLE_BAND.x * k;
      const by = TITLE_BAND.y * k;
      const bw = TITLE_BAND.w * k;
      if (large || bw < TITLE_MIN_W) {
        // the band on the art is too small for the words: they stand under the picture
        kicker = text(left, ah + 8, card.kicker, 12, COLORS.textDim, col);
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
        kicker = text(bx, by + 4, card.kicker, 12, COLORS.textDim, bw);
        text(bx, by + 24, card.title, 24, COLORS.text, bw, FONT_DISPLAY);
        y = ah + 10;
      }
    } else {
      // the portrait is 64 x 72 pixel art: 1.5 x its nominal size is a whole 3x
      const k = 1.5;
      const pw = PORTRAIT.w * k;
      const ph = PORTRAIT.h * k;
      y = 24;
      // large words on a short screen need the room: the small portrait beside them is enough
      if (!large || h >= LARGE_PORTRAIT_H) {
        y = Math.max(24, h * 0.1);
        add(
          scene.add
            .image((w - pw) / 2, y, card.art)
            .setOrigin(0, 0)
            .setDisplaySize(pw, ph)
            .setDepth(CARD_DEPTH + 1),
        );
        y += ph + 12;
      }
      kicker = text(left, y, card.kicker, 12, COLORS.textDim, col);
      y += Math.max(18, kicker.height + 3);
      const title = text(left, y, card.title, 22, COLORS.text, col, FONT_DISPLAY);
      y += Math.max(34, title.height + 6);
    }
    // whose scene it is, with their small portrait beside the words: over narration stands the place, over speech a name
    const who = card.speaker;
    const speakerKey = portraitKey(who, 'neutral', card.act);
    ensureStoryArt(scene, speakerKey, DPR);
    const pw = card.faceless ? 0 : 64; // the pixel portrait at 1x
    const ph = (pw * PORTRAIT.h) / PORTRAIT.w;
    if (!card.faceless)
      add(
        scene.add
          .image(left, y + 2, speakerKey)
          .setOrigin(0, 0)
          .setDisplaySize(pw, ph)
          .setDepth(CARD_DEPTH + 1),
      );
    const tx = card.faceless ? left : left + pw + 10;
    const tw = col - (tx - left);
    const name = text(
      tx,
      y,
      card.place ?? (card.faceless ? '' : speakerName(who)),
      12,
      `#${CAST_COLOR[who].toString(16).padStart(6, '0')}`,
      tw,
    );
    const top = y + name.height + 4;
    // choices stand one under another where one button would: their pages end that much higher
    const floor = h - FOOT - (card.choices ? (card.choices.length - 1) * (large ? 64 : 50) : 0);

    // the words, in the pages they were written in; one that is too long for this screen is cut again
    const wordsEnd = (page: readonly string[]): number =>
      Math.max(y + ph, page.reduce((at, s) => at + high(s, 13, tw) + PARA_GAP, top) - PARA_GAP);
    const goals = card.goals.map((g) => `> ${g}`);
    const goalsHigh = goals.reduce((n, g) => n + high(g, 12, col) + 3, goals.length ? 6 : 0);
    const written = writtenPages(card.lines);
    const pages = fitPages(written, (page) => wordsEnd(page) <= floor);
    // the goals stand under the last page, or on one of their own where that is full
    const goalsApart =
      goals.length > 0 && wordsEnd(pages.at(-1) ?? []) + goalsHigh > floor && pages.length > 0;
    if (goalsApart) pages.push([]);
    if (
      card.kind === 'chapter' &&
      !large &&
      pages.length > written.length &&
      artShare > ART_SHARE_MIN
    ) {
      // the words come first: a smaller picture, before a page is broken where nobody meant it to be
      this.drawCard(card, Math.max(ART_SHARE_MIN, artShare - 0.04));
      return;
    }
    const { words, last } = this.openPage(card, pages);
    let ty = top;
    for (const s of words) ty += text(tx, ty, s, 13, COLORS.text, tw).height + PARA_GAP;
    if (last && goals.length > 0) {
      ty = wordsEnd(words) + 6;
      for (const g of goals) ty += text(left, ty, g, 12, COLORS.amberCss, col).height + 3;
    }

    // the button keeps its place from page to page
    const end = Math.max(
      ...pages.map((p, i) => wordsEnd(p) + (i === pages.length - 1 ? goalsHigh : 0)),
      y + ph,
    );
    const btn = add(
      new Button(scene, 0, 0, {
        labelKey: last ? card.buttonKey : 'ui.story.next',
        fontSize: 15,
        minWidth: 160,
        primary: true,
        onClick: () => this.turnCard(),
      }).setDepth(CARD_DEPTH + 3),
    );
    const by = Math.min(h - Math.max(30, btn.height / 2 + 4), end + 34);
    btn.setPosition(w / 2, by);
    if (last && card.choices) {
      // the choices take the button's place, one under another, kept on the screen
      btn.destroy();
      const step = Math.max(48, btn.height + 4);
      const from = Math.min(by, h - 28 - step * (card.choices.length - 1));
      card.choices.forEach((c, i) => this.choice(add, card, c, i, w / 2, from + i * step, col));
      return;
    }
    if (this.pages === 1) return;
    const mark = t('ui.story.page', { n: this.page + 1, of: this.pages });
    if (large) {
      // no room beside a large button: the mark joins the line over the title
      kicker.setText(t('ui.story.kicker_page', { text: card.kicker, name: mark }));
    } else {
      const m = text(left, by, mark, 12, COLORS.textDim, col);
      m.setY(by - m.height / 2);
    }
    if (last) return;
    const skip = add(
      new Button(scene, 0, 0, {
        labelKey: 'ui.story.skip',
        fontSize: 12,
        minHeight: 44,
        padX: 14,
        onClick: () => this.skipCard(),
      }).setDepth(CARD_DEPTH + 3),
    );
    const room = left + col - (w / 2 + btn.width / 2);
    if (skip.width + 8 <= room) skip.setPosition(left + col - skip.width / 2, by);
    else {
      // side by side in the middle, whatever the size of the words
      const all = skip.width + 8 + btn.width;
      btn.setPosition(w / 2 + (all - btn.width) / 2, by);
      skip.setPosition(w / 2 - (all - skip.width) / 2, by);
    }
  }

  /** The card whose page is remembered. */
  private pageCard = '';

  /** The page of `card` to show now, of those it has on this screen. */
  private openPage(card: CardModel, pages: readonly Page[]): { words: Page; last: boolean } {
    if (this.pageCard !== card.id) {
      this.pageCard = card.id;
      this.page = 0;
    }
    this.pages = Math.max(1, pages.length);
    this.page = Math.min(this.page, this.pages - 1);
    const last = this.page === this.pages - 1;
    const words = pages[this.page] ?? [];
    this.pageWords = [...words, ...(last ? card.goals : [])];
    return { words, last };
  }

  /** The card from 820 px up: two columns, the same pages at a reading size. */
  private drawWideCard(
    card: CardModel,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    text: CardText,
    high: (s: string, size: number, width: number, font?: string) => number,
    w: number,
    h: number,
  ): void {
    const scene = this.scene;
    const gap = Math.round(Math.max(24, w * 0.035));
    const picture_ = card.kind === 'picture';
    const chapter = card.kind === 'chapter' || (picture_ && !card.faceless);
    const nominal = picture_
      ? scene.textures.exists(card.art)
        ? { w: scene.textures.get(card.art).getSourceImage().width, h: scene.textures.get(card.art).getSourceImage().height } // prettier-ignore
        : { w: 320, h: 180 }
      : chapter
        ? CHAPTER_CARD
        : PORTRAIT;
    const fit = Math.min(
      (w * (card.kind === 'portrait' ? 0.36 : picture_ ? 0.52 : 0.46)) / nominal.w,
      (h - 32) / nominal.h,
      picture_ ? 4 : chapter ? 2 : 7,
    );
    // whole device px per art px, so the pixel art stays crisp
    const k = picture_
      ? pictureScale(fit)
      : !chapter
        ? Math.max(1, Math.floor(fit * DPR)) / DPR
        : pixelCardScale(fit, DPR);
    const aw = nominal.w * k;
    const ah = nominal.h * k;
    const col = Math.round(Math.min(560, w - aw - gap * 3));
    const ax = Math.round((w - aw - gap - col) / 2);
    const picture = scene.add
      .image(ax, Math.round((h - ah) / 2), card.art)
      .setVisible(scene.textures.exists(card.art))
      .setOrigin(0, 0)
      .setDisplaySize(aw, ah)
      .setDepth(CARD_DEPTH + 1);
    add(picture);
    const left = ax + aw + gap;
    const pw = chapter ? 64 : 0;
    const ph = (pw * PORTRAIT.h) / PORTRAIT.w;
    const tx = left + (chapter ? pw + 14 : 0);
    const tw = left + col - tx;
    const who = card.speaker;
    const place = card.place ?? (card.faceless ? '' : speakerName(who));

    // how high everything stands, from the top of the column
    const titleAt = high(card.kicker, 15, col) + 4;
    const placeAt = titleAt + high(card.title, 34, col, FONT_DISPLAY) + 18;
    const wordsAt = placeAt + high(place, 15, tw) + 6;
    const button = new Button(scene, 0, 0, {
      labelKey: 'ui.story.next',
      fontSize: 18,
      minWidth: 200,
      primary: true,
      onClick: () => this.turnCard(),
    }).setDepth(CARD_DEPTH + 3);
    add(button);
    const room =
      h - 32 - 14 - button.height - (card.choices ? (card.choices.length - 1) * (button.height + 6) : 0); // prettier-ignore
    const goals = card.goals.map((g) => `> ${g}`);
    const goalsHigh = goals.reduce((n, g) => n + high(g, 16, col) + 5, goals.length ? 8 : 0);
    const written = writtenPages(card.lines);
    let size: number = WIDE_WORDS[0];
    let pages: Page[] = [];
    const wordsEnd = (page: readonly string[]): number =>
      Math.max(placeAt + ph, page.reduce((at, s) => at + high(s, size, tw) + 10, wordsAt) - 10);
    // words too long for a short screen are set a little smaller, then cut again
    for (size of WIDE_WORDS) {
      pages = fitPages(written, (page) => wordsEnd(page) <= room);
      if (pages.length === written.length && wordsEnd(pages.at(-1) ?? []) + goalsHigh <= room)
        break;
    }
    if (goals.length > 0 && wordsEnd(pages.at(-1) ?? []) + goalsHigh > room) pages.push([]);
    const { words, last } = this.openPage(card, pages);
    if (last) button.setLabel(card.buttonKey);

    // the column sits level with the middle of the picture, and keeps its place from page to page
    const end = Math.max(
      ...pages.map((p, i) => wordsEnd(p) + (i === pages.length - 1 ? goalsHigh : 0)),
      placeAt + ph,
    );
    const top = Math.round(Math.max(16, (h - end - 14 - button.height) / 2));
    const kicker = text(left, top, card.kicker, 15, COLORS.textDim, col);
    text(left, top + titleAt, card.title, 34, COLORS.text, col, FONT_DISPLAY);
    if (chapter) {
      const face = portraitKey(who, 'neutral', card.act);
      ensureStoryArt(scene, face, DPR);
      add(
        scene.add
          .image(left, top + placeAt, face)
          .setOrigin(0, 0)
          .setDisplaySize(pw, ph)
          .setDepth(CARD_DEPTH + 1),
      );
    }
    const color = `#${CAST_COLOR[who].toString(16).padStart(6, '0')}`;
    text(tx, top + placeAt, place, 15, color, tw);
    let y = top + wordsAt;
    for (const s of words) y += text(tx, y, s, size, COLORS.text, tw).height + 10;
    if (last && goals.length > 0) {
      y = top + wordsEnd(words) + 8;
      for (const g of goals) y += text(left, y, g, 16, COLORS.amberCss, col).height + 5;
    }
    const by = top + end + 14 + button.height / 2;
    button.setPosition(left + button.width / 2, by);
    if (last && card.choices) {
      button.destroy();
      const step = button.height + 6;
      const from = Math.min(by, h - 28 - step * (card.choices.length - 1));
      card.choices.forEach((c, i) => this.choice(add, card, c, i, left + col / 2, from + i * step, col)); // prettier-ignore
      return;
    }
    if (this.pages === 1) return;
    let x = left + button.width + 12;
    if (!last) {
      const skip = new Button(scene, 0, 0, {
        labelKey: 'ui.story.skip',
        fontSize: 14,
        minHeight: 44,
        padX: 16,
        onClick: () => this.skipCard(),
      }).setDepth(CARD_DEPTH + 3);
      add(skip);
      skip.setPosition(x + skip.width / 2, by);
      x += skip.width + 16;
    }
    const mark = t('ui.story.page', { n: this.page + 1, of: this.pages });
    if (textScale() > 1)
      kicker.setText(t('ui.story.kicker_page', { text: card.kicker, name: mark }));
    else {
      const m = text(x, by, mark, 14, COLORS.textDim, left + col - x);
      m.setY(by - m.height / 2);
    }
  }

  destroy(): void {
    this.clearCard();
    this.wren.destroy();
    this.event.destroy();
  }
}
