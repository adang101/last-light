/**
 * 2D painters for Act I's story pieces on the war table (M3e): the story-mission beacon (shared by the 3D
 * bake and the placeholder) and the placeholder's flat story sites (the 3D bake renders those in
 * src/game/art3d/eden/story). Conventions as in ./missionDecals: a context with an identity transform, `s` px
 * per nominal px, the whole MODEL frame drawn, no randomness.
 */
import { MODEL, SQUASH, STORY_INK, type StorySite } from './art';
import { css } from './decals';

type Ctx = CanvasRenderingContext2D;

function circle(g: Ctx, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
}

/** A four-point star centred at (x, y), outer radius r. */
function star(g: Ctx, x: number, y: number, r: number): void {
  const k = r * 0.3;
  g.beginPath();
  g.moveTo(x, y - r);
  g.quadraticCurveTo(x + k * 0.4, y - k * 0.4, x + r, y);
  g.quadraticCurveTo(x + k * 0.4, y + k * 0.4, x, y + r);
  g.quadraticCurveTo(x - k * 0.4, y + k * 0.4, x - r, y);
  g.quadraticCurveTo(x - k * 0.4, y - k * 0.4, x, y - r);
  g.closePath();
}

/** MODEL. The next story mission: white-gold ground ring, a light column and a star badge above. */
export function paintStoryBeacon(g: Ctx, s: number): void {
  const ink = STORY_INK;
  const { x: ax, y: ay } = MODEL.anchor;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  // Ground: two rings (the inner one dotted) and a soft glow, squashed onto the hex top.
  g.save();
  g.translate(ax, ay);
  g.scale(1, SQUASH);
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 36);
  glow.addColorStop(0, css(ink, 0.4));
  glow.addColorStop(1, css(ink, 0));
  g.fillStyle = glow;
  circle(g, 0, 0, 36);
  g.fill();
  circle(g, 0, 0, 36);
  g.strokeStyle = css(ink, 0.22);
  g.lineWidth = 7;
  g.stroke();
  g.strokeStyle = css(0xfff6e0, 1);
  g.lineWidth = 2;
  g.stroke();
  circle(g, 0, 0, 25);
  g.setLineDash([2, 5]);
  g.lineCap = 'round';
  g.strokeStyle = css(ink, 0.85);
  g.lineWidth = 2;
  g.stroke();
  g.setLineDash([]);
  g.restore();
  // The column, narrowing upward.
  const top = 26;
  const col = g.createLinearGradient(0, ay, 0, top);
  col.addColorStop(0, css(ink, 0.6));
  col.addColorStop(1, css(ink, 0.04));
  g.fillStyle = col;
  g.beginPath();
  g.moveTo(ax - 9, ay);
  g.lineTo(ax - 3, top);
  g.lineTo(ax + 3, top);
  g.lineTo(ax + 9, ay);
  g.closePath();
  g.fill();
  g.fillStyle = css(0xffffff, 0.6);
  g.fillRect(ax - 0.8, top, 1.6, ay - top);
  // The badge: a dark disc with a gold rim and a white-gold star; a halo behind.
  const by = 19;
  const halo = g.createRadialGradient(ax, by, 4, ax, by, 22);
  halo.addColorStop(0, css(ink, 0.5));
  halo.addColorStop(1, css(ink, 0));
  g.fillStyle = halo;
  circle(g, ax, by, 22);
  g.fill();
  circle(g, ax, by, 12.5);
  g.fillStyle = 'rgba(24,18,8,0.9)';
  g.fill();
  g.lineWidth = 2.2;
  g.strokeStyle = css(ink, 1);
  g.stroke();
  star(g, ax, by, 9);
  g.fillStyle = css(0xfff6e0, 1);
  g.fill();
  // Two small sparks off the badge.
  for (const [dx, dy, r] of [
    [15, -8, 2.6],
    [-14, 9, 2],
  ] as const) {
    star(g, ax + dx, by + dy, r);
    g.fillStyle = css(ink, 0.9);
    g.fill();
  }
  g.restore();
}

// --- placeholder story sites ------------------------------------------------------------------------------
function groundShadow(g: Ctx, w: number): void {
  const { x, y } = MODEL.anchor;
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(x + 3, y + 2, w, w * SQUASH * 0.7, 0, 0, Math.PI * 2);
  g.fill();
}

