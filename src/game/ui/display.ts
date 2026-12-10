import Phaser from 'phaser';

/**
 * Backing-store scale. Phaser's RESIZE mode renders at 1 canvas pixel per CSS pixel, which is soft on
 * phones and retina screens. Instead the game canvas is DPR times larger than its CSS box (zoom 1/DPR),
 * and every scene's main camera is zoomed by DPR with its origin at the top-left, so scene code keeps
 * working in CSS pixels. Capped at 2: a 3x canvas costs fill-rate on mid-range phones for little gain.
 */
function pickDpr(): number {
  if (typeof window === 'undefined') return 1;
  // ?dpr=1 forces a cheaper backing store on slow devices.
  const forced = Number(new URLSearchParams(window.location.search).get('dpr'));
  if (Number.isFinite(forced) && forced >= 1 && forced <= 3) return forced;
  return Math.min(2, Math.max(1, window.devicePixelRatio || 1));
}

export const DPR = pickDpr();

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
