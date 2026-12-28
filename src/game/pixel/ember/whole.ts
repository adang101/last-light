/**
 * All of her in one picture, `emberBattleLayout()` large: for the art lab and for checks. The game never does this: it shows her
 * in pieces (./everyday.ts), and pictures of her further off are ./side.ts. DOM-free and deterministic.
 */
import { WING_HANGARS } from './shipPlan';
import { PixelBuffer } from '../buffer';
import { emberBattleLayout } from '../shipbattle/emberHull';
import { GUN_BOX, gunSteps } from './dawnbreaker';
import { wingHangars, wrecks } from './forward';
import { hullSteps } from './hull';

/** `half`: as the yard left her, the wing aboard. Else as the arrival found her, the hangars wrecked. The cells are left open. */
export function wholeEmber(half: boolean): PixelBuffer {
  const { w, h, inner } = emberBattleLayout();
  const b = new PixelBuffer(w, h);
  const hull = done(hullSteps({ half }));
  b.blit(hull.b, inner.x - hull.x, inner.y - hull.y);
  for (const c of half ? wingHangars() : WING_HANGARS.flatMap((h) => [...wrecks(h.section)]))
    b.blit(c.b, inner.x + c.x, inner.y + c.y);
  b.blit(done(gunSteps(half ? 'new' : 0)).b, inner.x + GUN_BOX.x, inner.y + GUN_BOX.y);
  return b;
}
function done<T>(g: Generator<unknown, T>): T {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
}
