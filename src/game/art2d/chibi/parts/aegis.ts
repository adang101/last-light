/**
 * The M4b constructs of the Aegis (bible: Enemy roster) and the squad's Field Turret, as 3D primitive lists in the
 * Vael kit's language (`parts/vael.ts`): smooth pearl and violet shells with no hard edges, teal seams and eyes.
 *
 *  - Lancer (`sentry`): a slim digitigrade marksman with a long beam rifle and a hex shield gauntlet on its fore arm.
 *  - Stalker (`stalker`): a lean, hunched hunter on long digitigrade legs, two energy blades along its forearms.
 *    `cloak` is drawn by the painter (a ghost of the same parts).
 *  - Bulwark (`colossus`): a broad heavy on column legs, a grav cannon on one arm and a slab shield on the other,
 *    a glowing core vent in its back (its weak side). `enraged` turns its seams and eyes a hot orange.
 *  - Breaker (`walker`): a four-legged siege walker with a mortar tube on its back and a hex ram on its brow.
 *    `crippled` (legs destroyed) slumps the pod to the deck on two broken legs.
 *  - Skiff (`skiff`): a hovering dropship, a teardrop hull with engine pods and a belly turret; downed, it lies
 *    nose-down on the deck.
 *  - Castellan (`hierarch`): a floating command node, a castle crown of rounded merlons, a grav maul and a raised
 *    command hand holding a hex.
 *  - Field Turret (`turret`): the squad's tripod gun, gunmetal and olive plates with an amber sensor lens.
 *
 * The heavy ones (Bulwark, Breaker, Skiff, turret) build their own wreck for the downed pose; the upright ones are
 * laid down by the painter.
 */
import type { Local3 } from '../space';
import type { Prim } from './prims';
import { ellipsoid, rod } from './prims';
import type { VaelParts, VaelPoseState } from './vael';
import { ID, PEARL, PEARL_D, SMOOTH, TEAL, TEAL_D, VIOLET, VIOLET_D, hexPlate } from './vael';

/** Seam and eye colours of a construct: teal normally, a hot orange when a Bulwark is enraged. */
export interface ConstructLook {
  seam: number;
  eye: number;
}
export const CALM: ConstructLook = { seam: TEAL, eye: TEAL };
export const ENRAGED: ConstructLook = { seam: 0xff7a3a, eye: 0xff5a2e };

type V3 = [number, number, number];
const L = (f: number, u: number, l: number): Local3 => ({ f, u, l });

function limb(a: V3, b: V3, r0: number, r1: number, col: number): Prim {
  return rod(ID, a, b, r0, r1, col, SMOOTH);
}
function ell(f: number, u: number, l: number, a: number, b: number, d: number, col: number): Prim {
  return ellipsoid(ID, f, u, l, a, b, d, col, SMOOTH);
}
function line(pts: Local3[], col: number, w = 1.4, bias = 4): Prim {
  return { k: 'line', pts, col, w, smooth: true, bias };
}
function glowDot(c: Local3, r: number, col: number, bias = 4): Prim {
  return { k: 'dot', c, r, col, o: { flat: true, lw: 0.8 }, bias };
}
/** A ring of `n` points round an axis: `axis` 'f' (a ring facing forward), 'u' (lying flat) or 'l'. */
function ring(c: Local3, r: number, axis: 'f' | 'u' | 'l', n = 18): Local3[] {
  const out: Local3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    if (axis === 'f') out.push(L(c.f, c.u + y, c.l + x));
    else if (axis === 'u') out.push(L(c.f + x, c.u, c.l + y));
    else out.push(L(c.f + x, c.u + y, c.l));
  }
  return out;
}

/** Applies a point transform to every prim (wrecks, slumps, tilts). */
export function mapPrims(prims: readonly Prim[], fn: (p: Local3) => Local3): Prim[] {
  return prims.map((p) => {
    switch (p.k) {
      case 'hull':
        return { ...p, pts: p.pts.map(fn) };
      case 'cap':
        return { ...p, a: fn(p.a), b: fn(p.b) };
      case 'dot':
        return { ...p, c: fn(p.c) };
      case 'line':
        return { ...p, pts: p.pts.map(fn) };
    }
  });
}

