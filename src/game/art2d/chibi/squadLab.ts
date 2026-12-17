/**
 * Dev lab for the battle figures (`art-lab.html?chibi=squad` and `?chibi=vael`): every class or Vael kind in all
 * 8 facings x idle and aim, the downed frames, at 2x and 1x board zoom, and a lineup at hero size.
 *   &only=rifleman   one kind (or a comma list)        &s=3   bigger frames        &hero=1   only the lineup
 */
import type { Ctx } from './geom';
import { BATTLE_FRAME, DOWNED_FACINGS, FACINGS, paintUnitFrame, type UnitKind } from './battle';
import { SOLDIER_KINDS, paintSoldier, type SoldierKind } from './soldier';
import { VAEL_KINDS, paintVael, type VaelKind } from './vael';

const BG = '#4a4a40';
const PANEL = '#5a5a4c';
const TXT = '#f0ead8';
type G = CanvasRenderingContext2D;

function ground(g: G, x: number, y: number, w: number, h: number): void {
  g.fillStyle = PANEL;
  g.fillRect(x, y, w, h);
}

function row(
  g: G,
  kind: UnitKind,
  state: 'idle' | 'aim' | 'downed',
  x: number,
  y: number,
  s: number,
): void {
  const n = state === 'downed' ? DOWNED_FACINGS : FACINGS;
  for (let i = 0; i < n; i++) {
    paintUnitFrame(g as Ctx, kind, state, i, x + i * BATTLE_FRAME.w * s, y, s);
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.strokeRect(
      x + i * BATTLE_FRAME.w * s + 0.5,
      y + 0.5,
      BATTLE_FRAME.w * s - 1,
      BATTLE_FRAME.h * s - 1,
    );
  }
}

export function squadLab(out: HTMLElement, params: URLSearchParams): void {
  const t0 = performance.now();
  const vael = params.get('chibi') === 'vael';
  const only = params.get('only')?.split(',');
  const s2 = Number(params.get('s') ?? 2);
  const kinds: UnitKind[] = (vael ? [...VAEL_KINDS] : [...SOLDIER_KINDS]).filter(
    (k) => !only || only.includes(k),
  );
  const canvas = document.createElement('canvas');
  const W = 1900;
  const per = BATTLE_FRAME.h * s2 * 2 + BATTLE_FRAME.h * 0.9 + 44;
  const hero = 380;
  canvas.width = W;
  canvas.height = params.get('hero') ? hero + 30 : Math.ceil(kinds.length * per + hero + 40);
  const g = canvas.getContext('2d') as G;
  g.fillStyle = BG;
  g.fillRect(0, 0, W, canvas.height);
  g.font = '12px monospace';
  let y = 10;
  if (!params.get('hero')) {
    for (const k of kinds) {
      ground(g, 6, y, W - 12, per - 6);
      g.fillStyle = TXT;
      g.fillText(
        `${k}: idle (8 facings, 2x)   aim (8 facings, 2x)   downed (4, 2x)  |  1x: idle, aim, downed`,
        14,
        y + 14,
      );
      const fh = BATTLE_FRAME.h * s2;
      row(g, k, 'idle', 14, y + 20, s2);
      row(g, k, 'aim', 14 + BATTLE_FRAME.w * s2 * 8 + 10, y + 20, s2);
      row(g, k, 'downed', 14, y + 24 + fh, s2);
      const x1 = 14 + BATTLE_FRAME.w * s2 * 4 + 20;
      row(g, k, 'idle', x1, y + 24 + fh, 1);
      row(g, k, 'aim', x1 + BATTLE_FRAME.w * 8 + 14, y + 24 + fh, 1);
      row(g, k, 'downed', x1 + BATTLE_FRAME.w * 16 + 28, y + 24 + fh, 1);
      // facing labels
      g.fillStyle = TXT;
      const names = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];
      names.forEach((n, i) => g.fillText(n, 20 + i * BATTLE_FRAME.w * s2, y + 20 + fh - 4));
      y += per;
    }
  }
  // hero lineup: front 3/4 views, large
  ground(g, 6, y, W - 12, hero);
  g.fillStyle = TXT;
  g.fillText('lineup at hero size (front 3/4, idle; the Vael mixed in)', 14, y + 14);
  const all: Array<{ k: UnitKind; aim?: boolean }> = vael
    ? kinds.map((k) => ({ k }))
    : SOLDIER_KINDS.map((k, i) => ({ k, aim: i === 3 }));
  all.forEach((e, i) => {
    const cx = 160 + i * ((W - 300) / all.length);
    g.save();
    g.translate(cx, y + hero - 40);
    const sc = vael ? 3 : 2.6;
    if (SOLDIER_KINDS.includes(e.k as SoldierKind))
      paintSoldier(g as Ctx, e.k as SoldierKind, e.aim ? 'aim' : 'idle', 'front3q', 0, 0, sc);
    else paintVael(g as Ctx, e.k as VaelKind, 'idle', 'front3q', 0, 0, sc);
    g.restore();
  });
  out.appendChild(canvas);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
