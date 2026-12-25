/**
 * M4i: the Store's art (contract). Pixel art only (src/game/pixel/icons/storeIcons.ts, src/game/pixel/story/storeCard.ts),
 * made when a screen first shows it, so a game with the store off never paints any of it. No picture carries words,
 * prices or numbers.
 *
 *   const key = storeKeys.pack(packStep(i, packs.length));
 *   ensureStoreArt(scene, key, DPR);  scene.add.image(x, y, key).setDisplaySize(STORE_PACK.w, STORE_PACK.h);
 *   ensureStoreArt(scene, storeKeys.speed, DPR);  ... setDisplaySize(STORE_ICON, STORE_ICON) on the timer's button
 *   ensureStoreArt(scene, storeKeys.header, DPR);  scene.add.image(x, y, storeKeys.header).setScale(pixelCardScale(k, DPR));
 *   ... releaseStoreArt(scene) when the Store sheet closes: the header and the packs give their memory back.
 */

/** Nominal px of a Cryo-stock pack (48 art px square: whole at 1x and 2x). */
export const STORE_PACK = { w: 96, h: 96 } as const;
/** Nominal px of the speed-up and ad icons (16 art px square); a tight button may show them at half, 16. */
export const STORE_ICON = 32;
/** Nominal px of the header scene (180 x 60 art px, a call card's shape); `pixelCardScale` keeps its art px whole. */
export const STORE_HEADER = { w: 360, h: 120 } as const;

/** The packs, smallest first: one canister, three on a tray, six in a carry frame, twelve in a ship's case. */
export const PACK_STEPS = [1, 2, 3, 4] as const;
export type PackStep = (typeof PACK_STEPS)[number];
/** Canisters in each pack's picture. They show more and less, never an exact amount: the card's number does that. */
export const PACK_CANISTERS: Readonly<Record<PackStep, number>> = { 1: 1, 2: 3, 3: 6, 4: 12 };

export const storeKeys = {
  /** STORE_PACK. */
  pack: (step: PackStep) => `store.pack.${step}`,
  /** STORE_ICON. A timer cut short, for the button on a timer. */
  speed: 'store.speed',
  /** STORE_ICON. A short film on a ship's screen, for the rewarded ad's offer. */
  ad: 'store.ad',
  /** STORE_HEADER. The Ember's cryo stores: the racks, the hatch counter and whoever keeps it. */
  header: 'store.header',
} as const;

/** The picture for the pack at `index` of `count` packs listed smallest first (fewer than four spread over the four). */
export function packStep(index: number, count: number): PackStep {
  const last = PACK_STEPS.length - 1;
  const at = count > 1 ? Math.round((index / (count - 1)) * last) : 0;
  return PACK_STEPS[Math.max(0, Math.min(last, at))]!;
}

export function storeTextures(): { key: string; w: number; h: number }[] {
  return [
    ...PACK_STEPS.map((n) => ({ key: storeKeys.pack(n), ...STORE_PACK })),
    { key: storeKeys.speed, w: STORE_ICON, h: STORE_ICON },
    { key: storeKeys.ad, w: STORE_ICON, h: STORE_ICON },
    { key: storeKeys.header, ...STORE_HEADER },
  ];
}