/** A digitigrade leg: hip, knee forward, ankle back and high, a pad on the deck. */
function legD(P: Prim[], hip: V3, k: number, stride: number, look: ConstructLook): void {
  const [hf, hu, hl] = hip;
  const knee: V3 = [hf + 6 * k + stride, hu * 0.58, hl * 1.08];
  const ankle: V3 = [hf - 4 * k + stride, hu * 0.24, hl * 1.1];
  const foot: V3 = [hf + 3 * k + stride, 1.6, hl * 1.1];
  P.push(limb(hip, knee, 4.4 * k, 3.6 * k, VIOLET_D));
  P.push(limb(knee, ankle, 3.4 * k, 2.4 * k, PEARL));
  P.push(limb(ankle, foot, 2.3 * k, 1.9 * k, VIOLET_D));
  P.push(ell(foot[0] + 2 * k, 1.8 * k, foot[2], 5 * k, 2.2 * k, 3 * k, PEARL_D));
  P.push(glowDot(L(knee[0] + 3.4 * k, knee[1], knee[2]), 1.1 * k, look.seam));
}

// ---------------------------------------------------------------- Lancer (sentry)

export function sentryParts(state: VaelPoseState): VaelParts {
  const P: Prim[] = [];
  const aim = state === 'aim';
  for (const s of [-1, 1]) legD(P, [0, 34, s * 4.8], 1, s * (aim ? 3 : 1), CALM);
  P.push(ell(0, 36, 0, 6.4, 4.4, 7.6, VIOLET_D));
  // a slim torso, the chest plate and a spine seam
  const t: Local3 = L(aim ? 1.5 : 0, 50, 0);
  P.push(ell(t.f, t.u, 0, 7.4, 11, 9, PEARL));
  P.push(ell(t.f + 2.6, t.u + 1.6, 0, 5, 7.6, 7, VIOLET));
  P.push(line([L(t.f + 7.4, t.u + 8, 0), L(t.f + 7.8, t.u, 0), L(t.f + 6.6, t.u - 8, 0)], TEAL));
  for (const s of [-1, 1]) P.push(ell(t.f, 58, s * 9.6, 4.6, 4.6, 4.4, VIOLET));
  // the head: a long, narrow helm leaning forward, a violet visor band and three eyes in a row
  const h: Local3 = L(t.f + 3, 70, 0);
  P.push(ell(h.f, h.u, 0, 9.4, 6.6, 7, PEARL));
  P.push(ell(h.f + 3.4, h.u - 0.4, 0, 6.6, 3, 7.1, VIOLET_D));
  P.push({
    k: 'cap',
    a: L(h.f - 2, h.u + 5, 0),
    b: L(h.f - 12, h.u + 9, 0),
    r0: 2.6,
    r1: 0.6,
    col: VIOLET,
    o: SMOOTH,
  });
  // the beam rifle: held across the body at idle, levelled at the shoulder in aim
  const grip: V3 = aim ? [t.f + 4, 57, 5] : [t.f + 6, 44, 6];
  const muzzle: V3 = aim ? [t.f + 38, 58, 1] : [t.f + 30, 56, -4];
  const fore: V3 = [
    grip[0] + (muzzle[0] - grip[0]) * 0.45,
    grip[1] + (muzzle[1] - grip[1]) * 0.45,
    grip[2] + (muzzle[2] - grip[2]) * 0.45,
  ];
  const back: V3 = [grip[0] - 7, grip[1] - (aim ? 0.4 : 3), grip[2] + (aim ? 0.5 : 1.5)];
  P.push(limb([t.f, 58, 9.6], [t.f - 1, 50, 11], 3.2, 2.8, PEARL));
  P.push(limb([t.f - 1, 50, 11], grip, 2.8, 2.4, PEARL));
  P.push(limb([t.f, 58, -9.6], [t.f + 4, 51, -11], 3.2, 2.8, PEARL));
  P.push(limb([t.f + 4, 51, -11], fore, 2.8, 2.4, PEARL));
  P.push({ k: 'cap', a: L(...back), b: L(...muzzle), r0: 3, r1: 1.8, col: VIOLET_D, o: SMOOTH });
  P.push({
    k: 'cap',
    a: L(...fore),
    b: L(...muzzle),
    r0: 2,
    r1: 1.4,
    col: PEARL,
    o: SMOOTH,
    bias: 1,
  });
  P.push(
    line(
      [L(back[0] + 2, back[1] + 2.4, back[2]), L(muzzle[0] - 2, muzzle[1] + 1.6, muzzle[2])],
      TEAL,
      1.1,
      5,
    ),
  );
  P.push(glowDot(L(muzzle[0] + 0.6, muzzle[1], muzzle[2]), aim ? 2.2 : 1.4, TEAL, 5));
  // the shield gauntlet on the fore arm: a hex facing forward
  const g: Local3 = L(fore[0] - 1, fore[1] - 3, fore[2] - 4);
  P.push(hexPlate(g.f, g.u, g.l, 7.6, 1.4, VIOLET));
  P.push({ k: 'line', pts: hexRing(g.f + 1.6, g.u, g.l, 5), col: TEAL, w: 1.2, bias: 4 });
  const eyes = [-3.2, 0, 3.2].map((l) => ({ c: L(h.f + 9.2, h.u + 0.2, l), r: 1.6 }));
  return wreck({ prims: P, eyes, head: h }, state, 'fall');
}

