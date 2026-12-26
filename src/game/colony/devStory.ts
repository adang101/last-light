/**
 * Dev only (`?storyBoss=1` with `?missionBattle=demo`): make the demo colony's mission the Act I finale, so the Kel-Vas
 * battle (the cloak, the overshield, phase two) can be looked at without playing the whole act; `?storyBoss=plough` makes
 * it Act II's (the Plough). Never reached in a
 * production build and never saved.
 */
import type { ColonyState } from '../../shared/colony';

export function stageBossBattle(
  state: ColonyState,
  boss: 'kel_vas' | 'plough' = 'kel_vas',
): ColonyState {
  const next = structuredClone(state);
  const m = next.missions[0];
  if (!m) return state;
  delete m.battle; // the demo's battle is already open: let it be drawn up again, as the boss's
  const c = next.campaign;
  c.mode = 'story';
  if (boss === 'plough') {
    c.act = 2;
    c.phase = 'plough';
    c.chapter = 9;
    c.sites = { plough: m.hex };
    m.kind = 'assault';
    m.story = 'plough';
    return next;
  }
  m.kind = 'assault';
  c.phase = 'boss';
  c.chapter = 5;
  c.sites = { pod: '9,9', lander: '9,8', sentinel_line: '9,7', canyon_mouth: m.hex };
  c.won = ['pod', 'lander', 'sentinel_line'];
  m.story = 'canyon_mouth';
  return next;
}

/** Builds the first colony of an empty slot, given a new seed and the clock's time in milliseconds. */
export type DevStarter = (seed: number, nowMs: number) => Promise<ColonyState>;

/**
 * Dev only (`?story=act2`, M4a): a new colony starts already in Act II, so the research and Act II screens can be
 * looked at without playing Act I. Undefined outside dev builds, and it only ever fills an empty slot. With
 * `&calls=` or `&fight=` (M4k, ./devCalls) it starts with those calls on the board. `&storySeed=N` builds it from that
 * seed instead of a new one, so a browser check can play the same colony every time.
 */
export function devColonyStart(search: string, dev: boolean): DevStarter | undefined {
  if (!dev) return undefined;
  const q = new URLSearchParams(search);
  if (q.get('story') !== 'act2') return undefined;
  const fixed = Number(q.get('storySeed'));
  return async (fresh, nowMs) => {
    const seed = Number.isSafeInteger(fixed) && fixed > 0 ? fixed : fresh;
    const { actTwoStartTo } = await import('../../../tests/campaign/actTwoStart');
    const now = Math.floor(nowMs / 60000);
    const calls = q.get('calls');
    const fight = q.get('fight');
    if (calls === null && fight === null) return actTwoStartTo(seed, now);
    const { parsePairings, withCalls, withLanding } = await import('./devCalls');
    const open = (at: number) => withCalls(actTwoStartTo(seed, at), parsePairings(fight ?? calls));
    if (fight === null) return open(now);
    // The colony begins a walk's length ago, so the squad is waiting at the call now.
    const landed = withLanding(open(now));
    return withLanding(open(now - Math.max(0, landed.minute - now) - 1));
  };
}
