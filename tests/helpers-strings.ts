/**
 * Finds `this.add.text(x, y, 'literal', ...)` and `.setText('literal')` calls whose text is a
 * hard-coded string. Goal: every word on screen comes from a string key. Empty strings are allowed
 * (placeholders filled in from the string table later).
 */
export interface Violation {
  line: number;
  text: string;
}

// An argument may hold one level of parentheses: `.text(Math.round(w / 2), y, 'Hi')`.
const ARG = String.raw`(?:[^,()]|\([^()]*\))+`;
const ADD_TEXT = new RegExp(
  String.raw`\.\s*text\s*\(\s*${ARG},\s*${ARG},\s*(['"\x60])((?:\\.|(?!\1).)*)\1`,
  'g',
);
// Object properties that hold on-screen words: `{ label: 'Hello' }`. Keys (`labelKey`) do not match.
const WORD_PROP =
  /\b(?:label|title|caption|hint|placeholder|message|heading)\s*:\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
// A literal passed to setLabel must be a string key (dotted, no spaces), never words.
const SET_LABEL = /\.setLabel\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
const SET_TEXT = /\.setText\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;

export function findHardcodedStrings(source: string): Violation[] {
  const out: Violation[] = [];
  for (const re of [ADD_TEXT, SET_TEXT, WORD_PROP]) {
    for (const m of source.matchAll(re)) {
      const literal = m[2] ?? '';
      // Template literals with interpolation (`${...}`) are not pure literals but still hard-coded words.
      if (literal.trim() === '') continue;
      const line = source.slice(0, m.index).split('\n').length;
      out.push({ line, text: literal });
    }
  }
  for (const m of source.matchAll(SET_LABEL)) {
    const literal = m[2] ?? '';
    if (/^[a-z][\w]*(\.[\w${}]+)+$/.test(literal)) continue;
    out.push({ line: source.slice(0, m.index).split('\n').length, text: literal });
  }
  return out;
}
