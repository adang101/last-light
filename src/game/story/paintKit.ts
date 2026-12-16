/**
 * Small painting helpers for the story art (cards, the ending, the night look): colours, a seeded random
 * source, star fields, layered ridge silhouettes, glows, and tiny figure silhouettes. All deterministic.
 */
type Ctx = CanvasRenderingContext2D;

export function rgba(c: number, a = 1): string {
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
}

/** Linear mix of two colours (t = 0 gives a). */
export function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => {
    const x = (a >> s) & 255;
    const y = (b >> s) & 255;
    return Math.round(x + (y - x) * t) << s;
  };
  return ch(16) | ch(8) | ch(0);
}

/** mulberry32: a seeded random source in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A vertical sky gradient through the given stops (top to bottom). */
export function sky(g: Ctx, w: number, h: number, stops: readonly [number, number][]): void {
  const grad = g.createLinearGradient(0, 0, 0, h);
  for (const [t, c] of stops) grad.addColorStop(t, rgba(c));
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
}

/** Scattered stars over a region, fading towards its bottom. */
export function stars(
  g: Ctx,
  seed: number,
  x: number,
  y: number,
  w: number,
  h: number,
  n: number,
  alpha = 1,
): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const sx = x + r() * w;
    const t = r();
    const sy = y + t * t * h;
    const big = r() < 0.08;
    g.fillStyle = rgba(big ? 0xfff4dc : 0xcfe0ff, alpha * (1 - t * 0.8) * (0.4 + r() * 0.6));
    g.fillRect(sx, sy, big ? 1.6 : 1, big ? 1.6 : 1);
  }
}

/** A soft radial glow. */
export function glow(g: Ctx, x: number, y: number, r: number, c: number, a = 1): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, rgba(c, a));
  grad.addColorStop(1, rgba(c, 0));
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

/**
 * A ridge silhouette filled down to `bottom`: a jagged skyline from x0 to x1 around `base`, rising by up to
 * `amp`, with `n` points; `shape(t)` (0..1 across) lifts parts of it (e.g. canyon walls at the sides).
 */
export function ridge(
  g: Ctx,
  seed: number,
  x0: number,
  x1: number,
  base: number,
  amp: number,
  bottom: number,
  fill: string | CanvasGradient,
  n = 24,
  shape: (t: number) => number = () => 0,
): void {
  const r = rng(seed);
  g.beginPath();
  g.moveTo(x0, bottom);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t;
    const y = base - shape(t) - r() * amp;
    g.lineTo(x, y);
    // Flat tops and steps, like the canyon's layered rock.
    if (i < n && r() < 0.35) g.lineTo(x + ((x1 - x0) / n) * 0.6, y);
  }
  g.lineTo(x1, bottom);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

/** A soldier silhouette standing at (x, y) (feet), `h` px tall, facing right (dir 1) or left (-1). */
export function trooper(
  g: Ctx,
  x: number,
  y: number,
  h: number,
  fill: string,
  dir = 1,
  rifle = true,
): void {
  const u = h / 10;
  g.save();
  g.translate(x, y);
  g.scale(dir, 1);
  g.fillStyle = fill;
  g.strokeStyle = fill;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // Legs, torso with pack, helmet.
  g.lineWidth = u * 1.3;
  g.beginPath();
  g.moveTo(-u * 0.8, 0);
  g.lineTo(-u * 0.5, -u * 4);
  g.moveTo(u * 0.9, 0);
  g.lineTo(u * 0.4, -u * 4);
  g.stroke();
  g.beginPath();
  g.roundRect(-u * 1.5, -u * 7.6, u * 3, u * 4, u * 0.8);
  g.fill();
  g.beginPath();
  g.roundRect(-u * 2.4, -u * 7.2, u * 1.4, u * 3, u * 0.5);
  g.fill();
  g.beginPath();
  g.ellipse(0, -u * 8.6, u * 1.35, u * 1.25, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(-u * 1.4, -u * 8.7, u * 2.9, u * 0.5);
  if (rifle) {
    g.lineWidth = u * 0.6;
    g.beginPath();
    g.moveTo(-u * 0.6, -u * 5.8);
    g.lineTo(u * 3.4, -u * 6.6);
    g.stroke();
    g.lineWidth = u * 0.9;
    g.beginPath();
    g.moveTo(u * 0.8, -u * 6.4);
    g.lineTo(u * 0.2, -u * 4.9);
    g.stroke();
  }
  g.restore();
}

/** A flashlight / helmet-lamp cone from (x, y) towards angle `a`, length `len`. */
export function lampCone(
  g: Ctx,
  x: number,
  y: number,
  a: number,
  len: number,
  spread: number,
  c: number,
  alpha: number,
): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, len);
  grad.addColorStop(0, rgba(c, alpha));
  grad.addColorStop(1, rgba(c, 0));
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, len, a - spread, a + spread);
  g.closePath();
  g.fill();
}

/** Fades the bottom `h` px of a w x H frame to near-black (the title band). */
export function bottomFade(g: Ctx, w: number, H: number, h: number, a = 0.92): void {
  const grad = g.createLinearGradient(0, H - h, 0, H);
  grad.addColorStop(0, 'rgba(6,8,12,0)');
  grad.addColorStop(0.45, `rgba(6,8,12,${a * 0.75})`);
  grad.addColorStop(1, `rgba(6,8,12,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, H - h, w, h);
}

/** A film grain of faint dots, to keep big gradients from banding. */
export function grain(g: Ctx, seed: number, w: number, h: number, n: number, a = 0.05): void {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.4})`;
    g.fillRect(r() * w, r() * h, 1, 1);
  }
}

/** A vignette: darkens the frame's edges. */
export function vignette(g: Ctx, w: number, h: number, c = 0x05070b, a = 0.6): void {
  const grad = g.createRadialGradient(
    w / 2,
    h * 0.45,
    Math.min(w, h) * 0.3,
    w / 2,
    h / 2,
    h * 0.75,
  );
  grad.addColorStop(0, rgba(c, 0));
  grad.addColorStop(1, rgba(c, a));
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
}
