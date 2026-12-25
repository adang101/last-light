/**
 * Hold the Landfall's night over a battle (M3e): the grade laid across the board, a few flare pools that gutter, and
 * two searchlight beams from the base that sweep. Drawn under the HUD, over the board; it takes no input. A scene that
 * has no story art loaded (a battle started on its own) gets nothing.
 */
import Phaser from 'phaser';
import { LANDFALL_NIGHT, NIGHT_BEAM, NIGHT_FLARE, storyKeys } from './art';
import { wave } from '../motion';

const FLARES = [
  { x: 0.28, y: 0.4, phase: 0 },
  { x: 0.7, y: 0.3, phase: 1.7 },
  { x: 0.5, y: 0.62, phase: 3.1 },
] as const;

export class NightFx {
  private readonly grade: Phaser.GameObjects.Image;
  private readonly flares: Phaser.GameObjects.Image[] = [];
  private readonly beams: Phaser.GameObjects.Image[] = [];
  private w = 0;

  constructor(scene: Phaser.Scene) {
    const depth = 900;
    this.grade = scene.add
      .image(0, 0, storyKeys.nightGrade)
      .setOrigin(0, 0)
      .setDepth(depth)
      .setAlpha(LANDFALL_NIGHT.gradeAlpha);
    for (let i = 0; i < FLARES.length; i++) {
      this.flares.push(
        scene.add
          .image(0, 0, storyKeys.nightFlare)
          .setDepth(depth + 1)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(LANDFALL_NIGHT.flareTint)
          .setAlpha(0.5),
      );
    }
    for (let i = 0; i < 2; i++) {
      this.beams.push(
        scene.add
          .image(0, 0, storyKeys.nightBeam)
          .setOrigin(NIGHT_BEAM.origin.x / NIGHT_BEAM.w, NIGHT_BEAM.origin.y / NIGHT_BEAM.h)
          .setDepth(depth + 1)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(LANDFALL_NIGHT.beamTint)
          .setAlpha(0.35),
      );
    }
  }

  /** A battle that was started without the story art has no night images to show. */
  static available(scene: Phaser.Scene): boolean {
    return scene.textures.exists(storyKeys.nightGrade);
  }

  layout(w: number, h: number): void {
    this.w = w;
    this.grade.setDisplaySize(w, h);
    this.flares.forEach((f, i) => {
      const d = FLARES[i]!;
      f.setPosition(w * d.x, h * d.y).setDisplaySize(NIGHT_FLARE.w * 1.4, NIGHT_FLARE.h * 1.4);
    });
    this.beams.forEach((b, i) => {
      b.setPosition(w * (i === 0 ? 0.12 : 0.88), h * 0.96).setDisplaySize(
        NIGHT_BEAM.w * 1.3,
        NIGHT_BEAM.h * 1.3,
      );
    });
  }

  update(time: number): void {
    if (this.w === 0) return;
    this.flares.forEach((f, i) => {
      const d = FLARES[i]!;
      // still: the grade stays, the flares burn steady and the beams rest at their angle
      f.setAlpha(0.42 + 0.2 * wave(time, 260, d.phase) * wave(time, 910, d.phase));
    });
    this.beams.forEach((b, i) => {
      const sweep = wave(time, 2600, i * 2.4);
      b.setAngle((i === 0 ? 18 : -18) + sweep * 22);
    });
  }

  destroy(): void {
    this.grade.destroy();
    for (const o of [...this.flares, ...this.beams]) o.destroy();
  }
}
