/**
 * The opening in the colony (M4k; docs/prologue-script.md): the story's pages, the radio strip, the goal and hint of
 * the slip and the lances, and the way into the two ship battles and the hangar. Everything runs from one queue of
 * beats (a line, a page, an action), filled as the rules' step changes, so nothing is told out of order. The rules are
 * in shared/campaign; nothing here runs on elapsed real time but how long a line stays up.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { announce } from '../access/announce';
import { speaks, spokenText } from '../access/model';
import { slotsOf, getRoomDef } from '../../data/colony/rooms';
import { fireHands, hangarSquad } from '../../shared/campaign';
import type { ShipStep } from '../../shared/campaign';
import type { ColonyAction, ColonyErrorKey, ColonyState } from '../../shared/colony';
import { HUD_DEPTH } from '../colony/ColonyHud';
import { fullName } from '../colony/colonyText';
import type { Rect } from '../colony/layout';
import { wave } from '../motion';
import type { CardModel } from '../story/storyModel';
import type { StoryCast } from '../story/art';
import { Button } from '../ui/Button';
import { DPR, viewSize } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx } from '../ui/theme';
import { said, type Said } from './director';
import { gesture, lastPointerTouch } from '../ui/pointer';

export const OPENING_DONE_KEY = 'lastlight.opening.done';

export interface OpeningHost {
  readonly state: ColonyState;
  readonly slot: number;
  /** Has a colony of this account been through the opening already? */
  flown(): boolean;
  dispatch(action: ColonyAction): ColonyErrorKey | null;
  top(): number;
  roomRect(roomId: string): Rect | null;
  buildRect(): Rect | null;
  focusRoom(roomId: string): void;
  /** Move and, where they do not fit, zoom out until all these rooms show. */
  showRooms(roomIds: readonly string[]): void;
  /** Show story pages; `after` runs when the last is closed. False when another card is up. */
  card(card: CardModel, after: () => void): boolean;
  cardOpen(): boolean;
  /** Leave for the hangar's ground battle. */
  startHangar(): void;
  changed(): void;
  busy(): boolean;
  sheetOpen(): boolean;
}

type Beat =
  /** `keep`: said even if the step moves on before its turn. */
  | { kind: 'say'; line: Said; keep?: boolean }
  | {
      kind: 'card';
      page: string;
      speaker: StoryCast;
      button: string;
      vars?: Record<string, string>;
      faceless?: boolean;
      choices?: { labelKey: string; run(): void }[];
      after?(): void;
    }
  | { kind: 'run'; run(): void };

const DEPTH = HUD_DEPTH + 3;
const TICK_MS = 1000;
const EDGE = 8;

