/**
 * The sky lives OUTSIDE the WebGL canvas: a static 2D canvas behind the (transparent) game canvas.
 * Full-screen opaque quads are the dominant cost on weak GPUs, so the sky (with the vignette baked
 * in) is drawn once per viewport size and never touched by Phaser's per-frame render.
 */
let host: HTMLCanvasElement | null = null;

function element(): HTMLCanvasElement {
  if (host) return host;
  const el = document.createElement('canvas');
  el.id = 'backdrop';
  el.setAttribute('aria-hidden', 'true');
  document.body.insertBefore(el, document.body.firstChild);
  host = el;
  return el;
}

/** Backing-store scale of the static layer: independent of the (adaptive) game DPR, never above 2. */
export function backdropDpr(): number {
  return Math.min(2, Math.max(1, window.devicePixelRatio || 1));
}

/** Show a pre-rendered canvas (already sized w*dpr by h*dpr) as the page backdrop. */
export function setBackdropCanvas(src: HTMLCanvasElement): void {
  const el = element();
  el.width = src.width;
  el.height = src.height;
  el.getContext('2d')?.drawImage(src, 0, 0);
}

/** Scale a pre-rendered image to cover a w*h CSS viewport (centred crop, bottom-weighted), at the given dpr. */
export function coverFit(
  src: HTMLCanvasElement,
  w: number,
  h: number,
  dpr: number,
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.round(w * dpr);
  out.height = Math.round(h * dpr);
  const k = Math.max(out.width / src.width, out.height / src.height);
  const dw = src.width * k;
  const dh = src.height * k;
  const g = out.getContext('2d') as CanvasRenderingContext2D;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, (out.width - dw) / 2, (out.height - dh) * 0.7, dw, dh);
  return out;
}