/** MODEL. A flat stand-in for a story site (the placeholder source). */
export function paintStorySiteFlat(g: Ctx, s: number, id: StorySite): void {
  const { x: ax, y: ay } = MODEL.anchor;
  g.save();
  g.setTransform(s, 0, 0, s, 0, 0);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (id === 'escape_pod') {
    groundShadow(g, 30);
    // The furrow it ploughed, then the tilted capsule with its orange band and open hatch.
    g.fillStyle = 'rgba(28,22,18,0.8)';
    g.beginPath();
    g.ellipse(ax - 14, ay + 2, 30, 7, -0.25, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(ax + 4, ay - 10);
    g.rotate(-0.35);
    g.fillStyle = '#8b96a1';
    g.beginPath();
    g.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c0622c';
    g.fillRect(-4, -12, 6, 24);
    g.fillStyle = '#2a3038';
    g.fillRect(8, -6, 8, 9);
    g.restore();
    g.fillStyle = '#ff7a3a';
    circle(g, ax + 18, ay - 34, 3);
    g.fill();
    g.strokeStyle = '#434c57';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(ax + 18, ay - 31);
    g.lineTo(ax + 14, ay - 16);
    g.stroke();
  } else if (id === 'lander_wreck') {
    groundShadow(g, 40);
    g.fillStyle = 'rgba(28,22,18,0.8)';
    g.beginPath();
    g.ellipse(ax, ay + 2, 40, 10, 0.1, 0, Math.PI * 2);
    g.fill();
    // Two hull halves, a torn wing and a fire.
    g.fillStyle = '#6c7886';
    g.beginPath();
    g.moveTo(ax - 38, ay - 2);
    g.lineTo(ax - 30, ay - 22);
    g.lineTo(ax - 6, ay - 24);
    g.lineTo(ax - 2, ay - 4);
    g.closePath();
    g.fill();
    g.fillStyle = '#5e646a';
    g.beginPath();
    g.moveTo(ax + 6, ay + 2);
    g.lineTo(ax + 10, ay - 18);
    g.lineTo(ax + 34, ay - 12);
    g.lineTo(ax + 36, ay + 4);
    g.closePath();
    g.fill();
    g.fillStyle = '#434c57';
    g.beginPath();
    g.moveTo(ax - 10, ay - 20);
    g.lineTo(ax + 2, ay - 44);
    g.lineTo(ax + 8, ay - 40);
    g.lineTo(ax - 2, ay - 18);
    g.closePath();
    g.fill();
    g.fillStyle = '#ff7a3a';
    g.beginPath();
    g.moveTo(ax - 2, ay - 2);
    g.quadraticCurveTo(ax + 2, ay - 16, ax + 4, ay - 22);
    g.quadraticCurveTo(ax + 8, ay - 12, ax + 8, ay - 2);
    g.closePath();
    g.fill();
  } else {
    // Canyon walls left and right, a row of pylons and the teal fence, the spire with its red eye.
    groundShadow(g, 44);
    g.fillStyle = '#6e5a4a';
    g.beginPath();
    g.moveTo(ax - 58, ay + 10);
    g.lineTo(ax - 54, ay - 36);
    g.lineTo(ax - 36, ay - 30);
    g.lineTo(ax - 30, ay + 6);
    g.closePath();
    g.moveTo(ax + 58, ay + 10);
    g.lineTo(ax + 52, ay - 40);
    g.lineTo(ax + 34, ay - 32);
    g.lineTo(ax + 30, ay + 6);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(47,224,204,0.8)';
    g.lineWidth = 1.5;
    for (const y of [-10, -18]) {
      g.beginPath();
      g.moveTo(ax - 28, ay + y);
      g.lineTo(ax + 28, ay + y);
      g.stroke();
    }
    g.fillStyle = '#9a84b4';
    for (const x of [-26, -14, 14, 26]) {
      g.beginPath();
      g.moveTo(ax + x - 3, ay);
      g.lineTo(ax + x, ay - 26);
      g.lineTo(ax + x + 3, ay);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#c4b6d2';
    g.beginPath();
    g.moveTo(ax - 6, ay + 2);
    g.lineTo(ax, ay - 56);
    g.lineTo(ax + 6, ay + 2);
    g.closePath();
    g.fill();
    g.fillStyle = '#ff4636';
    circle(g, ax, ay - 38, 2.6);
    g.fill();
  }
  g.restore();
}