export class OpeningUi {
  private readonly queue: Beat[] = [];
  private key = '';
  private line: Said | null = null;
  private keepLine = false;
  private lineFor = 0;
  private objs: Phaser.GameObjects.GameObject[] = [];
  private strip: Phaser.GameObjects.GameObject[] = [];
  private readonly marks: Phaser.GameObjects.Graphics;
  private sig = '';
  private stripSig = '';
  private reserveNow = 0;
  private stepFor = 0;
  private tickFor = 0;
  private readonly told = new Set<string>();
  private focused = '';
  private launching = false;
  private warmed = false;
  /** Skip was pressed once, in this step. */
  private sure = false;
  private points: Record<string, { x: number; y: number }> = {};

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly host: OpeningHost,
  ) {
    this.marks = scene.add.graphics().setDepth(DEPTH + 1);
  }

  /** Is the opening on (a colony not yet begun, or in one of its steps)? */
  get active(): boolean {
    const c = this.host.state.campaign;
    return c.opening !== undefined || c.mode === 'unstarted';
  }

  /** A page is coming or a fight is being set up: nothing else should open over the ship. */
  get cardOpen(): boolean {
    return this.launching || this.queue[0]?.kind === 'card';
  }

  /** Is this page still to be read (or being read) in the step that has just begun? */
  awaits(page: string): boolean {
    if (this.stepKey() !== this.key) return true;
    return this.queue.some((b) => b.kind === 'card' && b.page === page);
  }

  reserve(): number {
    return this.reserveNow;
  }

  relayout(): void {
    this.sig = '';
    this.stripSig = '';
  }

  debug() {
    const op = this.host.state.campaign.opening;
    return {
      step: op?.step ?? null,
      stage: op?.stage ?? null,
      line: this.line ? t(this.line.textKey, this.line.vars) : null,
      queued: this.queue.map((b) => (b.kind === 'card' ? `card:${b.page}` : b.kind)),
      launching: this.launching,
      reserve: this.reserveNow,
      points: { ...this.points },
    };
  }

  /** Is a line on the radio now? */
  get speaking(): boolean {
    return this.line !== null;
  }

  /** Lines brought back from a battle: said before whatever comes next. */
  hear(lines: readonly Said[]): void {
    this.keep(...lines);
    this.launching = false;
  }

  private say(...lines: Said[]): void {
    this.queue.push(...lines.map((line): Beat => ({ kind: 'say', line })));
  }

  /** Lines that must be heard, whatever happens next. */
  private keep(...lines: Said[]): void {
    this.queue.push(...lines.map((line): Beat => ({ kind: 'say', line, keep: true })));
  }

  /** The step has moved on: what was waiting to be said about the last one is dropped. */
  private drop(): void {
    const left = this.queue.filter((b) => b.kind !== 'say' || b.keep);
    this.queue.length = 0;
    this.queue.push(...left);
    if (this.line && !this.keepLine) this.line = null;
  }

  private once(id: string, line: Said): void {
    if (this.told.has(id)) return;
    this.told.add(id);
    this.say(line);
  }

  private stepKey(): string {
    const c = this.host.state.campaign;
    if (c.opening) return c.opening.step === 'slip' ? `slip:${c.opening.stage}` : c.opening.step;
    return c.mode === 'unstarted' ? 'unstarted' : '';
  }

  /** The beats of a step, queued as it is entered. */
  private enter(key: string, from: string): void {
    const q = this.queue;
    const act = (action: ColonyAction) => () => void this.host.dispatch(action);
    const run = (fn: () => void): Beat => ({ kind: 'run', run: fn });
    this.stepFor = 0;
    this.sure = false;
    if (key === 'unstarted') {
      const begin = act({ type: 'beginPrologue' });
      const flown = this.host.flown() || localStorage.getItem(OPENING_DONE_KEY) === '1';
      const skip = () => {
        begin();
        act({ type: 'skipOpening' })();
      };
      q.push({
        kind: 'card',
        page: 'last_burn',
        speaker: 'okafor_reyes',
        button: 'watch',
        ...(flown
          ? {
              choices: [
                { labelKey: 'ui.opening.ui.skip_yes', run: skip },
                { labelKey: 'ui.opening.button.watch', run: begin },
              ],
            }
          : { after: begin }),
      });
    } else if (key === 'slip:0') {
      this.say(said('slip.deck'));
    } else if (key === 'slip:1') {
      if (from === 'slip:0') this.say(said('slip.hydro_full', 'wren'));
      q.push({ kind: 'card', page: 'outer_four', speaker: 'okafor_reyes', button: 'carry_on' });
      this.say(said('slip.lamps', 'moreau'), said('slip.light', 'okafor'), said('slip.rule'));
    } else if (key === 'slip:2') {
      if (from === 'slip:1') this.say(said('slip.placed', 'moreau'), said('slip.power', 'wren'));
      this.say(said('slip.weld'), said('slip.fire', 'wren'));
    } else if (key === 'slip:3') {
      if (from === 'slip:2') this.say(said('slip.fire_out', 'hale'));
      this.say(
        said('news.call'),
        said('news.0', 'okafor'),
        said('news.1', 'okafor'),
        said('news.2', 'slip_control'),
        said('news.3', 'wren'),
      );
      q.push({
        kind: 'card',
        page: 'pale',
        speaker: 'okafor_reyes',
        button: 'half_hull',
        after: act({ type: 'continueOpening' }),
      });
    } else if (key === 'escape') {
      // the order's second part: all three lines, always, in this order
      this.keep(said('order.0', 'okafor'), said('order.1', 'wren'), said('order.2', 'okafor'));
      q.push({ kind: 'card', page: 'clamp', speaker: 'moreau', button: 'cast_off' });
      q.push(run(() => this.fight('escape')));
    } else if (key === 'eden') {
      q.push({ kind: 'card', page: 'jump', speaker: 'okafor_reyes', button: 'carry_on' });
      q.push({ kind: 'card', page: 'harrow', speaker: 'takeda', button: 'battle_stations' });
      q.push(run(() => this.fight('eden')));
    } else if (key === 'hangar') {
      const first = this.host.state.colonists.find((c) => c.id === hangarSquad(this.host.state)[0]);
      const leave = () => {
        this.keep(said('hangar.end.left', 'okafor'));
        act({ type: 'leaveHangar' })();
      };
      q.push({
        kind: 'card',
        page: 'hangar',
        speaker: 'okafor_reyes',
        faceless: true,
        button: 'fight',
        vars: { marine1: first ? fullName(first) : '' },
        choices: [
          { labelKey: 'ui.opening.button.fight', run: () => this.host.startHangar() },
          { labelKey: 'ui.opening.button.leave', run: leave },
          { labelKey: 'ui.opening.button.skip_fight', run: act({ type: 'leaveHangar' }) },
        ],
      });
    } else if (key === 'lances') {
      q.push({ kind: 'card', page: 'lances', speaker: 'okafor_reyes', button: 'choose' });
    } else if (key === 'orbit') {
      const p = this.host.state.vault.prologue;
      const saved = this.host.state.rooms.find((r) => r.id === p?.saved)?.type;
      if (from === 'lances' && saved === 'hydroponics')
        this.say(said('lances.hydroponics', 'takeda'));
      else if (from === 'lances' && saved === 'reactor') this.say(said('lances.reactor', 'moreau'));
      else if (from === 'lances' && saved === 'quarters') this.say(said('lances.quarters', 'wren'));
      q.push({
        kind: 'card',
        page: 'orbit',
        speaker: 'moreau',
        button: 'begin',
        after: () => {
          localStorage.setItem(OPENING_DONE_KEY, '1');
          act({ type: 'continueOpening' })();
        },
      });
    }
  }

  private fight(battle: ShipStep): void {
    this.launching = true;
    const state = this.host.state;
    void import('./fight')
      .then(({ fightOpeningBattle }) => {
        if (!this.scene.sys.isActive()) return;
        this.line = null;
        this.drawStrip();
        fightOpeningBattle(this.scene, state, this.host.slot, battle, (r) => {
          this.report(battle, r);
          this.host.changed();
          this.relayout();
        });
      })
      .catch((err: unknown) => {
        console.warn('[opening] could not start the battle', err);
        this.launching = false;
        this.key = ''; // enter the step again
      });
  }

  /**
   * Send a finished fight to the colony. A refusal, or a report that moves nothing, must not leave a screen with
   * nothing to press: the step is entered again.
   */
  private report(battle: ShipStep, r: { seed: number; log: unknown[]; after: Said[] }): void {
    const was = this.stepKey();
    let refusal: ColonyErrorKey | 'threw' | null;
    try {
      refusal = this.host.dispatch({
        type: 'reportOpeningBattle',
        battle,
        seed: r.seed,
        log: r.log,
      });
    } catch (err) {
      console.warn('[opening] could not report the battle', err);
      refusal = 'threw';
    }
    if (refusal !== null || this.stepKey() === was) this.refused();
    else this.hear(r.after);
  }

  /** The colony would not take what a fight sent home: say so, and enter the step again. */
  refused(): void {
    this.again();
    this.keep(said('ui.refused'));
  }

  private showCard(b: Extract<Beat, { kind: 'card' }>): void {
    const art = `shipbattle.card.${PICTURE[b.page] ?? b.page}`;
    this.launching = true;
    void import('../shipbattle/battleArt').then(({ ensureBattleTexture }) => {
      this.launching = false;
      if (!this.scene.sys.isActive() || this.queue[0] !== b) return;
      ensureBattleTexture(this.scene, art);
      const card: CardModel = {
        id: `opening:${b.page}`,
        art,
        kind: 'picture',
        speaker: b.speaker,
        ...(b.faceless ? { faceless: true } : {}),
        // the pages are narration: the place stands over the words, and nobody's name (docs/voice.md)
        kicker: t('ui.story.card.prologue'),
        place: t(`ui.opening.page.${b.page}.kicker`),
        title: t(`ui.opening.page.${b.page}.title`),
        lines: [t(`ui.opening.page.${b.page}.body`, b.vars)],
        goals: [],
        buttonKey: `ui.opening.button.${b.button}`,
        ...(b.choices
          ? {
              choices: b.choices.map((c) => ({
                labelKey: c.labelKey,
                run: () => {
                  this.queue.shift();
                  c.run();
                },
              })),
            }
          : {}),
      };
      this.host.card(card, () => {
        this.queue.shift();
        b.after?.();
      });
    });
  }

  /** Enter the step again (what was started from it did not start). */
  again(): void {
    this.launching = false;
    this.queue.length = 0;
    this.key = '';
  }

  update(time: number, delta: number): void {
    const key = this.stepKey();
    if (key !== this.key) {
      const from = this.key;
      this.key = key;
      this.drop();
      if (key) this.enter(key, from);
      this.sig = '';
    }
    if (!key && this.queue.length === 0 && !this.line) {
      if (this.objs.length || this.reserveNow) this.draw();
      this.marks.clear();
      return;
    }
    const blocked = this.host.busy() || this.host.cardOpen() || this.launching;
    if (!blocked) {
      this.stepFor += delta;
      this.lineFor -= delta;
      if (this.line && this.lineFor <= 0) this.line = null;
      while (!this.line && this.queue.length > 0) {
        const head = this.queue[0] as Beat;
        if (head.kind === 'card') {
          this.showCard(head);
          break;
        }
        this.queue.shift();
        if (head.kind === 'run') {
          head.run();
          break;
        }
        this.line = head.line;
        this.keepLine = head.keep === true;
        const words = t(this.line.textKey, this.line.vars);
        // as long as it takes to read (about 220 words a minute), and no longer
        this.lineFor = Math.max(2200, words.length * 48);
        announce(words, 'polite', Date.now());
      }
      this.watch(key, delta);
    }
    const sig = this.signature();
    if (sig !== this.sig) {
      this.sig = sig;
      this.draw();
    }
    this.drawStrip();
    this.drawMarks(time);
  }

  /** What the player has done in this step: the lines that answer it, and the minutes a fire or a strike runs. */
  private watch(key: string, delta: number): void {
    const s = this.host.state;
    if (!this.warmed && key === 'slip:0' && this.stepFor > 1500) {
      // the battle's code and pictures come in while the player is busy, so nothing waits for them
      this.warmed = true;
      void import('./fight').then(({ warmBattleArt }) =>
        warmBattleArt(this.scene, this.host.state),
      );
    }
    if (key === 'slip:0') {
      const { n, max } = hydro(s);
      if (n >= 1) this.once('ladder', said('slip.ladder', 'rask'));
      if (n >= Math.ceil(max / 2) && n < max) this.once('ship', said('slip.wren_ship'));
      if (n === 0 && this.stepFor > 25_000) {
        const touch = lastPointerTouch();
        this.once('idle', said(touch ? 'slip.idle' : 'slip.idle_mouse', 'wren'));
      }
    } else if (key === 'slip:2') {
      const fire = s.vault.incidents.find((i) => i.source === 'drill');
      if (!fire) return;
      const hands = fireHands(s);
      if (hands > 0) {
        this.once('hale_first', said('slip.hale_first'));
        if (fire.strength <= fire.max / 2) this.once('half', said('slip.fire_half', 'hale'));
        // the crew work while the radio talks: nothing waits on a line
        this.tickFor += delta;
        this.tick(TICK_MS);
      } else if (this.stepFor > 30_000) this.once('alone', said('slip.fire_alone', 'hale'));
    } else if (key === 'lances' && this.stepFor > 5000) {
      this.once('wait', said('lances.wait', 'okafor'));
    }
  }

  private tick(every: number): void {
    if (this.tickFor < every) return;
    this.tickFor = 0;
    this.host.dispatch({ type: 'openingTick' });
  }

  // --- drawing -----------------------------------------------------------------------------------------------------
  private guide(): {
    goal: string;
    hint: string;
    progress: string;
    bridge: boolean;
  } | null {
    const s = this.host.state;
    const g = (goal: string, hint: string, progress = '', bridge = false) => ({
      goal: t(`ui.opening.${goal}`),
      hint: gesture(`ui.opening.${hint}`),
      progress,
      bridge,
    });
    if (this.key === 'slip:0') {
      const { n, max } = hydro(s);
      return g('slip.goal.hydro', 'slip.hint.hydro', t('ui.opening.slip.progress', { n, max }));
    }
    if (this.key === 'slip:1') return g('slip.goal.reactor', 'slip.hint.reactor');
    if (this.key === 'slip:2') return g('slip.goal.fire', 'slip.hint.fire');
    if (this.key === 'lances') return g('lances.goal', 'lances.hint', '', this.stepFor > 10_000);
    return null;
  }

  private signature(): string {
    const { w, h } = viewSize(this.scene);
    const g = this.guide();
    return [
      this.key,
      w,
      h,
      this.host.top(),
      this.host.sheetOpen(),
      this.host.cardOpen() || this.cardOpen,
      this.sure,
      lastPointerTouch(), // the hint is worded for it
      g ? `${g.progress}|${g.bridge}` : '',
    ].join('|');
  }

  private draw(): void {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    this.points = {};
    const before = this.reserveNow;
    this.reserveNow = 0;
    const g = this.cardOpen || this.host.cardOpen() ? null : this.guide();
    if (g) {
      const { w } = viewSize(this.scene);
      const inner = w - 2 * EDGE - 20;
      const top = this.host.top() + 4;
      const folded = this.host.sheetOpen();
      const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
        this.objs.push(o);
        return o;
      };
      const panel = add(new HoloRect(this.scene, 'alert').setPosition(EDGE, top).setDepth(DEPTH));
      let y = top + 6;
      const button = (id: string, labelKey: string, onClick: () => void) => {
        const b = add(
          new Button(this.scene, 0, 0, {
            labelKey,
            fontSize: id === 'skip' ? 10 : 13,
            minHeight: 40,
            padX: 10,
            primary: id !== 'skip',
            onClick,
          }).setDepth(DEPTH + 2),
        );
        const right = w - EDGE - 6;
        b.setPosition(right - b.width / 2, id === 'skip' ? y + b.height / 2 - 2 : 0);
        this.points[id] = { x: b.x, y: b.y };
        return b;
      };
      // one press must not throw the opening away: it asks once more
      const skip = button(
        'skip',
        this.sure ? 'ui.opening.ui.skip_sure' : 'ui.opening.ui.skip',
        () => {
          if (this.sure) return void this.host.dispatch({ type: 'skipOpening' });
          this.sure = true;
          this.sig = '';
        },
      );
      const beside = inner - skip.width - 8;
      const goal = add(this.text(EDGE + 12, y, g.goal, folded ? 15 : 18, COLORS.text, beside, FONT_DISPLAY)); // prettier-ignore
      y += goal.height + 2;
      if (g.progress) y += add(this.text(EDGE + 12, y, g.progress, 12, COLORS.amberCss, beside)).height; // prettier-ignore
      if (!folded) {
        y = Math.max(y, top + 6 + (w < 600 ? skip.height : 0));
        y += add(this.text(EDGE + 12, y, g.hint, 12, COLORS.textDim, w < 600 ? inner : beside)).height + 4; // prettier-ignore
        if (g.bridge) {
          const b = button('bridge', 'ui.opening.lances.button', () => this.bridge());
          b.setY(y + b.height / 2);
          this.points.bridge = { x: b.x, y: b.y };
          y += b.height;
        }
      }
      y = Math.max(y, top + 4 + skip.height);
      const height = Math.round(y + 6 - top);
      panel.setSize(w - 2 * EDGE, height);
      this.reserveNow = height + 8;
      this.focus();
    }
    if (before !== this.reserveNow) this.host.changed();
  }

  private bridge(): void {
    this.host.dispatch({ type: 'letBridgeChoose' });
    const p = this.host.state.vault.prologue;
    const room = this.host.state.rooms.find((r) => r.id === p?.saved);
    if (room) {
      this.keep(said('lances.bridge', 'okafor', { room: t(getRoomDef(room.type).nameKey) }));
    }
  }

  private text(
    x: number,
    y: number,
    words: string,
    size: number,
    color: string,
    width: number,
    font = FONT_MONO,
  ): Phaser.GameObjects.Text {
    return this.scene.add
      .text(x, y, words, {
        fontFamily: font,
        fontSize: fontPx(size),
        color,
        wordWrap: { width },
      })
      .setResolution(DPR)
      .setDepth(DEPTH + 1);
  }

  /** The line being spoken, under the goal; a tap goes on to the next. */
  private drawStrip(): void {
    const { w } = viewSize(this.scene);
    const hidden = !this.line || this.host.cardOpen() || this.host.sheetOpen();
    const at = this.host.top() + this.reserveNow + 4;
    const sig = hidden ? '' : `${this.line!.textKey}|${w}|${at}`;
    if (sig === this.stripSig) return;
    this.stripSig = sig;
    for (const o of this.strip) o.destroy();
    this.strip = [];
    delete this.points.line;
    if (hidden) return;
    const line = this.line!;
    const wide = Math.min(w - 2 * EDGE, 560);
    const left = (w - wide) / 2;
    const who = line.speakerKey
      ? this.text(left + 10, 0, t(line.speakerKey), 12, COLORS.amberCss, wide - 20)
      : null;
    const words = this.text(left + 10, 0, t(line.textKey, line.vars), 14, COLORS.text, wide - 20);
    const height = words.height + (who ? who.height : 0) + 14;
    const top = at;
    who?.setY(top + 7);
    words.setY(top + 7 + (who ? who.height : 0));
    const back = this.scene.add
      .rectangle(left, top, wide, height, 0x0d1426, 0.94)
      .setOrigin(0, 0)
      .setDepth(DEPTH)
      .setInteractive({ useHandCursor: true });
    back.on('pointerup', () => (this.lineFor = 0));
    speaks(back, () => ({
      id: back,
      label: spokenText(`${who ? `${who.text}: ` : ''}${words.text}`),
      enabled: true,
      press: () => (this.lineFor = 0),
      rect: () => ({ x: left, y: top, w: wide, h: height }),
    }));
    this.strip = [back, words, ...(who ? [who] : [])];
    this.points.line = { x: w / 2, y: top + height / 2 };
  }

  private focus(): void {
    const s = this.host.state;
    if (this.key === 'lances') {
      // the hint names three rooms: a phone's screen holds two
      if (this.focused === 'lances') return;
      this.focused = 'lances';
      this.host.showRooms(s.vault.prologue?.roomIds ?? []);
      return;
    }
    const type = this.key === 'slip:0' ? 'hydroponics' : this.key === 'slip:2' ? 'quarters' : '';
    const room = s.rooms.find((r) => r.type === type);
    const id = room?.id ?? '';
    if (id === this.focused) return;
    this.focused = id;
    if (id) this.host.focusRoom(id);
  }

  private drawMarks(time: number): void {
    const g = this.marks.clear();
    if (this.host.cardOpen() || this.host.sheetOpen()) return;
    const s = this.host.state;
    const box = (r: Rect | null, color: number): void => {
      if (!r) return;
      g.lineStyle(3, color, 0.7 + 0.3 * wave(time, 260, 0, 1));
      g.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    };
    const of = (type: string) => {
      const room = s.rooms.find((r) => r.type === type);
      return room ? this.host.roomRect(room.id) : null;
    };
    if (this.key === 'slip:0') box(of('hydroponics'), COLORS.amber);
    else if (this.key === 'slip:1') box(this.host.buildRect(), COLORS.amber);
    else if (this.key === 'slip:2') box(of('quarters'), COLORS.amber);
    else if (this.key === 'lances') {
      for (const id of s.vault.prologue?.roomIds ?? []) box(this.host.roomRect(id), COLORS.danger);
    }
  }

  destroy(): void {
    for (const o of [...this.objs, ...this.strip]) o.destroy();
    this.objs = [];
    this.strip = [];
    this.marks.destroy();
  }
}

/** A page's picture, where it is not the page's own name. */
const PICTURE: Readonly<Record<string, string>> = {
  harrow: 'eden',
};

function hydro(s: ColonyState): { n: number; max: number } {
  const room = s.rooms.find((r) => r.type === 'hydroponics');
  return room
    ? {
        n: s.colonists.filter((c) => c.roomId === room.id && !c.building).length,
        max: slotsOf(getRoomDef('hydroponics'), room.cells),
      }
    : { n: 0, max: 1 };
}
