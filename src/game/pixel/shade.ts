/**
 * Shading a unit may ask of the rig on top of its light bands (rig.ts `RenderOpts.shade`; off unless a unit's spec
 * turns it on, so props, rooms and icons are untouched). Everything stays a whole tone step: hard shadows, no blends.
 *
 * - cast shadows: a plate, a crest or a chin that stands between a surface and the light (upper left, toward the
 *   viewer) drops it a tone, which is what lifts layered armour off the frame beneath it;
 * - depth: what lies on the far side of the body drops a tone, so the far leg and arm never merge with the near ones.
 */
import { CAM_DIR, ISO_CAM, dot, sd, type Prim, type V3 } from './rig';

export interface ShadeSpec {
  /** Tones a cast shadow drops (default 1). */
  cast?: number;
  /** How far a blocker reaches, in model units (default 16). */
  reach?: number;
  /** Depth past the model's middle, in model units, at which the far side drops a tone (absent: never). */
  far?: number;
}

/** The Aegis finish: deep shade under the plates, the far side down a tone, the brightest tone for edges only. */
export const AEGIS_SHADE: ShadeSpec = { cast: 1, reach: 18, far: 7 };
export const SHELL_BANDS: readonly number[] = [-0.12, 0.28, 0.62, 0.86];

/** The Pale finish: the same shadows, harder: bone is dull until an edge catches the light. */
export const PALE_SHADE: ShadeSpec = { cast: 1, reach: 14, far: 6 };
export const BONE_BANDS: readonly number[] = [-0.06, 0.4, 0.8, 0.97];

/** The shading function for a set of primitives. */
export function shadeOf(
  prims: readonly Prim[],
  s: ShadeSpec,
  light: V3 = ISO_CAM.light,
  dir: V3 = CAM_DIR,
): (w: V3, prim: Prim, tone: number) => number {
  const drop = s.cast ?? 1;
  const reach = s.reach ?? 16;
  const solid = prims
    .filter((p) => !p.cut && p.glow === undefined)
    .map((p) => {
      const t =
        p.endScale === undefined ? [1] : typeof p.endScale === 'number' ? [p.endScale] : p.endScale;
      const k = Math.max(1, ...t);
      const r =
        p.shape === 'cap'
          ? p.size[0] * k + p.size[1]
          : Math.hypot(p.size[0] * k, p.size[1] * k, p.size[2]);
      return { p, r };
    });
  /** The middle of the body, in depth, on the ground plane (a tall body is not "far" at its feet). */
  const flat: V3 = [dir[0], dir[1], 0];
  const blocked = (w: V3, self: Prim): boolean => {
    for (const { p, r } of solid) {
      if (p.part === self.part) continue;
      const v: V3 = [p.c[0] - w[0], p.c[1] - w[1], p.c[2] - w[2]];
      const along = dot(v, light);
      if (along < -r || along - r > reach) continue;
      if (dot(v, v) - along * along > r * r) continue;
      let t = 0.9;
      for (let i = 0; i < 14 && t < reach; i++) {
        const d = sd(p, [w[0] + light[0] * t, w[1] + light[1] * t, w[2] + light[2] * t]);
        if (d < 0.05) return true;
        t += Math.max(d, 0.25);
      }
    }
    return false;
  };
  return (w, prim, tone) => {
    let tn = tone;
    const lo = prim.lo ?? 1;
    if (drop > 0 && tn > lo && blocked(w, prim)) tn -= drop;
    if (s.far !== undefined && dot(w, flat) > s.far) tn -= 1;
    return Math.max(lo, tn);
  };
}
