/** Small Canvas 2D helpers for the painted story art (the portraits, the night look). */
type Ctx = CanvasRenderingContext2D;

export function rgba(c: number, a = 1): string {
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
}

/** A soft radial glow. */
export function glow(g: Ctx, x: number, y: number, r: number, c: number, a = 1): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, rgba(c, a));
  grad.addColorStop(1, rgba(c, 0));
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
