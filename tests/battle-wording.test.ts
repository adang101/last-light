/** A mouse user is never told to tap on the ground battle's screen. */
import { afterAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import en from '../src/i18n/locales/en.json';
import { gesture, lastPointerTouch, notePointer } from '../src/game/ui/pointer';

const TAP = /\btap(s|ped|ping)?\b/i;
const words: Record<string, string> = en;
/** Every string key the battle's two screens name. */
const used = ['BattleScene', 'BattleHud'].flatMap((f) =>
  [...readFileSync(`src/game/battle/${f}.ts`, 'utf8').matchAll(/'(battle\.[a-z0-9_.]+)'/g)].map(
    (m) => m[1]!,
  ),
);

describe('the ground battle says click to a mouse', () => {
  afterAll(() => notePointer('touch'));

  it('has a mouse twin, without "tap", for every string it uses that says tap', () => {
    const tapping = [...new Set(used)].filter((k) => TAP.test(words[k] ?? ''));
    expect(tapping.length).toBeGreaterThanOrEqual(10);
    for (const key of tapping) {
      expect(words[`${key}_mouse`], key).toBeDefined();
      expect(words[`${key}_mouse`]).not.toMatch(TAP);
    }
  });

  it('follows the last pointer used', () => {
    notePointer('mouse');
    expect(lastPointerTouch()).toBe(false);
    expect(gesture('battle.hint.select')).toBe('Click a soldier to select it.');
    notePointer('touch');
    expect(gesture('battle.hint.select')).toBe('Tap a soldier to select it.');
  });

  it('never names a gesture except through the pointer', () => {
    const source = ['BattleScene', 'BattleHud']
      .map((f) => readFileSync(`src/game/battle/${f}.ts`, 'utf8'))
      .join('\n');
    for (const key of new Set(used))
      if (TAP.test(words[key] ?? '')) expect(source).not.toContain(`t('${key}')`);
  });
});
