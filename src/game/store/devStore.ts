/**
 * The dev switch for the store's screens: `?store=fake` (switched on, with a pretend provider) or `?store=on`
 * (switched on, nothing configured). Only in a dev build and only against the local backend: the real switch is the
 * server's, and a production build never reads the address.
 */
export type DevStoreMode = 'on' | 'fake';

export function devStoreMode(search: string, dev: boolean, local: boolean): DevStoreMode | null {
  if (!dev || !local) return null;
  const mode = new URLSearchParams(search).get('store');
  return mode === 'on' || mode === 'fake' ? mode : null;
}
