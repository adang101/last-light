/** A mouse user is never told to tap, on any screen. */
import { afterAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import en from '../src/i18n/locales/en.json';
import { gesture, gestureKey, lastPointerTouch, notePointer } from '../src/game/ui/pointer';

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

/** "Tap" that needs no mouse twin, and why. */
const EXEMPT: Record<string, string> = {
  'campaign.event.faint_beacon.result.1': 'a survivor tapping a transmitter, not the player',
  'ui.opening.escape.hint.start_touch': 'is itself the finger-only twin of hint.start',
};

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory()
      ? sources(`${dir}/${d.name}`)
      : d.name.endsWith('.ts')
        ? [`${dir}/${d.name}`]
        : [],
  );

describe('no screen says tap to a mouse', () => {
  const tapping = Object.keys(words).filter(
    (k) => !k.endsWith('_mouse') && TAP.test(words[k]!) && !(k in EXEMPT),
  );

  it('has a mouse twin, without "tap", for every string that says tap', () => {
    expect(tapping.length).toBeGreaterThan(40);
    for (const key of tapping) {
      expect(words[`${key}_mouse`], `${key} needs a ${key}_mouse`).toBeDefined();
      expect(words[`${key}_mouse`], key).not.toMatch(TAP);
    }
  });

  it('turns none of them into words with a plain t() or a plain labelKey', () => {
    const plain: string[] = [];
    for (const file of sources('src/game')) {
      const code = readFileSync(file, 'utf8');
      for (const key of tapping) {
        const k = key.replaceAll('.', '\\.');
        if (new RegExp(`\\bt\\([^()]*'${k}'|labelKey:[^,()]*'${k}'`).test(code))
          plain.push(`${file}: ${key}`);
      }
    }
    expect(plain).toEqual([]);
  });

  it('words a tip, a banner and a button for the hand last used', () => {
    notePointer('mouse');
    expect(gesture('colony.tip.tap_room')).toMatch(/^Click a room/);
    expect(gesture('ui.colony.mode.assign', { name: 'Vale' })).toBe(
      'Click a room to send Vale there.',
    );
    expect(gestureKey('ui.research.action.confirm')).toBe('ui.research.action.confirm_mouse');
    notePointer('touch');
    expect(gestureKey('ui.research.action.confirm')).toBe('ui.research.action.confirm');
  });
});
