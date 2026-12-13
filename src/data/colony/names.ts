/**
 * Colonist name pools as string-key ids; the text lives in the locale files (`colonist.given.N`,
 * `colonist.family.N`), so names are never hard-coded.
 */
export const GIVEN_NAME_COUNT = 48;
export const FAMILY_NAME_COUNT = 48;

const keys = (prefix: string, n: number): readonly string[] =>
  Array.from({ length: n }, (_, i) => `${prefix}.${i + 1}`);

export const GIVEN_NAME_KEYS: readonly string[] = keys('colonist.given', GIVEN_NAME_COUNT);
export const FAMILY_NAME_KEYS: readonly string[] = keys('colonist.family', FAMILY_NAME_COUNT);
