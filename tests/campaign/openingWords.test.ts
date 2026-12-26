/** Every word of the opening is the script's (docs/prologue-script.md), but for the screens' own buttons. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import en from '../../src/i18n/locales/en.json';

const words = en as Record<string, string>;

/** The script as plain words: no quote marks of Markdown, no slant, one space. */
const plain = (s: string): string =>
  s
    .replace(/^>\s?/gm, '')
    .replace(/\\---/g, ' ')
    .replace(/(?<![\w{])_|_(?![\w}])/g, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ');

const script = plain(readFileSync('docs/prologue-script.md', 'utf8'));

/** A key's words in pieces that must each stand in the script. */
const pieces = (value: string): string[] =>
  value.split(/\n---\n|\n\n/).map((p) => p.replace(/\s+/g, ' ').trim());

describe('the words of the opening', () => {
  const keys = Object.keys(words).filter(
    (k) => k.startsWith('ui.opening.') && !k.startsWith('ui.opening.ui.'),
  );

  it('are the script’s, string by string', () => {
    const off = keys
      .filter((k) => !k.endsWith('_mouse'))
      .filter((k) => pieces(words[k]!).some((p) => !script.includes(p)));
    expect(keys.length).toBeGreaterThan(200);
    expect(off).toEqual([]);
  });

  it('say "Click" to a mouse wherever they say "Tap" to a finger, and nothing else differs', () => {
    const tapping = keys.filter(
      (k) => k.includes('.hint.') && !/_(mouse|touch)$/.test(k) && /\btap\b/i.test(words[k]!),
    );
    expect(tapping.length).toBeGreaterThan(3);
    for (const k of tapping) {
      expect(words[`${k}_mouse`], k).toBe(
        words[k]!.replace(/\bTap\b/g, 'Click').replace(/\btap\b/g, 'click'),
      );
    }
  });
});
