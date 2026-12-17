/**
 * Vael bodies as 3D primitive lists: smooth pearl and violet shells (no hard edges), teal glowing seams and
 * eyes. Each builder returns the prims, the eyes (points that glow) and optional teal spikes; `vael.ts` paints
 * them. Local axes are the same as the soldiers': f forward, u up, l lateral.
 */
import { mix } from '../geom';
import type { Local3 } from '../space';
import type { Frame, Prim } from './prims';
import { at, ellipsoid, frameAt, rod } from './prims';

export const PEARL = 0xe9e3ef;
export const PEARL_D = 0xc9c0d6;
export const VIOLET = 0x7a60ac;
export const VIOLET_D = 0x4c3c7c;
export const TEAL = 0x35e6d2;
export const TEAL_D = 0x1b8f8d;

export const ID: Frame = frameAt(
  { f: 0, u: 0, l: 0 },
  { f: 1, u: 0, l: 0 },
  { f: 0, u: 1, l: 0 },
  { f: 0, u: 0, l: 1 },
);
export const SMOOTH = { k: 1.8, h: 1.4, lw: 1.25, soft: true } as const;

export interface VaelParts {
  prims: Prim[];
  /** Glowing eyes (local points, radius). */
  eyes: { c: Local3; r: number }[];
  /** Local point of the head centre, for facing tests. */
  head: Local3;
  /** Eye glow colour (default teal): a hot orange for an enraged Bulwark, amber for the squad's turret. */
  eyeCol?: number;
  /** Glowing seams are in `prims` as teal line prims. */
}

export type VaelPoseState = 'idle' | 'aim' | 'downed';

/** Pearl and violet limb: a smooth capsule. */
function limb(
  a: [number, number, number],
  b: [number, number, number],
  r0: number,
  r1: number,
  col: number,
): Prim {
  return rod(ID, a, b, r0, r1, col, SMOOTH);
}

/** Teal glowing seam along a path of local points. */
function seam(pts: Local3[], w = 1.5): Prim {
  return { k: 'line', pts, col: TEAL, w, smooth: true, bias: 4 };
}

function seamEllipsoid(
  c: Local3,
  a: number,
  b: number,
  d: number,
  es: readonly number[],
  phis: readonly number[],
): Prim[] {
  // a meridian-ish seam: for each elevation, a point at azimuth phi
  const out: Local3[] = [];
  for (let i = 0; i < es.length; i++) {
    const e = es[i] as number;
    const phi = phis[i] as number;
    out.push({
      f: c.f + a * 1.01 * Math.cos(e) * Math.cos(phi),
      u: c.u + b * 1.01 * Math.sin(e),
      l: c.l + d * 1.01 * Math.cos(e) * Math.sin(phi),
    });
  }
  return [seam(out)];
}

// ---------------------------------------------------------------- Warden

/** A flat hexagonal plate facing forward (f) at depth `f`, centred at (u, l). */
export function hexPlate(
  f: number,
  u: number,
  l: number,
  r: number,
  t: number,
  col: number,
  o = SMOOTH,
): Prim {
  const pts: Local3[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    for (const ff of [f - t, f + t])
      pts.push({ f: ff, u: u + r * Math.sin(a), l: l + r * Math.cos(a) });
  }
  return { k: 'hull', pts, col, o: { ...o }, round: 0.7 };
}

