/** Creating, copying and summing the calls' state (M4k). Kept free of rules so anything may import it. */
import type { CallEffect, CallsState, ColonyState, RegionId } from '../colony/types';

export const newCalls = (): CallsState => ({
  count: 0,
  open: [],
  nextAt: null,
  lead: null,
  last: null,
  seen: {},
  effects: [],
  strikeBoost: 0,
  gone: 0,
});

export const cloneCalls = (c: CallsState): CallsState => ({
  ...c,
  open: c.open.map((x) => ({
    ...x,
    pay: { ...x.pay, ...(x.pay.intel ? { intel: [...x.pay.intel] } : {}) },
    ...(x.spent ? { spent: [...x.spent] } : {}),
  })),
  lead: c.lead ? { ...c.lead } : null,
  ...(c.queued ? { queued: c.queued.map((x) => ({ ...x })) } : {}),
  last: c.last ? { ...c.last } : null,
  seen: { ...c.seen },
  effects: c.effects.map((e) => ({ ...e })),
});

type State = Pick<ColonyState, 'calls'>;

const sum = (s: State, pick: (e: CallEffect) => boolean): number =>
  s.calls?.effects.reduce((n, e) => (pick(e) ? n + e.amount : n), 0) ?? 0;

/** Signature that calls add (or take off) now. Ended effects are pruned by the calls' step. */
export const callSignature = (s: State): number => sum(s, (e) => e.kind === 'signature');

/** Alert Footprint that calls add now (Act I's noise). */
export const callFootprint = (s: State): number => sum(s, (e) => e.kind === 'footprint');

/** The share a region's garrisons are up by. */
export const callGarrisonShare = (s: State, region: RegionId): number =>
  sum(s, (e) => e.kind === 'garrison' && e.region === region);
