/**
 * The Act I ending: the fallen Sentinel in the quiet night, its pulse spreading as rings, one word and "to be
 * continued". Reached after the last story fight and replayable from the title. Every word is a string key.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR, setupCamera, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO, fontPx } from '../ui/theme';
import { PULSE_RING, storyKeys } from './art';
import { ENDING } from './art';
import { actTwoEndingLayout, endingLayout, actOneClosingKey } from './endingLayout';
import { ensureStoryArt, loadStoryArt, releaseStoryArt } from './artSource';
import { motionTween, reducedMotion } from '../motion';

const RING_EVERY_MS = 1400;
const RING_LIFE_MS = 4200;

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
  private rings = new Set<Phaser.GameObjects.Image>();
  /** Act II's page: 0 the cliffhanger, 1 to be continued. */
  private page = 0;

  constructor() {
    super('Ending');
  }

  init(data: EndingData): void {
    this.data0 = data ?? {};
    this.nextRing = 0;
    this.rings = new Set();
    this.ready = false;
    this.core = { x: 0, y: 0 };
    this.page = 0;
  }

  create(): void {
    setupCamera(this);
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.input.keyboard?.on('keydown-ESC', () => this.leave());
    const onResize = (): void => {
      if (!this.ready) return;
      // lay the card out again for the new size
      this.tweens.killAll();
      this.rings.clear();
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
    this.page = 1;
    this.tweens.killAll();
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

  /** Act II's two pages: the sweep over Harrow, then the Long Dark. */
  private buildActTwo(): void {
    const { w, h } = viewSize(this);
    const id = this.page === 0 ? 'cliffhanger' : 'tbc';
    const key = storyKeys.actTwoEnding(id);
    this.useArt(key);
    const L = actTwoEndingLayout(w, h, DPR);
    this.add
      .image(L.x, L.y, key)
      .setOrigin(0, 0)
      .setDisplaySize(ENDING.w * L.k, ENDING.h * L.k);
    const cx = L.text.x + L.text.w / 2;
    const title = this.add
      .text(
        cx,
        L.text.y,
        t(this.page === 0 ? 'campaign.act2.ending.title' : 'campaign.act2.ending.tbc'),
        {
          fontFamily: FONT_DISPLAY,
          fontStyle: 'bold',
          fontSize: fontPx(30),
          color: '#e9f4f4',
          align: 'center',
          wordWrap: { width: L.text.w },
        },
      )
      .setOrigin(0.5, 0)
      .setResolution(DPR);
    const words = this.add
      .text(
        cx,
        title.y + title.height + 12,
        t(this.page === 0 ? 'campaign.act2.ending.text' : 'campaign.act2.ending.tbc.text'),
        {
          fontFamily: FONT_MONO,
          fontSize: fontPx(13),
          color: COLORS.text,
          align: 'center',
          wordWrap: { width: L.text.w },
          stroke: '#04060a',
          strokeThickness: 3,
        },
      )
      .setOrigin(0.5, 0)
      .setResolution(DPR);
    const next = new Button(this, w / 2, h - 44, {
      labelKey: this.page === 0 ? 'ui.act2.end.continue' : 'ui.story.back',
      fontSize: 15,
      minWidth: 160,
      primary: this.page === 0,
      onClick: () => (this.page === 0 ? this.turnPage() : this.leave()),
    });
    if (!reducedMotion()) {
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
    const L = endingLayout(w, h);
    this.useArt(storyKeys.ending);
    this.add
      .image(L.x, L.y, storyKeys.ending)
      .setOrigin(0, 0)
      .setDisplaySize(ENDING.w * L.k, ENDING.h * L.k);
    const word = this.add
      .text(L.text.x + L.text.w / 2, L.text.y, t('campaign.ending.word'), {
        fontFamily: FONT_DISPLAY,
        fontStyle: 'bold',
        fontSize: fontPx(Math.round(44 * Math.min(1.3, L.k))),
        color: '#e9f4f4',
        letterSpacing: 8,
      })
      .setOrigin(0.5, 0)
      .setResolution(DPR)
      .setAlpha(0);
    const lines = this.add
      .text(L.text.x + L.text.w / 2, word.y + word.height + 14, t('campaign.ending.text'), {
        fontFamily: FONT_MONO,
        fontSize: fontPx(13),
        color: COLORS.text,
        align: 'center',
        wordWrap: { width: L.text.w },
      })
      .setOrigin(0.5, 0)
      .setResolution(DPR)
      .setAlpha(0);
    const begin = this.data0.canBegin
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
    motionTween(this, { targets: lines, alpha: 1, duration: 1600, delay: 2200 });
    motionTween(this, {
      targets: begin ? [tbc, begin, back] : [tbc, back],
      alpha: 1,
      duration: 1400,
      delay: 4000,
    });
    this.core = L.core;
    this.ready = true;
  }

  private core = { x: 0, y: 0 };
  private ready = false;

  private leave(): void {
    if (this.data0.from === 'Colony') this.scene.start('Colony', { slot: this.data0.slot ?? 0 });
    else this.scene.start('Title');
  }

  update(time: number): void {
    // the pulse rings are a loop: none while motion is reduced
    if (!this.ready || this.data0.act === 2 || reducedMotion() || time < this.nextRing) return;
    this.nextRing = time + RING_EVERY_MS;
    const { w, h } = viewSize(this);
    const k = endingLayout(w, h).k;
    const ring = this.add
      .image(this.core.x, this.core.y, storyKeys.pulseRing)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.8);
    const base = (PULSE_RING.w * k) / ring.width; // nominal size on screen at scale 1
    ring.setScale(0.2 * base, 0.2 * base * 0.45);
    this.rings.add(ring);
    motionTween(this, {
      targets: ring,
      scaleX: 3 * base,
      scaleY: 3 * base * 0.45,
      alpha: 0,
      duration: RING_LIFE_MS,
      ease: 'Sine.easeOut',
      onComplete: () => {
        this.rings.delete(ring);
        ring.destroy();
      },
    });
  }
}
