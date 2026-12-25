/** Where a tap leaves a scrolled area: a page further, or the start again from the end. */
export const nextPage = (offset: number, max: number, page: number): number =>
  offset >= max - 0.5 ? 0 : Math.min(max, offset + Math.max(1, page));