function hexRing(f: number, u: number, l: number, r: number): Local3[] {
  const out: Local3[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    out.push(L(f, u + r * Math.sin(a), l + r * Math.cos(a)));
  }
  return out;
}

// ---------------------------------------------------------------- Stalker

export function stalkerParts(state: VaelPoseState): VaelParts {
  const P: Prim[] = [];
  const aim = state === 'aim';
  for (const s of [-1, 1])
    legD(P, [-4, 30, s * 5.6], 1.08, s * (aim ? 4 : 1.5) + (aim ? 2 : 0), CALM);
  // a long body leaning forward, plates down the spine
  const t: Local3 = L(aim ? 6 : 3, 42, 0);
  P.push(ell(t.f - 3, t.u - 4, 0, 7, 5.6, 6.6, VIOLET_D));
  P.push(ell(t.f + 2, t.u + 2, 0, 11.4, 7.4, 8, PEARL));
  for (let i = 0; i < 4; i++)
    P.push(ell(t.f - 8 + i * 5, t.u + 8.2 - Math.abs(i - 1.5) * 0.8, 0, 2.8, 1.8, 2.6, VIOLET));
  P.push(
    line([L(t.f - 9, t.u + 6, 0), L(t.f + 2, t.u + 9.4, 0), L(t.f + 12, t.u + 6, 0)], TEAL, 1.1),
  );
  // a low wedge head thrust forward, two slit eyes
  const h: Local3 = L(t.f + 14, t.u + 7, 0);
  P.push(ell(h.f, h.u, 0, 7.6, 4.6, 5.4, PEARL));
  P.push(ell(h.f + 2.4, h.u - 1.4, 0, 5.4, 2.4, 5.5, VIOLET_D));
  P.push({
    k: 'cap',
    a: L(h.f - 3, h.u + 3, 0),
    b: L(h.f - 12, h.u + 7, 0),
    r0: 2,
    r1: 0.4,
    col: VIOLET,
    o: SMOOTH,
  });
  // arms with energy blades: folded back along the forearm at idle, thrust forward in aim
  for (const s of [-1, 1]) {
    const sh: V3 = [t.f + 7, t.u + 3, s * 8];
    const el: V3 = aim ? [t.f + 12, t.u - 2, s * 11] : [t.f + 9, t.u - 7, s * 10.6];
    const wr: V3 = aim
      ? [t.f + 20, t.u + 2 + (s > 0 ? 2 : -2), s * 8]
      : [t.f + 15, t.u - 12, s * 9.6];
    P.push(ell(sh[0], sh[1], sh[2], 3.6, 3.6, 3.4, VIOLET));
    P.push(limb(sh, el, 2.8, 2.4, PEARL));
    P.push(limb(el, wr, 2.4, 2, PEARL));
    const tip: V3 = aim
      ? [wr[0] + 17, wr[1] + (s > 0 ? 6 : -2), wr[2] - s * 1]
      : [wr[0] - 13, wr[1] + 12, wr[2] + s * 1.2];
    P.push({
      k: 'cap',
      a: L(...wr),
      b: L(...tip),
      r0: 1.8,
      r1: 0.3,
      col: TEAL,
      o: { flat: true, lw: 0.9 },
      bias: 3,
    });
    P.push(line([L(...wr), L(...tip)], 0xd8fff8, 0.6, 3.2));
  }
  // a short spined tail
  P.push({
    k: 'cap',
    a: L(t.f - 10, t.u, 0),
    b: L(t.f - 22, t.u + 6, 0),
    r0: 2.6,
    r1: 0.6,
    col: VIOLET,
    o: SMOOTH,
  });
  const eyes = [-2.4, 2.4].map((l) => ({ c: L(h.f + 7.2, h.u + 0.2, l), r: 1.3 }));
  return wreck({ prims: P, eyes, head: h }, state, 'fall');
}

