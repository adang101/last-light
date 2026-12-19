import type { VaultState } from '../colony/types';
import { PASS_MINUTES } from '../../data/vault/balance';
import { Rng, seedFromString } from '../rng';

/** A colony with no incidents, no Vigil overhead and nothing unlocked. */
export function newVault(): VaultState {
  return {
    incidents: [],
    responders: [],
    pending: [],
    vigils: [],
    shield: { charges: 0, progress: 0 },
    nextId: 1,
    unlocks: [],
    fallen: [],
    coveringUntil: 0,
    armed: [],
    pressureDoors: false,
  };
}

export function cloneVault(v: VaultState): VaultState {
  const out: VaultState = {
    incidents: v.incidents.map((i) => ({ ...i })),
    responders: v.responders.map((r) => ({ ...r })),
    pending: v.pending.map((p) => ({ ...p })),
    vigils: v.vigils.map((x) => ({ ...x })),
    shield: { ...v.shield },
    nextId: v.nextId,
    unlocks: [...v.unlocks],
    fallen: v.fallen.map((f) => ({ ...f })),
    coveringUntil: v.coveringUntil,
    armed: [...v.armed],
    pressureDoors: v.pressureDoors,
  };
  if (v.prologue) out.prologue = { ...v.prologue, roomIds: [...v.prologue.roomIds] };
  return out;
}

/** The minute of a Vigil's pass in period `k`: one pass per period, at a seeded minute inside it. */
export function passMinute(seed: number, vigilId: string, k: number): number {
  const offset = new Rng(seedFromString(`${seed}:vigil:${vigilId}:${k}`)).int(0, PASS_MINUTES - 1);
  return k * PASS_MINUTES + offset;
}

/** The first pass strictly after `minute` is not enough: a Vigil that appears now has its next pass at or after it. */
export function firstPass(seed: number, vigilId: string, minute: number): number {
  let k = Math.floor(minute / PASS_MINUTES);
  while (passMinute(seed, vigilId, k) < minute) k++;
  return k;
}
