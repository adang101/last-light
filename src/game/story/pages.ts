/**
 * Story text as pages and paragraphs (docs/voice.md). In the locale file a blank line starts a paragraph and a line
 * of three dashes starts a page. Pure: a screen says what fits, and nothing here is ever cut off or shrunk.
 */
const PAGE = /\n---\n/;
const PARAGRAPH = /\n\n+/;

/** A page: its paragraphs. */
export type Page = string[];

/** The pages as they were written. Each text of `lines` starts on a page of its own. */
export const writtenPages = (lines: readonly string[]): Page[] =>
  lines
    .flatMap((line) => line.split(PAGE))
    .map((page) => page.split(PARAGRAPH).filter(Boolean))
    .filter((page) => page.length > 0);

/** The same text in one piece, for a sheet that scrolls. */
export const onOneSheet = (text: string): string => text.split(PAGE).join('\n\n');

/** Sentences: never broken after a title (Dr., Mr.) or between a question and who asked it. */
const SENTENCE = /(?<=[.!?]|\.”)(?<!\b(?:Dr|Mr|Sgt|Cmdr)\.)\s+/;

/**
 * The written pages, cut again wherever one is too long for the screen: between paragraphs where that is enough,
 * between sentences where it is not, and inside a sentence only when it is longer than a whole page. `fits` is asked
 * with the paragraphs a page would hold.
 */
export function fitPages(pages: readonly Page[], fits: (page: Page) => boolean): Page[] {
  const out: Page[] = [];
  for (const page of pages) {
    let now: Page = [];
    for (const paragraph of page) {
      if (fits([...now, paragraph])) {
        now.push(paragraph);
        continue;
      }
      let open = false; // the last paragraph on this page is still being filled
      const pieces = paragraph
        .split(SENTENCE)
        .flatMap((sentence) => (fits([sentence]) ? [sentence] : sentence.split(/\s+/)));
      for (const piece of pieces) {
        const grown = open ? [...now.slice(0, -1), `${now.at(-1)} ${piece}`] : [...now, piece];
        if (now.length > 0 && !fits(grown)) {
          out.push(now);
          now = [piece];
        } else now = grown;
        open = true;
      }
    }
    if (now.length > 0) out.push(now);
  }
  return out;
}