// ---------------------------------------------------------------- Bulwark (colossus)

export function colossusParts(state: VaelPoseState, look: ConstructLook = CALM): VaelParts {
  const P: Prim[] = [];
  const aim = state === 'aim';
  // column legs and wide feet
  for (const s of [-1, 1]) {
    const st = aim ? s * 3 : s;
    P.push(limb([st * 0.5, 32, s * 11], [st + 3, 17, s * 12], 7.4, 6.4, VIOLET_D));
    P.push(limb([st + 3, 17, s * 12], [st, 5, s * 12.4], 6.4, 5.6, PEARL));
    P.push(ell(st + 2.6, 3.4, s * 12.6, 9, 3.6, 7, PEARL_D));
    P.push(glowDot(L(st + 9.6, 17, s * 12), 1.6, look.seam));
  }
  // a massive shell torso, a violet breastplate, shoulder shields
  const t: Local3 = L(0, 52, 0);
  P.push(ell(t.f, t.u, 0, 15, 18, 17.6, PEARL));
  P.push(ell(t.f + 5.6, t.u + 2, 0, 10.4, 13, 13.4, VIOLET));
  P.push(
    line(
      [L(t.f + 15.6, t.u + 11, 0), L(t.f + 16.4, t.u + 1, 0), L(t.f + 14.6, t.u - 10, 0)],
      look.seam,
      1.6,
    ),
  );
  P.push(
    line(
      [L(t.f + 14, t.u + 4, -8), L(t.f + 16.4, t.u + 1, 0), L(t.f + 14, t.u + 4, 8)],
      look.seam,
      1.2,
    ),
  );
  // the core vent in its back: the weak side (a bright grille, seen from behind)
  P.push(ell(t.f - 14.4, t.u + 2, 0, 3, 8.6, 7.4, VIOLET_D));
  for (const u of [-4, 0, 4])
    P.push(
      line([L(t.f - 17.2, t.u + 2 + u, -5), L(t.f - 17.2, t.u + 2 + u, 5)], look.seam, 1.5, 5),
    );
  for (const s of [-1, 1]) {
    P.push(ell(t.f + 1, t.u + 12, s * 17, 8.4, 7.6, 7, VIOLET_D));
    P.push(line(ring(L(t.f + 1, t.u + 18.6, s * 17), 5.2, 'u', 14), look.seam, 1, 4.5));
  }
  // a small low head sunk between the shoulders
  const h: Local3 = L(t.f + 6, 73, 0);
  P.push(ell(h.f, h.u, 0, 8.4, 6.4, 9, PEARL));
  P.push(ell(h.f + 3, h.u - 1, 0, 6, 3, 9.1, VIOLET_D));
  // the grav cannon on the right arm (+l): a fat barrel with a ring at the muzzle
  const sh: V3 = [t.f, t.u + 6, 20];
  const mz: V3 = aim ? [t.f + 30, t.u + 6, 18] : [t.f + 20, t.u - 12, 21];
  P.push(limb(sh, [t.f + 4, t.u - 2, 22], 5, 4.4, PEARL));
  P.push({
    k: 'cap',
    a: L(t.f + 2, sh[1] - (aim ? 0 : 6), 21),
    b: L(...mz),
    r0: 6.4,
    r1: 5.4,
    col: VIOLET_D,
    o: SMOOTH,
  });
  P.push(line(ring(L(mz[0], mz[1], mz[2]), 5.6, aim ? 'f' : 'f', 16), look.seam, 1.6, 5));
  P.push(glowDot(L(mz[0] + 0.8, mz[1], mz[2]), aim ? 3.6 : 2.4, look.seam, 5));
  // the left arm (-l): a heavy forearm with a slab shield before it
  P.push(limb([t.f, t.u + 6, -20], [t.f + 6, t.u - 6, -21], 5, 4.4, PEARL));
  P.push(hexPlate(t.f + 13, t.u - 4, -20, 11, 2, VIOLET));
  P.push({
    k: 'line',
    pts: hexRing(t.f + 15.2, t.u - 4, -20, 7.4),
    col: look.seam,
    w: 1.2,
    bias: 4,
  });
  const eyes = [-3.6, 3.6].map((l) => ({ c: L(h.f + 8.4, h.u - 0.6, l), r: 1.9 }));
  return { ...wreck({ prims: P, eyes, head: h }, state, 'slump'), eyeCol: look.eye };
}

