/**
 * Story art lab (art-lab.html?story=...): every texture of the story contract on one sheet.
 *   story=portraits | cards | ending | night | all   (scale with &s=, default the device pixel ratio)
 */
import {
  CHAPTER_CARDS,
  ENDING_TEXT,
  ENDING_CORE,
  PORTRAIT_EXPRESSIONS,
  STORY_CAST,
  TITLE_BAND,
  storyKeys,
  storyTextures,
} from './art';
import { paintStoryKey } from './paint';

type G = CanvasRenderingContext2D;

function tile(key: string, s: number): HTMLCanvasElement {
  const t = storyTextures().find((x) => x.key === key)!;
  const c = document.createElement('canvas');
  c.width = Math.round(t.w * s);
  c.height = Math.round(t.h * s);
  paintStoryKey(c.getContext('2d') as G, s, key);
  return c;
}

export function storyLab(out: HTMLElement, params: URLSearchParams): void {
  const t0 = performance.now();
  const mode = params.get('story') ?? 'all';
  const s = Number(params.get('s') ?? 1);
  const guides = params.get('guides') === '1';
  const rows: string[][] = [];
  if (mode === 'portraits' || mode === 'all')
    for (const who of STORY_CAST)
      rows.push(PORTRAIT_EXPRESSIONS.map((e) => storyKeys.portrait(who, e)));
  if (mode === 'cards' || mode === 'all') {
    rows.push(CHAPTER_CARDS.slice(0, 3).map((n) => storyKeys.chapter(n)));
    rows.push(CHAPTER_CARDS.slice(3).map((n) => storyKeys.chapter(n)));
  }
  if (mode === 'ending' || mode === 'all') rows.push([storyKeys.ending, storyKeys.pulseRing]);
  if (mode === 'night' || mode === 'all')
    rows.push([storyKeys.nightGrade, storyKeys.nightFlare, storyKeys.nightBeam]);
  const pad = 12 * s;
  const imgs = rows.map((r) => r.map((k) => tile(k, s)));
  const W = Math.max(...imgs.map((r) => r.reduce((a, c) => a + c.width + pad, pad)));
  const H = imgs.reduce((a, r) => a + Math.max(...r.map((c) => c.height)) + pad, pad);
  const sheet = document.createElement('canvas');
  sheet.width = W;
  sheet.height = H;
  const g = sheet.getContext('2d') as G;
  g.fillStyle = '#2a2d38';
  g.fillRect(0, 0, W, H);
  let y = pad;
  rows.forEach((r, ri) => {
    let x = pad;
    let rh = 0;
    r.forEach((key, i) => {
      const c = imgs[ri]![i]!;
      if (key === storyKeys.nightGrade) {
        // Show the grade over a mid-grey board so it reads.
        g.fillStyle = '#7a8a6a';
        g.fillRect(x, y, c.width, c.height);
      }
      g.drawImage(c, x, y);
      if (guides && key.startsWith('story.chapter.')) {
        g.strokeStyle = 'rgba(255,200,80,0.8)';
        g.strokeRect(
          x + TITLE_BAND.x * s,
          y + TITLE_BAND.y * s,
          TITLE_BAND.w * s,
          TITLE_BAND.h * s,
        );
      }
      if (guides && key === storyKeys.ending) {
        g.strokeStyle = 'rgba(255,200,80,0.8)';
        g.strokeRect(
          x + ENDING_TEXT.x * s,
          y + ENDING_TEXT.y * s,
          ENDING_TEXT.w * s,
          ENDING_TEXT.h * s,
        );
        g.strokeRect(x + ENDING_CORE.x * s - 4, y + ENDING_CORE.y * s - 4, 8, 8);
      }
      x += c.width + pad;
      rh = Math.max(rh, c.height);
    });
    y += rh + pad;
  });
  out.appendChild(sheet);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
