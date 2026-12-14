import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findHardcodedStrings } from './helpers-strings';

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? tsFiles(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('no hard-coded on-screen text', () => {
  it('detector catches literals', () => {
    expect(findHardcodedStrings(`this.add.text(0, 0, 'Hello', {})`)).toHaveLength(1);
    expect(findHardcodedStrings('scene.add.text(w / 2, 10, "Hi there")')).toHaveLength(1);
    expect(findHardcodedStrings(`label.setText('Oops')`)).toHaveLength(1);
    expect(findHardcodedStrings(`this.add.text(0, 0, t('ui.title.start'), {})`)).toHaveLength(0);
    expect(findHardcodedStrings(`this.add.text(0, 0, '', {})`)).toHaveLength(0);
    // Calls on a scene held in a variable, nested parentheses in the coordinates, words in properties.
    expect(findHardcodedStrings(`s.add.text(Math.round(w / 2), y, 'Hi', {})`)).toHaveLength(1);
    expect(findHardcodedStrings(`make.text(0, 0, 'Hi')`)).toHaveLength(1);
    expect(findHardcodedStrings(`const b = { label: 'Collect all' }`)).toHaveLength(1);
    expect(findHardcodedStrings(`btn.setLabel('Collect all')`)).toHaveLength(1);
    expect(findHardcodedStrings(`btn.setLabel('ui.colony.action.dig')`)).toHaveLength(0);
    expect(findHardcodedStrings(`const b = { labelKey: 'ui.x.y' }`)).toHaveLength(0);
  });

  it('src/game contains no on-screen words outside string keys (add.text, setText, setLabel and word properties)', () => {
    const bad = tsFiles('src/game').flatMap((file) =>
      findHardcodedStrings(readFileSync(file, 'utf8')).map((v) => `${file}:${v.line} "${v.text}"`),
    );
    expect(bad).toEqual([]);
  });
});