// ---------------------------------------------------------------- Breaker (walker)

export function walkerParts(state: VaelPoseState, crippled = false): VaelParts {
  const P: Prim[] = [];
  const aim = state === 'aim';
  const bu = crippled ? 24 : 46;
  // four legs: thigh up and out, shin down to a pad; the front two snapped when crippled
  for (const fs of [-1, 1])
    for (const s of [-1, 1]) {
      const hip: V3 = [fs * 12, bu, s * 13];
      const broken = crippled && fs > 0;
      if (broken) {
        const stub: V3 = [fs * 20, bu + 4, s * 22];
        P.push(limb(hip, stub, 5, 4, VIOLET_D));
        P.push(glowDot(L(...stub), 2.2, 0xff9a4a, 5));
        P.push(line([L(...stub), L(stub[0] + 4, stub[1] + 5, stub[2] + s * 2)], 0xffd27a, 1, 5));
        P.push(line([L(...stub), L(stub[0] + 5, stub[1] - 2, stub[2] + s * 4)], 0xffd27a, 0.8, 5));
        // the lost shin lies on the deck beside it
        P.push(limb([fs * 28, 2.4, s * 30], [fs * 40, 2.4, s * 26], 3.4, 2.6, PEARL_D));
        continue;
      }
      const knee: V3 = crippled ? [fs * 26, bu + 12, s * 30] : [fs * 25, bu + 14, s * 29];
      const foot: V3 = crippled ? [fs * 32, 2, s * 36] : [fs * 27, 2, s * 32];
      P.push(limb(hip, knee, 5.8, 4.8, VIOLET_D));
      P.push(ell(knee[0], knee[1], knee[2], 4.8, 4.8, 4.8, PEARL));
      P.push(limb(knee, foot, 4.2, 2.4, PEARL_D));
      P.push(ell(foot[0], 2.4, foot[2], 5, 2.4, 4.4, PEARL_D));
      P.push(glowDot(L(knee[0], knee[1] + 4.6, knee[2]), 1.8, TEAL));
    }
  // the pod: a broad pearl shell with a violet carapace and a hex ram on its brow
  P.push(ell(0, bu, 0, 22, 14, 17, PEARL));
  P.push(ell(-2, bu + 7, 0, 18, 8, 14.4, VIOLET));
  P.push(line([L(-16, bu + 9, 0), L(0, bu + 13.4, 0), L(16, bu + 9, 0)], TEAL, 1.4));
  for (const s of [-1, 1])
    P.push(
      line([L(-12, bu + 3, s * 13.4), L(8, bu + 4, s * 14.6), L(16, bu - 2, s * 10)], TEAL, 1.1),
    );
  P.push(hexPlate(20.4, bu - 1, 0, 9, 2.2, VIOLET_D));
  P.push({ k: 'line', pts: hexRing(22.8, bu - 1, 0, 6), col: TEAL, w: 1.2, bias: 4 });
  // the mortar tube on its back, raised higher to fire
  const base: V3 = [-6, bu + 9, 0];
  const mouth: V3 = aim ? [0, bu + 40, 0] : [-14, bu + 34, 0];
  P.push(ell(base[0], base[1], 0, 7, 5, 7, VIOLET_D));
  P.push({ k: 'cap', a: L(...base), b: L(...mouth), r0: 6.4, r1: 5.6, col: PEARL_D, o: SMOOTH });
  P.push(line(ring(L(mouth[0], mouth[1], 0), 5.4, 'u', 16), TEAL, 1.5, 5));
  if (aim) P.push(glowDot(L(mouth[0], mouth[1] + 1, 0), 3.2, TEAL, 6));
  const h: Local3 = L(18, bu + 2, 0);
  const eyes = [-4.4, 0, 4.4].map((l) => ({ c: L(23.6, bu + 6, l), r: crippled ? 1.4 : 1.8 }));
  return wreck({ prims: P, eyes, head: h }, state, 'slump');
}

