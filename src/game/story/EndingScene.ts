/**
 * The Act I ending: the fallen Sentinel in the quiet night, its pulse spreading as rings, one word and "to be
 * continued". Reached after the last story fight and replayable from the title. Every word is a string key.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR, setupCamera, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx, textScale } from '../ui/theme';
import { CARD_ART_PX, ENDING, storyKeys } from './art';
import {
  actTwoEndingLayout,
  actOneEndingLayout,
  actOneClosingKey,
  pulsePixels,
} from './endingLayout';
import { ensureStoryArt, loadStoryArt, releaseStoryArt } from './artSource';
import { motionTween, reducedMotion, wave } from '../motion';
import { announce } from '../access/announce';
import { mute } from '../access/model';
import { fitPages, writtenPages } from './pages';

const RING_EVERY_MS = 1400;
const RING_LIFE_MS = 4200;
/** The rings step as the rest of the pixel art does. */
const RING_STEP_MS = 70;

export interface EndingData {
  /** The scene to go back to. */
  from?: 'Colony' | 'Title';
  slot?: number;
  /** 2: Act II's cliffhanger and "to be continued" (M4g). */
  act?: number;
  /** A finished Act I colony waits in this slot: the ending offers Act II. */
  canBegin?: boolean;
}

export class EndingScene extends Phaser.Scene {
  private data0: EndingData = {};
  private nextRing = 0;
  /** When each ring of the pulse left the core, and what they are drawn on. */
  private rings: number[] = [];
  private pulse: Phaser.GameObjects.Graphics | null = null;
  private nextStep = 0;
  /** The page being read: the story's own, and after Act II's the one that says "to be continued". */
  private page = 0;
  private pages = 1;

  constructor() {
    super('Ending');
  }

  init(data: EndingData): void {
    this.data0 = data ?? {};
    this.nextRing = 0;
    this.rings = [];
    this.pulse = null;
    this.nextStep = 0;
    this.ready = false;
    this.core = { x: 0, y: 0 };
    this.page = 0;
    this.pages = 1;
    this.readOut = -1;
  }