export function wardenParts(state: VaelPoseState, lean = 0): VaelParts {
  const P: Prim[] = [];
  const eyes: VaelParts['eyes'] = [];
  const lf = lean * 20;
  // legs and feet
  for (const s of [-1, 1]) {
    const stride = state === 'aim' ? s * 4 : s * 1;
    P.push(limb([stride * 0.4, 20, s * 5.2], [stride, 9, s * 5.6], 4.6, 4, VIOLET_D));
    P.push({ ...ellipsoid(ID, stride + 2.4, 3.2, s * 5.6, 7.4, 3.4, 4.2, PEARL_D, SMOOTH) });
    P.push(limb([stride * 0.2, 31, s * 5], [stride * 0.5, 19, s * 5.2], 5.6, 4.9, PEARL));
  }
  // torso
  const tc: Local3 = { f: lf * 0.5, u: 42, l: 0 };
  P.push(ellipsoid(ID, tc.f, tc.u, 0, 9, 13.5, 11, PEARL, SMOOTH));
  P.push(ellipsoid(ID, tc.f + 2.4, tc.u + 1, 0, 6.6, 9.4, 8.6, VIOLET, SMOOTH));
  P.push(
    ...seamEllipsoid(
      { f: tc.f + 2.4, u: tc.u + 1, l: 0 },
      6.6,
      9.4,
      8.6,
      [1.1, 0.5, 0, -0.5, -1.0],
      [0, 0, 0, 0, 0],
    ),
  );
  P.push(
    ...seamEllipsoid(
      { f: tc.f + 2.4, u: tc.u + 1, l: 0 },
      6.6,
      9.4,
      8.6,
      [0.3, 0.25, 0.2],
      [-0.5, -0.8, -1.2],
    ),
  );
  P.push(
    ...seamEllipsoid(
      { f: tc.f + 2.4, u: tc.u + 1, l: 0 },
      6.6,
      9.4,
      8.6,
      [0.3, 0.25, 0.2],
      [0.5, 0.8, 1.2],
    ),
  );
  // shoulders, arms
  for (const s of [-1, 1]) {
    P.push(ellipsoid(ID, tc.f, 51, s * 12.4, 6, 6.6, 6, VIOLET, SMOOTH));
  }
  // right arm (A, +l): the striking arm
  const aimA = state === 'aim';
  const handA: [number, number, number] = aimA ? [19 + lf, 46, 9] : [1, 29, 13.5];
  const elbA: [number, number, number] = aimA ? [8 + lf, 45, 13.5] : [0, 38, 14.6];
  P.push(limb([tc.f, 50, 12.4], elbA, 4.4, 3.8, PEARL));
  P.push(limb(elbA, handA, 3.8, 3.4, PEARL));
  P.push(ellipsoid(ID, handA[0], handA[1], handA[2], 3.6, 3.6, 3.6, VIOLET, SMOOTH));
  if (aimA) {
    // a teal energy lance from the fist
    P.push({
      k: 'cap',
      a: { f: handA[0] + 2, u: handA[1], l: handA[2] },
      b: { f: handA[0] + 20, u: handA[1] + 0.4, l: handA[2] },
      r0: 2.6,
      r1: 0.7,
      col: TEAL,
      o: { flat: true, lw: 1 },
      bias: 3,
    });
  }
  // left arm (B, -l): the shield gauntlet
  const elbB: [number, number, number] = aimA ? [6, 42, -15] : [1.4, 37, -15.6];
  const handB: [number, number, number] = aimA ? [12, 45, -12.5] : [3, 27, -15];
  P.push(limb([tc.f, 50, -12.4], elbB, 4.4, 3.8, PEARL));
  P.push(limb(elbB, handB, 3.8, 3.4, PEARL));
  const sf = handB[0] + 4.2;
  P.push(hexPlate(sf, handB[1] + (aimA ? 1 : 6), handB[2] - 1, 12.6, 2.4, VIOLET));
  P.push(hexPlate(sf + 2.2, handB[1] + (aimA ? 1 : 6), handB[2] - 1, 8.6, 1.2, PEARL));
  const hex: Local3[] = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    hex.push({
      f: sf + 3.7,
      u: handB[1] + (aimA ? 1 : 6) + 6.6 * Math.sin(a),
      l: handB[2] - 1 + 6.6 * Math.cos(a),
    });
  }
  P.push({ k: 'line', pts: hex, col: TEAL, w: 1.5, bias: 4 });
  // head
  const hc: Local3 = { f: lf, u: 69, l: 0 };
  P.push(ellipsoid(ID, hc.f, hc.u, 0, 11.4, 10.4, 12.6, PEARL, SMOOTH));
  // long head crest: a swept-back fin
  const crest: Local3[] = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    crest.push({
      f: hc.f + 4 - t * 34,
      u: hc.u + 8 + Math.sin(t * Math.PI * 0.9) * 9 - t * 3,
      l: 0,
    });
  }
  for (let i = 0; i < crest.length - 1; i++)
    P.push({
      k: 'cap',
      a: crest[i] as Local3,
      b: crest[i + 1] as Local3,
      r0: 4.6 - i * 0.7,
      r1: 4.6 - (i + 1) * 0.7,
      col: VIOLET,
      o: SMOOTH,
    });
  P.push({
    k: 'line',
    pts: crest.map((p) => ({ ...p, u: p.u + 0.2 })),
    col: TEAL,
    w: 1.1,
    smooth: true,
    bias: 4,
  });
  P.push(ellipsoid(ID, hc.f + 3, hc.u - 3, 0, 7.6, 5.2, 9.6, VIOLET, SMOOTH));
  eyes.push(
    { c: { f: hc.f + 10.8, u: hc.u + 0.4, l: 4.8 }, r: 2.9 },
    { c: { f: hc.f + 10.8, u: hc.u + 0.4, l: -4.8 }, r: 2.9 },
  );
  return { prims: P, eyes, head: hc };
}

// ---------------------------------------------------------------- Mote

