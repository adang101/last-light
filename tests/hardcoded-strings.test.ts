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
  });

  it('src/game contains no string literals passed to add.text / setText', () => {
    const bad = tsFiles('src/game').flatMap((file) =>
      findHardcodedStrings(readFileSync(file, 'utf8')).map((v) => `${file}:${v.line} "${v.text}"`),
    );
    expect(bad).toEqual([]);
  });
});