  create(): void {
    setupCamera(this);
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    this.input.keyboard?.on('keydown-ENTER', (e: KeyboardEvent) => {
      if (!e.repeat && this.ready && this.page + 1 < this.pages) this.turnPage();
    });
    const onResize = (): void => {
      if (!this.ready) return;
      // lay the card out again for the new size
      this.tweens.killAll();
      this.pulse = null;
      this.children.removeAll(true);
      this.ready = false;
      this.build();
    };
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      this.dropArt();
    });
    void loadStoryArt(this, DPR).then(() => {
      if (this.sys.isActive()) this.build();
    });
  }

  private turnPage(): void {
    this.page += 1;
    this.tweens.killAll();
    this.pulse = null;
    this.children.removeAll(true);
    this.dropArt(); // the page turned: nothing draws the last one
    this.build();
  }

  /** The full screen being shown, made for this visit. */
  private art: string | null = null;

  private useArt(key: string): void {
    ensureStoryArt(this, key, DPR);
    this.art = key;
  }

  private dropArt(): void {
    if (this.art) releaseStoryArt(this, this.art);
    this.art = null;
  }

  /** The picture fills the screen, and a tap on it turns the page while there is one to turn. */
  private picture(key: string, x: number, y: number, k: number): void {
    this.useArt(key);
    const image = this.add
      .image(x, y, this.textures.exists(key) ? key : '__WHITE')
      .setOrigin(0, 0)
      .setDisplaySize(ENDING.w * k, ENDING.h * k);
    if (!this.textures.exists(key)) image.setTint(COLORS.background);
    mute(image.setInteractive()).on('pointerup', () => {
      if (this.ready && this.page + 1 < this.pages) this.turnPage();
    });
  }

  private words(x: number, y: number, width: number, words: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, words, {
        fontFamily: FONT_MONO,
        fontSize: fontPx(13),
        color: COLORS.text,
        align: 'left',
        wordWrap: { width },
        stroke: '#04060a',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0)
      .setResolution(DPR);
  }

  /** The text's pages, cut again where one is too long for the room between `top` and `floor`. */
  private paged(key: string, width: number, top: number, floor: number): string[] {
    const pages = fitPages(writtenPages([t(key)]), (page) => {
      const probe = this.words(0, 0, width, page.join('\n\n'));
      const high = probe.height;
      probe.destroy();
      return top + high <= floor;
    });
    return pages.map((page) => page.join('\n\n'));
  }

  /** The button that turns the page, and over it the mark that says which one this is. */
  private pager(w: number, h: number): Button {
    const next = new Button(this, w / 2, h - 44, {
      labelKey: 'ui.story.next',
      fontSize: 15,
      minWidth: 160,
      primary: true,
      onClick: () => this.turnPage(),
    });
    this.add
      .text(
        w / 2,
        next.y - next.height / 2 - 6,
        t('ui.story.page', { n: this.page + 1, of: this.pages }),
        {
          fontFamily: FONT_MONO,
          fontSize: fontPx(12),
          color: COLORS.textDim,
          stroke: '#04060a',
          strokeThickness: 3,
        },
      )
      .setOrigin(0.5, 1)
      .setResolution(DPR);
    return next;
  }

  /** Where the words must end to leave the button and the mark their room. */
  private floor(h: number): number {
    return h - (textScale() > 1 ? 112 : 96);
  }

  /** The page last read out, so that a turned screen does not start it again. */
  private readOut = -1;

  /** A screen reader hears each page as it is turned to. */
  private read(...words: string[]): void {
    if (this.readOut === this.page) return;
    this.readOut = this.page;
    announce(words.join(' '), 'polite', Date.now(), true);
  }

  /** Act II: the sweep over Harrow, page by page, then the Long Dark. */
  private buildActTwo(): void {
    const { w, h } = viewSize(this);
    const L = actTwoEndingLayout(w, h, DPR);
    const cx = L.text.x + L.text.w / 2;
    const heading = (key: string): Phaser.GameObjects.Text =>
      this.add
        .text(cx, L.text.y, t(key), {
          fontFamily: FONT_DISPLAY,
          fontStyle: 'bold',
          fontSize: fontPx(30),
          color: '#e9f4f4',
          align: 'center',
          wordWrap: { width: L.text.w },
        })
        .setOrigin(0.5, 0)
        .setResolution(DPR);
    const probe = heading('campaign.act2.ending.title');
    const top = probe.y + probe.height + 12;
    probe.destroy();
    const story = this.paged('campaign.act2.ending.text', L.text.w, top, this.floor(h));
    this.pages = story.length + 1;
    this.page = Math.min(this.page, this.pages - 1);
    const last = this.page === this.pages - 1;
    this.picture(storyKeys.actTwoEnding(last ? 'tbc' : 'cliffhanger'), L.x, L.y, L.k);
    const title = heading(last ? 'campaign.act2.ending.tbc' : 'campaign.act2.ending.title');
    const words = this.words(
      cx,
      title.y + title.height + 12,
      L.text.w,
      last ? t('campaign.act2.ending.tbc.text') : story[this.page]!,
    );
    const next = last
      ? new Button(this, w / 2, h - 44, {
          labelKey: 'ui.story.back',
          fontSize: 15,
          minWidth: 160,
          onClick: () => this.leave(),
        })
      : this.pager(w, h);
    this.read(title.text, words.text);
    if (!reducedMotion() && (this.page === 0 || last)) {
      for (const [o, delay] of [
        [title, 100],
        [words, 500],
        [next, 900],
      ] as const) {
        o.setAlpha(0);
        motionTween(this, { targets: o, alpha: 1, duration: 900, delay });
      }
    }
    this.ready = true;
  }

  private build(): void {
    if (this.data0.act === 2) {
      this.buildActTwo();
      return;
    }
    const { w, h } = viewSize(this);
    const L = actOneEndingLayout(w, h, DPR);
    const canBegin = this.data0.canBegin === true;
    const cx = L.text.x + L.text.w / 2;
    const wordAt = (): Phaser.GameObjects.Text =>
      this.add
        .text(cx, L.text.y, t('campaign.ending.word'), {
          fontFamily: FONT_DISPLAY,
          fontStyle: 'bold',
          fontSize: fontPx(Math.round(44 * Math.min(1.3, L.k))),
          color: '#e9f4f4',
          letterSpacing: 8,
        })
        .setOrigin(0.5, 0)
        .setResolution(DPR);
    const probe = wordAt();
    const top = probe.y + probe.height + 14;
    probe.destroy();
    // every page is laid out for the last one's room: the word above it, the buttons under it
    const story = this.paged('campaign.ending.text', L.text.w, top, h - (canBegin ? 180 : 120));
    this.pages = story.length;
    this.page = Math.min(this.page, this.pages - 1);
    const last = this.page === this.pages - 1;
    this.picture(storyKeys.ending, L.x, L.y, L.k);
    this.core = L.core;
    this.pixel = L.k * CARD_ART_PX;
    this.sides = { from: L.x, to: L.x + ENDING.w * L.k };
    this.pulse = this.add.graphics();
    const words = this.words(cx, top, L.text.w, story[this.page]!);
    this.read(words.text);
    if (!last) {
      this.pager(w, h);
      if (this.page === 0) {
        words.setAlpha(0);
        motionTween(this, { targets: words, alpha: 1, duration: 1200, delay: 300 });
      }
      this.ready = true;
      return;
    }
    // the one word is kept for the last page, once it has been heard
    const word = wordAt().setAlpha(0);
    const begin = canBegin
      ? new Button(this, w / 2, h - 104, {
          labelKey: 'campaign.act2.begin',
          fontSize: 16,
          minWidth: 200,
          primary: true,
          onClick: () =>
            this.scene.start('Colony', { slot: this.data0.slot ?? 0, beginActTwo: true }),
        }).setAlpha(0)
      : null;
    const tbc = this.add
      .text(w / 2, h - (begin ? 156 : 96), t(actOneClosingKey(begin !== null)), {
        fontFamily: FONT_DISPLAY,
        fontSize: fontPx(18),
        color: COLORS.textDim,
        letterSpacing: 4,
      })
      .setOrigin(0.5)
      .setResolution(DPR)
      .setAlpha(0);
    const back = new Button(this, w / 2, h - 44, {
      labelKey: 'ui.story.back',
      fontSize: 14,
      minWidth: 140,
      onClick: () => this.leave(),
    }).setAlpha(0);
    motionTween(this, { targets: word, alpha: 1, duration: 1800, delay: 600 });
    motionTween(this, {
      targets: begin ? [tbc, begin, back] : [tbc, back],
      alpha: 1,
      duration: 1400,
      delay: 2400,
    });
    this.ready = true;
  }

  private core = { x: 0, y: 0 };
  /** One art px of the picture on this screen. */
  private pixel = 1;
  /** The picture's sides: the pulse stays in it. */
  private sides = { from: 0, to: 0 };
  private ready = false;

  private leave(): void {
    if (this.data0.from === 'Colony') this.scene.start('Colony', { slot: this.data0.slot ?? 0 });
    else this.scene.start('Title');
  }

  update(time: number): void {
    const g = this.pulse;
    if (!this.ready || !g || time < this.nextStep) return;
    this.nextStep = time + RING_STEP_MS;
    g.clear();
    // the pulse rings are a loop: none while motion is reduced
    if (reducedMotion()) return;
    if (time >= this.nextRing) {
      this.nextRing = time + RING_EVERY_MS;
      this.rings.push(time);
    }
    this.rings = this.rings.filter((born) => time - born < RING_LIFE_MS);
    for (const born of this.rings) {
      // a quarter of a wave: quick from the core, slowing as it spreads
      const u = wave(time - born, (RING_LIFE_MS * 2) / Math.PI);
      g.fillStyle(u < 0.3 ? 0xc4fff0 : u < 0.6 ? 0x2fe0cc : 0x178a80, 0.9 - u * 0.5);
      for (const [x, y] of pulsePixels(u)) {
        const at = this.core.x + x * this.pixel;
        if (at >= this.sides.from - 0.01 && at + this.pixel <= this.sides.to + 0.01)
          g.fillRect(at, this.core.y + y * this.pixel, this.pixel, this.pixel);
      }
    }
  }
}