export function moteParts(state: VaelPoseState, lift = 0): VaelParts {
  const P: Prim[] = [];
  const cu = 28 + lift;
  // hover glow beneath is painted by the caller; fins first
  for (const s of [-1, 1]) {
    P.push(ellipsoid(ID, -2, cu + 0, s * 14.4, 3.6, 7.4, 6.2, VIOLET, SMOOTH));
    P.push(ellipsoid(ID, -2, cu - 7.4, s * 8, 2.8, 3.4, 4.6, PEARL_D, SMOOTH));
  }
  P.push(ellipsoid(ID, 0, cu, 0, 11.6, 11.6, 11.6, PEARL, SMOOTH));
  P.push(ellipsoid(ID, -1.4, cu - 8.6, 0, 6, 3.8, 6, VIOLET_D, SMOOTH)); // thruster cup
  // the eye ring
  const ring: Local3[] = [];
  for (let i = 0; i <= 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    ring.push({ f: 11.4, u: cu + 7.2 * Math.sin(a), l: 7.2 * Math.cos(a) });
  }
  P.push({ k: 'line', pts: ring, col: VIOLET_D, w: 4.4, bias: 3.2, outline: true });
  P.push({ k: 'line', pts: ring, col: VIOLET, w: 2.6, bias: 3.4 });
  P.push({
    k: 'dot',
    c: { f: 11.8, u: cu, l: 0 },
    r: 5.0,
    col: mix(TEAL_D, 0x06141a, 0.7),
    o: { flat: true, lw: 1 },
    bias: 3.6,
  });
  // a teal seam around the equator
  const eq: Local3[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    eq.push({ f: 11.8 * Math.cos(a), u: cu - 5.4, l: 11.8 * Math.sin(a) });
  }
  P.push({ k: 'line', pts: eq, col: TEAL, w: 1.1, smooth: true, bias: 4 });
  void state;
  return { prims: P, eyes: [{ c: { f: 12.2, u: cu, l: 0 }, r: 3.6 }], head: { f: 0, u: cu, l: 0 } };
}

// ---------------------------------------------------------------- Skitter

export function skitterParts(state: VaelPoseState): VaelParts {
  const P: Prim[] = [];
  const bu = 10;
  const atk = state === 'aim';
  // six legs: two capsule segments each, splayed
  for (const s of [-1, 1])
    for (const [i, bf] of [-5, 0.5, 6].entries()) {
      const spread = 8 + (i === 1 ? 3 : 0);
      const knee: [number, number, number] = [bf + (i - 1) * 3, bu + 8, s * (spread + 2)];
      const foot: [number, number, number] = [
        bf + (i - 1) * 6 + (atk && i === 2 ? 3 : 0),
        0.8,
        s * (spread + 7.4),
      ];
      P.push(limb([bf, bu, s * 4], knee, 3.0, 2.5, VIOLET));
      P.push(limb(knee, foot, 2.5, 1.5, PEARL_D));
      P.push({
        k: 'dot',
        c: { f: foot[0], u: foot[1] + 0.6, l: foot[2] },
        r: 1.6,
        col: TEAL_D,
        o: { flat: true, lw: 0.8 },
      });
    }
  // tail spine arching up over the back
  const tail: Local3[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    tail.push({ f: -8 - t * 15, u: bu + 3 + Math.sin(t * Math.PI * 0.75) * (atk ? 20 : 15), l: 0 });
  }
  for (let i = 0; i < tail.length - 1; i++)
    P.push({
      k: 'cap',
      a: tail[i] as Local3,
      b: tail[i + 1] as Local3,
      r0: 3.2 - i * 0.38,
      r1: 3.2 - (i + 1) * 0.38,
      col: VIOLET,
      o: SMOOTH,
    });
  const tip = tail[tail.length - 1] as Local3;
  P.push({
    k: 'cap',
    a: tip,
    b: { f: tip.f - 1, u: tip.u + (atk ? 7 : 4.6), l: 0 },
    r0: 1.1,
    r1: 0.2,
    col: TEAL,
    o: { flat: true, lw: 0.9 },
    bias: 3,
  });
  // body and head
  P.push(ellipsoid(ID, -1, bu + 1, 0, 12, 6.8, 8.6, PEARL, SMOOTH));
  P.push(ellipsoid(ID, -2.4, bu + 5, 0, 8.4, 3.6, 6.4, VIOLET, SMOOTH));
  P.push(ellipsoid(ID, 9.6, bu + 1.6, 0, 6.8, 5.4, 7, PEARL, SMOOTH));
  const sm: Local3[] = [];
  for (let i = 0; i <= 8; i++) sm.push({ f: -9 + i * 2.2, u: bu + 7.8, l: 0 });
  P.push({ k: 'line', pts: sm, col: TEAL, w: 1.2, bias: 4 });
  const e = bu + 2.6;
  return {
    prims: P,
    eyes: [
      { c: { f: 14.6, u: e, l: 3.2 }, r: 1.9 },
      { c: { f: 14.6, u: e, l: -3.2 }, r: 1.9 },
    ],
    head: { f: 9.6, u: bu + 1.6, l: 0 },
  };
}

