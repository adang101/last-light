/**
 * Finds `this.add.text(x, y, 'literal', ...)` and `.setText('literal')` calls whose text is a
 * hard-coded string. Goal: every word on screen comes from a string key. Empty strings are allowed
 * (placeholders filled in from the string table later).
 */
export interface Violation {
  line: number;
  text: string;
}

const ADD_TEXT = /\.add\s*\.text\s*\(\s*[^,()]+,\s*[^,()]+,\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
const SET_TEXT = /\.setText\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;

export function findHardcodedStrings(source: string): Violation[] {
  const out: Violation[] = [];
  for (const re of [ADD_TEXT, SET_TEXT]) {
    for (const m of source.matchAll(re)) {
      const literal = m[2] ?? '';
      // Template literals with interpolation (`${...}`) are not pure literals but still hard-coded words.
      if (literal.trim() === '') continue;
      const line = source.slice(0, m.index).split('\n').length;
      out.push({ line, text: literal });
    }
  }
  return out;
}
