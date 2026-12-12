import { describe, expect, it } from 'vitest';
import { parseBattleSpeed } from '../src/game/settings';

describe('battle speed setting', () => {
  it('accepts the three speeds and falls back to 1x', () => {
    expect(parseBattleSpeed('x1')).toBe('x1');
    expect(parseBattleSpeed('x2')).toBe('x2');
    expect(parseBattleSpeed('skip')).toBe('skip');
    expect(parseBattleSpeed(null)).toBe('x1');
    expect(parseBattleSpeed('turbo')).toBe('x1');
  });
});