export { at };

// ---------------------------------------------------------------- Kel-Vas, Sentinel Prime (Act I boss)

/**
 * Kel-Vas, Sentinel Prime: the Sentinel's frame grown into a commander. Over the warden's body it wears a
 * mantle of two long swept fins from the shoulders, a three-bladed crown, a halo ring of teal light behind the
 * head, a violet heart-core in the chest and three hex shards that float round its shoulders. Same language
 * (pearl and violet, no hard edges, teal seams), a bigger and more regal silhouette. Painted larger than a
 * warden (see `vaelHeight` and the battle frame's VAEL_TOP).
 */
export function kelVasParts(state: VaelPoseState): VaelParts {
  const base = wardenParts(state, state === 'aim' ? 0.35 : 0);
  const P: Prim[] = [...base.prims];
  const hc = base.head;
  // The mantle: two long fins swept back and down from the shoulders, a seam along each.
  for (const s of [-1, 1]) {
    const pts: Local3[] = [];
    for (const [f, u, l] of [
      [-2, 56, 9],
      [-6, 60, 16],
      [-14, 48, 22],
      [-20, 22, 19],
      [-16, 14, 14],
      [-8, 34, 11],
    ] as const) {
      pts.push({ f, u, l: s * l }, { f: f - 2.4, u, l: s * l });
    }
    P.push({ k: 'hull', pts, col: s < 0 ? VIOLET_D : VIOLET, o: { ...SMOOTH }, round: 0.8 });
    P.push(
      seam([
        { f: -5.6, u: 57, l: s * 15.6 },
        { f: -13.4, u: 46, l: s * 21.6 },
        { f: -19, u: 22, l: s * 19 },
      ]),
    );
    // A shoulder spire rising from the mantle.
    P.push({
      k: 'cap',
      a: { f: -3, u: 56, l: s * 14 },
      b: { f: -8, u: 74, l: s * 17 },
      r0: 3.4,
      r1: 0.8,
      col: PEARL,
      o: SMOOTH,
    });
  }
  // The crown: two side blades beside the warden's crest.
  for (const s of [-1, 1]) {
    const blade: Local3[] = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      blade.push({
        f: hc.f + 2 - t * 18,
        u: hc.u + 7 + Math.sin(t * Math.PI * 0.8) * 13,
        l: s * (6.5 + t * 4),
      });
    }
    for (let i = 0; i < blade.length - 1; i++)
      P.push({
        k: 'cap',
        a: blade[i] as Local3,
        b: blade[i + 1] as Local3,
        r0: 3 - i * 0.55,
        r1: 3 - (i + 1) * 0.55,
        col: PEARL_D,
        o: SMOOTH,
      });
    P.push({ ...seam(blade, 1), bias: 5 });
  }
  // The halo: a ring of teal light standing behind the head.
  const halo: Local3[] = [];
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    halo.push({ f: hc.f - 10, u: hc.u + 4 + 15 * Math.sin(a), l: 15 * Math.cos(a) });
  }
  P.push({ k: 'line', pts: halo, col: VIOLET_D, w: 3.6, bias: -6, outline: true });
  P.push({ k: 'line', pts: halo, col: TEAL, w: 1.8, bias: -5.8, smooth: true });
  // The heart-core: a violet lens set in the chest, ringed in teal.
  const core: Local3 = { f: 11.6, u: 45, l: 0 };
  P.push({ k: 'dot', c: core, r: 3.6, col: 0xb68cff, o: { flat: true, lw: 1 }, bias: 5 });
  const ring: Local3[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ring.push({ f: 11.4, u: core.u + 5 * Math.sin(a), l: 5 * Math.cos(a) });
  }
  P.push({ k: 'line', pts: ring, col: TEAL, w: 1.2, smooth: true, bias: 5 });
  // Three hex shards hovering round the shoulders (they drop to the ground when it falls).
  const down = state === 'downed';
  for (const [f, u, l] of [
    [6, 68, -24],
    [2, 74, 24],
    [-12, 86, 8],
  ] as const) {
    P.push(hexPlate(f, down ? 4 : u, l, 3.6, 0.9, VIOLET));
    P.push({
      k: 'dot',
      c: { f: f + 1.2, u: down ? 4 : u, l },
      r: 1.2,
      col: TEAL,
      o: { flat: true, lw: 0.6 },
      bias: 4,
    });
  }
  return { prims: P, eyes: base.eyes, head: hc };
}
