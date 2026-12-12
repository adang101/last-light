import { resolveMood } from '../../shared/battle/mood';
import { biomeMapId, resolveArtBiome, setArtBiome, getArtBiome } from '../art/biome';
import { getLightMood, moodMapId, setLightMood } from '../art/lightMood';
import Phaser from 'phaser';
import { t } from '../../i18n';
import { createBackend } from '../../services/backend';
import { DEFAULT_SQUAD, parseMap, type TileType } from '../../shared/battle';
import type { MapDef } from '../../shared/battle';
import { getBattleMap, loadBattleMap } from '../battle/battleMap';
import { artKindFor, type ArtKind } from '../art/unitArt';
import { setArt } from '../art/provider';
import { generateFx, generateSheets } from '../art/textures';
import { DPR, setupCamera, viewSize } from '../ui/display';
import { HoloRect } from '../ui/holo';
import { COLORS, FONT_FAMILY } from '../ui/theme';

export const BACKEND_KEY = 'backend';
export const SESSION_KEY = 'session';
/** Longest the loading bar may wait for the 3D bake before the 2D art is used instead. */
const BAKE_TIMEOUT_MS = 90_000;

/** Registry key: 3D bake report ({ ms, fromCache, baked, frames }) or null when the 2D art path is in use. */
export const BAKE_KEY = 'bakeReport';

/** Unit kinds the battle needs (the squad plus every enemy on the map). */
export function battleKinds(map: MapDef = getBattleMap()): ArtKind[] {
  const kinds = new Set<ArtKind>();
  for (const m of DEFAULT_SQUAD) kinds.add(artKindFor(m.classId, 'player'));
  for (const pod of map.pods) for (const u of pod.units) kinds.add(artKindFor(u.defId, 'enemy'));
  return [...kinds];
}

/** Creates the backend, bakes (or restores) the 3D art behind a holographic loading bar, then hands off to the title. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    setupCamera(this);
    const label = this.add
      .text(0, 0, t('ui.boot.loading'), {
        fontFamily: FONT_FAMILY,
        fontSize: '16px',
        color: COLORS.textDim,
      })
      .setOrigin(0.5)
      .setResolution(DPR);
    const frame = new HoloRect(this, 'bar');
    const fill = this.add.graphics();
    let progress = 0;
    const BAR_W = 260;
    const BAR_H = 18;
    const center = () => {
      const v = viewSize(this);
      label.setPosition(v.w / 2, v.h / 2 - 22);
      frame.setPosition(v.w / 2 - BAR_W / 2, v.h / 2 + 2);
      frame.setSize(BAR_W, BAR_H);
      draw();
    };
    const draw = () => {
      const v = viewSize(this);
      fill.clear();
      fill.fillStyle(COLORS.holo, 0.85);
      fill.fillRect(v.w / 2 - BAR_W / 2 + 4, v.h / 2 + 6, (BAR_W - 8) * progress, BAR_H - 8);
      fill.fillStyle(0xffffff, 0.5);
      fill.fillRect(v.w / 2 - BAR_W / 2 + 4, v.h / 2 + 6, (BAR_W - 8) * progress, 2);
    };
    center();
    this.scale.on('resize', center);

    const backend = createBackend();
    this.registry.set(BACKEND_KEY, backend);
    const guest = backend
      .signInGuest()
      .then((session) => this.registry.set(SESSION_KEY, session))
      .catch((err: unknown) =>
        console.warn('[boot] guest sign-in failed, continuing offline', err),
      );

    generateFx(this);
    const q = new URLSearchParams(location.search);
    const want3d = q.get('art') !== '2d';
    // The map (hand-made, or generated from ?gen=) must be known before the 3D bake and the sky.
    const art = loadBattleMap(location.search)
      .catch((err: unknown) => {
        console.warn('[boot] map generation failed, using the default map', err);
        return loadBattleMap('');
      })
      .then((map) => {
        setLightMood(resolveMood(map, location.search));
        setArtBiome(resolveArtBiome(map, location.search));
        return want3d ? this.bake3d(map, (f) => ((progress = f), draw()), label) : false;
      });
    void Promise.all([guest, art]).then(([, ok]) => {
      if (!ok) {
        generateSheets(this);
        this.registry.set(BAKE_KEY, null);
      }
      this.scale.off('resize', center);
      this.scene.start('Title');
    });
  }

  /** Lazy-load the 3D art chunk and bake; resolves false when WebGL or the bake is unavailable. */
  private async bake3d(
    map: MapDef,
    onProgress: (f: number) => void,
    label: Phaser.GameObjects.Text,
  ): Promise<boolean> {
    try {
      let cancelled = false;
      const mod = await import('../art3d/provider3d');
      label.setText(t('ui.boot.forging'));
      const mood = getLightMood();
      const biome = getArtBiome();
      const grid = parseMap(map);
      // A bake that hangs or crawls must never trap the player on the loading bar: after the budget
      // the 2D art takes over and the late bake result (if any) is discarded.
      const timeout = new Promise<null>((resolve) =>
        window.setTimeout(() => {
          cancelled = true;
          console.warn('[boot] 3D bake timed out, using the 2D art');
          resolve(null);
        }, BAKE_TIMEOUT_MS),
      );
      const bake = mod.init3d(this.game, {
        cancelled: () => cancelled,
        mapId: biomeMapId(moodMapId(map.id, mood), biome),
        biome,
        tiles: grid.tiles as TileType[][],
        ...(map.surfaces ? { surfaces: map.surfaces } : {}),
        ...(map.buildings ? { buildings: map.buildings } : {}),
        dims: { w: grid.width, h: grid.height },
        kinds: battleKinds(map),
        focus: spawnCentre(map.soldierSpawns),
        dpr: DPR,
        viewport: { w: window.innerWidth, h: window.innerHeight },
        onProgress,
      });
      bake.catch(() => undefined);
      const res = await Promise.race([bake, timeout]);
      if (!res || cancelled) return false;
      setArt(res.provider);
      this.registry.set(BAKE_KEY, res.report);
      (window as unknown as Record<string, unknown>).__bake = res.report;
      return true;
    } catch (err) {
      console.warn('[boot] 3D bake failed, using the 2D art', err);
      return false;
    }
  }
}

/** Mean of the squad's spawn tiles: the 3D bake renders the ground chunks around it first. */
function spawnCentre(spawns: readonly { x: number; y: number }[]): { x: number; y: number } {
  const n = Math.max(1, spawns.length);
  return {
    x: spawns.reduce((a, p) => a + p.x, 0) / n,
    y: spawns.reduce((a, p) => a + p.y, 0) / n,
  };
}
