/**
 * The Act I ending: the fallen Sentinel in the quiet night, its pulse spreading as rings, one word and "to be
 * continued". Reached after the last story fight and replayable from the title. Every word is a string key.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { Button } from '../ui/Button';
import { DPR, setupCamera, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, FONT_MONO } from '../ui/theme';
import { PULSE_RING, storyKeys } from './art';
import { ENDING } from './art';
import { endingLayout } from './endingLayout';
import { storyArt } from './artSource';

const RING_EVERY_MS = 1400;
const RING_LIFE_MS = 4200;

export interface EndingData {
  /** The scene to go back to. */
  from?: 'Colony' | 'Title';
  slot?: number;
}

export class EndingScene extends Phaser.Scene {
  private data0: EndingData = {};
  private nextRing = 0;
  private rings = new Set<Phaser.GameObjects.Image>();

  constructor() {
    super('Ending');
  }

  init(data: EndingData): void {
    this.data0 = data ?? {};
    this.nextRing = 0;
    this.rings = new Set();
    this.ready = false;
    this.core = { x: 0, y: 0 };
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
    this.events.once('shutdown', () => this.scale.off('resize', onResize));
    void storyArt.load(this, DPR).then(() => {
      if (this.sys.isActive()) this.build();
    });
  }

  private build(): void {
    const { w, h } = viewSize(this);
    const L = endingLayout(w, h);
    this.add
      .image(L.x, L.y, storyKeys.ending)
      .setOrigin(0, 0)
      .setDisplaySize(ENDING.w * L.k, ENDING.h * L.k);
    const word = this.add
      .text(L.text.x + L.text.w / 2, L.text.y, t('campaign.ending.word'), {
        fontFamily: FONT_DISPLAY,
        fontStyle: 'bold',
        fontSize: `${Math.round(44 * Math.min(1.3, L.k))}px`,
        color: '#e9f4f4',
        letterSpacing: 8,
      })
      .setOrigin(0.5, 0)
      .setResolution(DPR)
      .setAlpha(0);
    const lines = this.add
      .text(L.text.x + L.text.w / 2, word.y + word.height + 14, t('campaign.ending.text'), {
        fontFamily: FONT_MONO,
        fontSize: '13px',
        color: COLORS.text,
        align: 'center',
        wordWrap: { width: L.text.w },
      })
      .setOrigin(0.5, 0)
      .setResolution(DPR)
      .setAlpha(0);
    const tbc = this.add
      .text(w / 2, h - 96, t('campaign.ending.tbc'), {
        fontFamily: FONT_DISPLAY,
        fontSize: '18px',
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
    this.tweens.add({ targets: word, alpha: 1, duration: 1800, delay: 600 });
    this.tweens.add({ targets: lines, alpha: 1, duration: 1600, delay: 2200 });
    this.tweens.add({ targets: [tbc, back], alpha: 1, duration: 1400, delay: 4000 });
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
    if (!this.ready || time < this.nextRing) return;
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
    this.tweens.add({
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
