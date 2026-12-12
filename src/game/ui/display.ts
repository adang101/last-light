import Phaser from 'phaser';
import { getQuality, isTouchPrimary } from '../settings';

/** Device-pixel-ratio caps: 2 on desktop and tablets with a mouse, 1.5 when a finger is the main pointer. */
const DPR_CAP_DESKTOP = 2;
const DPR_CAP_TOUCH = 1.5;
/** Quality ladder the automatic fallback steps down. */
export const DPR_STEPS = [2, 1.5, 1];

function queryParam(name: string): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(name);
}

/** True when ?dpr=N pins the backing-store scale (no automatic fallback then). */
export const DPR_FORCED =
  Number.isFinite(Number(queryParam('dpr'))) && Number(queryParam('dpr')) >= 1;

function dprCap(): number {
  return isTouchPrimary() ? DPR_CAP_TOUCH : DPR_CAP_DESKTOP;
}

/**
 * Backing-store scale. Phaser's RESIZE mode renders at 1 canvas pixel per CSS pixel, which is soft on
 * phones and retina screens. Instead the game canvas is DPR times larger than its CSS box (zoom 1/DPR),
 * and every scene's main camera is zoomed by DPR with its origin at the top-left, so scene code keeps
 * working in CSS pixels. Capped at 2 (1.5 on touch-first devices): fill-rate is the main cost. A saved
 * quality (from the FPS fallback) can only lower it; ?dpr=N overrides everything.
 */
function pickDpr(): number {
  if (typeof window === 'undefined') return 1;
  const forced = Number(queryParam('dpr'));
  if (DPR_FORCED && forced <= 3) return forced;
  let dpr = Math.min(dprCap(), Math.max(1, window.devicePixelRatio || 1));
  const saved = getQuality();
  if (saved) dpr = Math.min(dpr, saved.dpr);
  return dpr;
}

/** Live binding: the adaptive fallback may lower it while the game runs. */
export let DPR = pickDpr();

/** Ambient particles on? Off after the quality fallback tripped, or under ?ambience=0. */
export function ambienceAllowed(): boolean {
  if (queryParam('ambience') === '0') return false;
  return getQuality()?.ambience !== false;
}

/** Number of ambient motes: fewer on phones. */
export function ambienceCount(desktop: number): number {
  return isTouchPrimary() ? Math.ceil(desktop * 0.4) : desktop;
}

/** Lower the backing-store scale at runtime (canvas, zoom and every active camera). */
export function applyDpr(game: Phaser.Game, dpr: number): void {
  DPR = dpr;
  const parent = game.canvas.parentElement as HTMLElement | null;
  const w = Math.max(1, Math.round(parent?.clientWidth || window.innerWidth));
  const h = Math.max(1, Math.round(parent?.clientHeight || window.innerHeight));
  for (const scene of game.scene.getScenes(true)) scene.cameras.main.setZoom(dpr);
  game.scale.resize(w * dpr, h * dpr);
  game.scale.setZoom(1 / dpr);
  game.scale.updateScale();
}

/** Make a scene's main camera map CSS pixels to canvas pixels. Call first thing in create(). */
export function setupCamera(scene: Phaser.Scene): void {
  scene.cameras.main.setOrigin(0, 0).setZoom(DPR).setScroll(0, 0);
}

/** Scene size in CSS pixels. */
export function viewSize(scene: Phaser.Scene): { w: number; h: number } {
  return { w: scene.scale.width / DPR, h: scene.scale.height / DPR };
}

/** Pointer position in CSS pixels. */
export function pointerXY(p: { x: number; y: number }): { x: number; y: number } {
  return { x: p.x / DPR, y: p.y / DPR };
}
