import { describe, expect, it } from 'vitest';
import { edenKeys } from '../../src/game/eden/art';
import { MISSION_TINT, planMap } from '../../src/game/eden/mapPlan';
import { baseWithSquad, target } from '../missions/helpers';
import { hexKey } from '../../src/shared/eden/hex';
import { tables } from '../../src/i18n';

function plan(extra: Parameters<typeof planMap>[0] extends infer T ? Partial<T> : never) {
  const { s } = baseWithSquad(1, 0);
  const hex = target(s, 3, 0, 'canyon', 'relay');
  const plans = planMap({ hexes: s.eden.hexes, settlements: s.eden.settlements, ...extra });
  return { plans, hex, s };
}
const layersAt = (p: ReturnType<typeof plan>, key: string) =>
  p.plans.find((x) => x.key === key)!.layers;

describe('planMap with mission layers', () => {
  it('draws intel, then route arms, then the target, then the model', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 3, 0, 'canyon', 'relay');
    const plans = planMap({
      hexes: s.eden.hexes,
      settlements: s.eden.settlements,
      intel: new Map([[hex, 'full']]),
      routes: new Map([[hex, { arms: [3], back: false }]]),
      targets: new Map([[hex, { kind: 'capture', attention: true }]]),
    });
    const keys = plans.find((p) => p.key === hex)!.layers.map((l) => l.key);
    const at = (k: string) => keys.indexOf(k);
    expect(at(edenKeys.intel('full'))).toBeGreaterThan(-1);
    expect(at(edenKeys.intel('full'))).toBeLessThan(at(edenKeys.route(3)));
    expect(at(edenKeys.route(3))).toBeLessThan(at(edenKeys.target('capture')));
    expect(at(edenKeys.target('capture'))).toBeLessThan(at(edenKeys.feature('relay')));
  });

  it('tints the decals: route blue (paler on the way back), target blue or amber', () => {
    const { s } = baseWithSquad(1, 0);
    const hex = target(s, 3, 0, 'canyon', 'relay');
    const mk = (back: boolean, attention: boolean) =>
      planMap({
        hexes: s.eden.hexes,
        settlements: s.eden.settlements,
        routes: new Map([[hex, { arms: [0], back }]]),
        targets: new Map([[hex, { kind: 'scout', attention }]]),
      }).find((p) => p.key === hex)!;
    const out = mk(false, false);
    expect(out.layers.find((l) => l.key === edenKeys.route(0))!.tint).toBe(MISSION_TINT.route);
    expect(out.layers.find((l) => l.key === edenKeys.target('scout'))!.tint).toBe(
      MISSION_TINT.target,
    );
    const home = mk(true, true);
    expect(home.layers.find((l) => l.key === edenKeys.route(0))!.tint).toBe(MISSION_TINT.routeBack);
    expect(home.layers.find((l) => l.key === edenKeys.target('scout'))!.tint).toBe(
      MISSION_TINT.attention,
    );
    expect(out.sig).not.toBe(home.sig);
  });

  it('is unchanged when no mission input is given, and never decorates fog', () => {
    const p = plan({});
    expect(layersAt(p, p.hex).some((l) => l.tint !== undefined)).toBe(false);
    const fog = p.s.eden.hexes.find((h) => !h.revealed)!;
    const key = hexKey(fog.q, fog.r);
    const plans = planMap({
      hexes: p.s.eden.hexes,
      settlements: p.s.eden.settlements,
      intel: new Map([[key, 'full']]),
    });
    expect(plans.find((x) => x.key === key)!.layers).toHaveLength(1);
  });
});

describe('string keys of the squads screens', () => {
  it('has every dynamic key', () => {
    const need: string[] = [];
    for (const k of ['scout', 'gather', 'capture', 'assault'])
      need.push(`ui.squads.action.send_${k}`);
    for (const k of ['auto', 'manual'])
      need.push(`ui.squads.action.mode_${k}`, `ui.squads.mode.${k}`, `ui.squads.mode.${k}.effect`);
    for (const k of ['cautious', 'standard', 'aggressive'])
      need.push(`ui.squads.doctrine.${k}`, `ui.squads.doctrine.${k}.effect`);
    for (const k of ['none', 'partial', 'full']) need.push(`ui.squads.intel.${k}`);
    for (const k of ['outbound', 'working', 'awaiting_battle', 'in_battle', 'returning'])
      need.push(`ui.squads.mission_status.${k}`);
    for (const k of ['rifleman', 'marksman', 'heavy', 'engineer', 'medic', 'scout'])
      need.push(`ui.squads.class_short.${k}`);
    for (const e of [
      'mote',
      'skitter',
      'sentry',
      'warden',
      'stalker',
      'skiff',
      'colossus',
      'walker',
      'hierarch',
    ])
      need.push(`enemy.${e}.name`);
    expect(need.filter((k) => !(k in tables.en))).toEqual([]);
  });
});
