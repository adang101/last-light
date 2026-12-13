import { describe, expect, it } from 'vitest';
import {
  AcceleratedClock,
  DeviceClock,
  MAX_COLONY_SPEED,
  createColonyClock,
  parseColonySpeed,
} from '../../src/game/colony/clock';

describe('colony clock', () => {
  it('reads whole minutes from the device clock', () => {
    let ms = 7 * 60_000 + 59_999;
    const clock = new DeviceClock(() => ms);
    expect(clock.nowMinute()).toBe(7);
    ms += 1;
    expect(clock.nowMinute()).toBe(8);
  });

  it('runs N times faster from its start when accelerated', () => {
    let ms = 1_000 * 60_000;
    const clock = new AcceleratedClock(600, () => ms);
    expect(clock.nowMinute()).toBe(1_000);
    ms += 6_000; // 6 s of real time = 60 colony minutes at 600x
    expect(clock.nowMinute()).toBe(1_060);
    ms += 100;
    expect(clock.nowMinute()).toBe(1_061);
  });

  it('parses ?colonySpeed only in dev builds', () => {
    expect(parseColonySpeed('?colonySpeed=600', true)).toBe(600);
    expect(parseColonySpeed('colonySpeed=60', true)).toBe(60);
    expect(parseColonySpeed('?colonySpeed=600', false)).toBe(1);
    expect(parseColonySpeed('', true)).toBe(1);
    expect(parseColonySpeed('?colonySpeed=', true)).toBe(1);
    expect(parseColonySpeed('?colonySpeed=abc', true)).toBe(1);
    expect(parseColonySpeed('?colonySpeed=0', true)).toBe(1);
    expect(parseColonySpeed('?colonySpeed=-5', true)).toBe(1);
    expect(parseColonySpeed('?colonySpeed=1', true)).toBe(1);
    expect(parseColonySpeed('?colonySpeed=Infinity', true)).toBe(1);
    expect(parseColonySpeed('?colonySpeed=1e12', true)).toBe(MAX_COLONY_SPEED);
    expect(parseColonySpeed('?art=2d&colonySpeed=2.5', true)).toBe(2.5);
  });

  it('picks the clock from the query string', () => {
    const now = () => 5 * 60_000;
    expect(createColonyClock('?colonySpeed=10', true, now).clock).toBeInstanceOf(AcceleratedClock);
    expect(createColonyClock('?colonySpeed=10', true, now).speed).toBe(10);
    const prod = createColonyClock('?colonySpeed=10', false, now);
    expect(prod.clock).toBeInstanceOf(DeviceClock);
    expect(prod.speed).toBe(1);
    expect(prod.clock.nowMinute()).toBe(5);
  });
});
