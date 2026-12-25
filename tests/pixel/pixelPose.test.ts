import { describe, expect, it } from 'vitest';
import { POSE_FRAMES, POSE_MS } from '../../src/game/pixel/atlas';
import {
  HIT_FLASH_MS,
  MOVE_HOLD_MS,
  SHOOT_MS,
  idlePhase,
  isHitFlash,
  selectFrameName,
  selectPose,
  type PoseInput,
} from '../../src/game/battle/pixelPose';
import { facingIndex } from '../../src/game/art/provider';
import { pixelKindOfUnit } from '../../src/game/pixel/atlas';
import { zoomScale } from '../../src/game/battle/iso';

const base: PoseInput = {
  status: 'active',
  aiming: false,
  overwatch: false,
  moving: false,
  shotAgeMs: null,
  hitAgeMs: null,
  timeMs: 0,
  phaseMs: 0,
  animate: true,
};
const at = (o: Partial<PoseInput>): PoseInput => ({ ...base, ...o });

describe('pixel pose selection', () => {
  it('idle loops its four frames at POSE_MS.idle, offset by the unit phase', () => {
    const f = (t: number, phase = 0) => selectPose(at({ timeMs: t, phaseMs: phase })).frame;
    expect([0, 1, 2, 3, 4].map((k) => f(k * POSE_MS.idle))).toEqual([0, 1, 2, 3, 0]);
    expect(f(0, POSE_MS.idle)).toBe(1);
  });
  it('a walk cycle keeps its length whatever the frame count, so steps match the move', () => {
    expect(POSE_FRAMES.walk * POSE_MS.walk).toBe(360);
  });
  it('walk plays while moving, aim while firing or on overwatch', () => {
    expect(selectPose(at({ moving: true, timeMs: 2 * POSE_MS.walk }))).toEqual({
      pose: 'walk',
      frame: 2,
    });
    expect(selectPose(at({ overwatch: true })).pose).toBe('aim');
    expect(selectPose(at({ aiming: true })).pose).toBe('aim');
  });
  it('a shot plays shoot 0 (flash), 1 (recoil) and 2 (settle), then holds aim', () => {
    const s = (age: number) => selectPose(at({ aiming: true, shotAgeMs: age }));
    expect(s(0)).toEqual({ pose: 'shoot', frame: 0 });
    expect(s(POSE_MS.shoot - 1)).toEqual({ pose: 'shoot', frame: 0 });
    expect(s(POSE_MS.shoot)).toEqual({ pose: 'shoot', frame: 1 });
    expect(s(2 * POSE_MS.shoot)).toEqual({ pose: 'shoot', frame: 2 });
    expect(s(SHOOT_MS)).toEqual({ pose: 'aim', frame: 0 });
  });
  it('hit overrides walk and aim for POSE_MS.hit; downed beats everything', () => {
    expect(selectPose(at({ moving: true, aiming: true, hitAgeMs: 10 })).pose).toBe('hit');
    expect(selectPose(at({ hitAgeMs: POSE_MS.hit })).pose).toBe('idle');
    expect(selectPose(at({ status: 'downed', hitAgeMs: 10, aiming: true })).pose).toBe('downed');
    expect(selectPose(at({ status: 'downed', timeMs: POSE_MS.downed })).frame).toBe(1);
    expect(isHitFlash(HIT_FLASH_MS - 1)).toBe(true);
    expect(isHitFlash(HIT_FLASH_MS)).toBe(false);
    expect(isHitFlash(null)).toBe(false);
  });
  it('reduce motion holds first frames and skips the shot animation', () => {
    expect(selectPose(at({ animate: false, timeMs: 999 })).frame).toBe(0);
    expect(selectPose(at({ animate: false, moving: true, timeMs: 999 }))).toEqual({
      pose: 'walk',
      frame: 0,
    });
    expect(selectPose(at({ animate: false, aiming: true, shotAgeMs: 0 })).pose).toBe('aim');
  });
  it('names frames by pose, frame and screen facing', () => {
    expect(selectFrameName(at({ moving: true, timeMs: 3 * POSE_MS.walk }), 5)).toBe('walk3_5');
    expect(selectFrameName(at({}), 8)).toBe('idle0_0');
    expect(MOVE_HOLD_MS).toBeGreaterThan(POSE_MS.walk);
  });
  it('idle phases are stable and spread out', () => {
    expect(idlePhase('c1')).toBe(idlePhase('c1'));
    expect(new Set(['c1', 'c2', 'c3', 'c4', 'e1', 'e2'].map(idlePhase)).size).toBeGreaterThan(3);
  });
});

describe('facing and looks', () => {
  it('facing 0 is toward the camera, then clockwise on screen', () => {
    // rotation 0: grid +x +y is straight down the screen
    expect(facingIndex(1, 1, 0)).toBe(0);
    expect(facingIndex(0, 1, 0)).toBe(1); // screen SW
    expect(facingIndex(-1, 1, 0)).toBe(2); // W
    expect(facingIndex(-1, -1, 0)).toBe(4); // away
    expect(facingIndex(1, -1, 0)).toBe(6); // E
  });
  it('state looks map to their own pixel kinds', () => {
    const e = (defId: string, o: object = {}) => pixelKindOfUnit({ defId, team: 'enemy', ...o });
    expect(e('stalker', { cloaked: true })).toBe('stalker_cloak');
    expect(e('colossus', { enraged: true })).toBe('colossus_enraged');
    expect(e('walker', { legsDown: true })).toBe('walker_crippled');
    expect(e('kel_vas')).toBe('kel_vas');
    expect(e('thresher')).toBe('thresher');
  });
});

describe('integer zoom', () => {
  it('every level is a whole number of canvas pixels per art pixel', () => {
    for (const dpr of [1, 1.5, 2])
      for (const l of [1, 2, 3] as const) {
        const device = zoomScale(l, dpr) * dpr;
        expect(device).toBe(l);
      }
  });
});