// ---------------------------------------------------------------- Skiff

export function skiffParts(state: VaelPoseState): VaelParts {
  const P: Prim[] = [];
  const aim = state === 'aim';
  const hu = 46;
  // the hull: a long teardrop with a dorsal fin, a violet canopy and engine pods at the stern
  P.push(ell(0, hu, 0, 34, 11, 16, PEARL));
  P.push(ell(12, hu + 5, 0, 14, 6, 10, VIOLET));
  P.push(ell(-8, hu + 3, 0, 22, 7, 12.6, PEARL_D));
  P.push({
    k: 'cap',
    a: L(-10, hu + 8, 0),
    b: L(-30, hu + 20, 0),
    r0: 4.6,
    r1: 1,
    col: VIOLET,
    o: SMOOTH,
  });
  P.push(line([L(-30, hu + 2, 0), L(0, hu + 11.4, 0), L(30, hu + 3, 0)], TEAL, 1.4));
  for (const s of [-1, 1]) {
    P.push(ell(-22, hu - 2, s * 17, 10, 5, 5, VIOLET_D));
    P.push(line(ring(L(-32.6, hu - 2, s * 17), 3.8, 'f', 12), TEAL, 1.4, 5));
    P.push(glowDot(L(-33.4, hu - 2, s * 17), 2.4, TEAL, 5));
    P.push(line([L(-28, hu - 6, s * 15.6), L(20, hu - 4, s * 14.2)], TEAL, 1, 4));
    // landing claws folded under the hull
    P.push(limb([4, hu - 8, s * 9], [8, hu - 18, s * 12], 2, 1.4, VIOLET_D));
  }
  P.push(limb([-14, hu - 8, 0], [-16, hu - 18, 0], 2, 1.4, VIOLET_D));
  // the belly turret
  P.push(ell(8, hu - 11, 0, 6.6, 5, 6.6, VIOLET_D));
  const mz: V3 = aim ? [30, hu - 20, 0] : [24, hu - 13, 0];
  P.push({
    k: 'cap',
    a: L(10, hu - 12, 0),
    b: L(...mz),
    r0: 2.2,
    r1: 1.6,
    col: PEARL,
    o: SMOOTH,
    bias: 1,
  });
  P.push(glowDot(L(...mz), aim ? 2 : 1.2, TEAL, 5));
  const h: Local3 = L(22, hu + 2, 0);
  const eyes = [-5, 5].map((l) => ({ c: L(32, hu + 1, l * 0.8), r: 1.7 }));
  if (state !== 'downed') return { prims: P, eyes, head: h };
  // downed: nose down on the deck, tilted, a crack across the canopy
  const tilt = 0.32;
  const prims = mapPrims(P, (p) => {
    const u = p.u - hu + 12;
    return L(
      p.f * Math.cos(tilt) + u * Math.sin(tilt),
      u * Math.cos(tilt) - p.f * Math.sin(tilt) + 12,
      p.l,
    );
  });
  prims.push(line([L(10, 26, -6), L(14, 24, 0), L(12, 23, 6)], 0x2a1d40, 1.2, 6));
  return { prims, eyes: [], head: L(14, 18, 0) };
}

// ---------------------------------------------------------------- Castellan (hierarch)

