import Phaser from 'phaser';
import { ambienceAllowed, ambienceCount } from '../ui/display';
import { reducedMotion, wave } from '../motion';

interface Mote {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  base: number;
  phase: number;
  ember: boolean;
}

/**
 * Drifting dust and a few embers over the battlefield (screen space, additive, very low alpha).
 * A fixed pool of images, so it costs almost nothing; absent entirely under reduce-motion.
 */
export class Ambience {
  private readonly motes: Mote[] = [];
  private w = 0;
  private h = 0;
  private last = 0;
  private enabled: boolean;

  constructor(scene: Phaser.Scene, count = 26) {
    this.enabled = ambienceAllowed();
    if (!this.enabled) return;
    count = ambienceCount(Math.min(count, 18));
    for (let i = 0; i < count; i++) {
      const ember = i % 5 === 0;
      const size = ember ? 0.05 + Math.random() * 0.04 : 0.07 + Math.random() * 0.12;
      const img = scene.add
        .image(0, 0, 'fx_glow')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(ember ? 0xff8a3a : 0xe9a877)
        .setScale(size)
        .setDepth(850);
      this.motes.push({
        img,
        x: Math.random(),
        y: Math.random(),
        vx: 6 + Math.random() * 10,
        vy: ember ? -(6 + Math.random() * 8) : -1 + Math.random() * 3,
        base: ember ? 0.7 : 0.1 + Math.random() * 0.14,
        phase: Math.random() * 6.28,
        ember,
      });
    }
  }

  /** Drop every mote (quality fallback). */
  disable(): void {
    this.enabled = false;
    for (const m of this.motes) m.img.destroy();
    this.motes.length = 0;
  }

  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
  }

  update(timeMs: number): void {
    if (!this.enabled || this.w === 0) return;
    // reduced motion hides the motes, and they come back when it is switched off (M4h)
    const still = reducedMotion();
    for (const m of this.motes) m.img.setVisible(!still);
    if (still) return;
    const dt = this.last === 0 ? 0 : Math.min(0.05, (timeMs - this.last) / 1000);
    this.last = timeMs;
    for (const m of this.motes) {
      m.x += (m.vx * dt) / this.w;
      m.y += (m.vy * dt) / this.h;
      if (m.x > 1.04) m.x = -0.04;
      if (m.y < -0.04) m.y = 1.04;
      if (m.y > 1.04) m.y = -0.04;
      const tw = 0.6 + 0.4 * wave(timeMs, m.ember ? 280 : 900, m.phase);
      m.img.setPosition(m.x * this.w, m.y * this.h).setAlpha(m.base * tw);
    }
  }
}