export function hierarchParts(state: VaelPoseState): VaelParts {
  const P: Prim[] = [];
  const aim = state === 'aim';
  // the floating base: a pearl spindle over its hover glow
  P.push({ k: 'cap', a: L(0, 12, 0), b: L(0, 38, 0), r0: 4, r1: 11, col: PEARL_D, o: SMOOTH });
  P.push(line(ring(L(0, 24, 0), 7.4, 'u', 16), TEAL, 1.2));
  P.push(ell(0, 8, 0, 3.4, 4.6, 3.4, VIOLET));
  // the body: a tall shell, a violet heart and ring
  const t: Local3 = L(0, 54, 0);
  P.push(ell(t.f, t.u, 0, 12.6, 16, 14.6, PEARL));
  P.push(ell(t.f + 4.4, t.u + 1, 0, 8.6, 11, 10.4, VIOLET));
  P.push(glowDot(L(t.f + 12.8, t.u + 2, 0), 3.2, 0xb68cff, 5));
  P.push(line(ring(L(t.f + 12.4, t.u + 2, 0), 5.2, 'f', 16), TEAL, 1.2, 5));
  for (const s of [-1, 1]) P.push(ell(t.f, t.u + 12, s * 15, 7, 6.4, 6, VIOLET_D));
  // the head and its castle crown: five rounded merlons round a ring
  const h: Local3 = L(t.f + 3, 80, 0);
  P.push(ell(h.f, h.u, 0, 9.6, 8.4, 10.4, PEARL));
  P.push(ell(h.f + 3, h.u - 2, 0, 6.6, 4, 10.5, VIOLET_D));
  P.push(line(ring(L(h.f - 1, h.u + 6, 0), 10.4, 'u', 20), VIOLET_D, 3.6, 1));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const f = h.f - 1 + 10.4 * Math.cos(a);
    const l = 10.4 * Math.sin(a);
    P.push(ell(f, h.u + 8, l, 3.4, 3.2, 3.4, i % 2 ? PEARL : VIOLET));
    P.push(glowDot(L(f, h.u + 11.6, l), 0.9, TEAL, 3));
  }
  // the command hand (-l): raised, a hex hovering over the palm
  const handB: V3 = aim ? [t.f + 18, t.u + 16, -14] : [t.f + 8, t.u + 2, -19];
  P.push(limb([t.f, t.u + 11, -15], [t.f + 6, t.u + 4, -19], 3.6, 3, PEARL));
  P.push(limb([t.f + 6, t.u + 4, -19], handB, 3, 2.6, PEARL));
  P.push(hexPlate(handB[0] + 1, handB[1] + 7, handB[2], 4.4, 0.9, VIOLET));
  P.push(glowDot(L(handB[0] + 2.2, handB[1] + 7, handB[2]), 1.6, TEAL, 5));
  // the grav maul (+l): resting on its head at idle, swung up overhead in aim
  const handA: V3 = aim ? [t.f + 4, t.u + 20, 16] : [t.f + 6, t.u - 6, 19];
  P.push(limb([t.f, t.u + 11, 15], [t.f + 1, t.u + 2, 19], 3.8, 3.2, PEARL));
  P.push(limb([t.f + 1, t.u + 2, 19], handA, 3.2, 2.8, PEARL));
  const head: V3 = aim ? [t.f - 6, t.u + 40, 15] : [t.f + 14, t.u - 30, 20];
  const tail: V3 = [
    handA[0] + (handA[0] - head[0]) * 0.3,
    handA[1] + (handA[1] - head[1]) * 0.3,
    handA[2],
  ];
  P.push({ k: 'cap', a: L(...tail), b: L(...head), r0: 1.6, r1: 1.6, col: VIOLET_D, o: SMOOTH });
  P.push(ell(head[0], head[1], head[2], 9, 7.6, 8.4, VIOLET_D));
  P.push(ell(head[0], head[1], head[2], 5, 8.4, 9.2, PEARL_D));
  P.push(line(ring(L(head[0], head[1], head[2]), 9.4, 'f', 16), TEAL, 1.4, 5));
  const eyes = [-3.8, 3.8].map((l) => ({ c: L(h.f + 9.4, h.u - 1, l), r: 2 }));
  return wreck({ prims: P, eyes, head: h }, state, 'fall');
}

// ---------------------------------------------------------------- Field Turret (squad)

const GUN = 0x4a525b;
const GUN_D = 0x2c3239;
const OLIVE = 0x5d6a3c;
const TAN = 0x8f7f56;
export const TURRET_LENS = 0xffa040;

export function turretParts(state: VaelPoseState): VaelParts {
  const P: Prim[] = [];
  const aim = state === 'aim';
  const o = { k: 1, h: 0.8, lw: 1 };
  const hub = 17;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    P.push(rod(ID, [0, hub, 0], [12 * Math.cos(a), 1, 12 * Math.sin(a)], 1.7, 1.3, GUN_D, o));
    P.push(ellipsoid(ID, 12 * Math.cos(a), 1, 12 * Math.sin(a), 2.4, 1.2, 2.4, GUN, o));
  }
  P.push(ellipsoid(ID, 0, hub, 0, 4, 3, 4, GUN, o));
  // the gun body: a gunmetal box with olive plates, an ammo can and a sensor lens
  const pitch = aim ? 0 : -0.12;
  const bu = hub + 7;
  P.push({ k: 'hull', pts: boxPts(-3, bu, 0, 9, 5, 6, pitch), col: GUN, o, round: 0.2 });
  P.push({ k: 'hull', pts: boxPts(-2, bu + 3.6, 0, 7, 2, 6.6, pitch), col: OLIVE, o, round: 0.2 });
  P.push({ k: 'hull', pts: boxPts(-4, bu - 2, -8.4, 4, 4, 2.4, pitch), col: TAN, o, round: 0.2 });
  const mz: Local3 = L(26, bu + 26 * Math.sin(pitch), 0);
  P.push({
    k: 'cap',
    a: L(5, bu + 5 * Math.sin(pitch), 0),
    b: mz,
    r0: 1.9,
    r1: 1.5,
    col: GUN_D,
    o,
  });
  P.push({
    k: 'cap',
    a: L(14, bu + 14 * Math.sin(pitch), 0),
    b: L(19, bu + 19 * Math.sin(pitch), 0),
    r0: 2.4,
    r1: 2.4,
    col: GUN,
    o,
  });
  // a shield plate over the gun
  P.push({ k: 'hull', pts: boxPts(5, bu + 1, 0, 1, 6, 8, pitch), col: OLIVE, o, round: 0.2 });
  P.push({
    k: 'line',
    pts: [L(5.8, bu + 5, -6), L(5.8, bu + 5, 6)],
    col: 0xd9c06a,
    w: 0.9,
    bias: 3,
  });
  const h: Local3 = L(2, bu + 2, 0);
  const eyes = [{ c: L(6.6, bu + 2.6, 4.6), r: 1.6 }];
  if (state !== 'downed') return { prims: P, eyes, head: h, eyeCol: TURRET_LENS };
  // downed: knocked over on the deck, legs splayed, lens dark
  const prims = mapPrims(P, (p) => {
    const t = 1.2;
    return L(
      p.f * Math.cos(t) - p.u * Math.sin(t) * 0.6,
      Math.max(1, p.f * Math.sin(t) * 0.2 + p.u * 0.3),
      p.l,
    );
  });
  return { prims, eyes: [], head: L(0, 6, 0), eyeCol: TURRET_LENS };
}

function boxPts(
  f: number,
  u: number,
  l: number,
  hf: number,
  hu: number,
  hl: number,
  pitch: number,
): Local3[] {
  const out: Local3[] = [];
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      for (const d of [-1, 1]) {
        const x = f + a * hf;
        const y = b * hu;
        out.push(L(x * c - y * s, u + x * s + y * c, l + d * hl));
      }
  return out;
}

// ---------------------------------------------------------------- wrecks

/**
 * The downed pose of a construct: `fall` leaves the figure to the painter, which lays it down like a Sentinel;
 * `slump` drops a heavy one onto its belly with the legs crushed under it (its eyes go dark).
 */
function wreck(p: VaelParts, state: VaelPoseState, how: 'fall' | 'slump'): VaelParts {
  if (state !== 'downed') return p;
  if (how === 'slump') {
    const prims = mapPrims(p.prims, (q) => L(q.f, q.u * 0.42 + 1, q.l * 1.12));
    return { ...p, prims, eyes: [], head: L(p.head.f, p.head.u * 0.42, p.head.l) };
  }
  // fall: the painter lays the figure down (a canvas rotation, like the Sentinel's)
  return p;
}

export { TEAL_D };
