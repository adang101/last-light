/**
 * IndexedDB cache for baked images, so only the first launch pays for the bake. Keys carry an
 * ART_VERSION (bump it when models, materials or lighting change), the map id and the quality tier.
 */
export const ART_VERSION = 19;

/** Quality tier from the device pixel ratio the game renders at: sprites are baked at one of three sizes. */
export function dprTier(dpr: number): 1 | 1.5 | 2 {
  return dpr >= 2 ? 2 : dpr >= 1.5 ? 1.5 : 1;
}

/** Bake pixels per world pixel for a tier. */
export function bakeScale(dpr: number): number {
  const t = dprTier(dpr);
  return t === 2 ? 2.2 : t === 1.5 ? 1.8 : 1.4;
}

export interface KeyParts {
  map: string;
  dpr: number;
  /** What the image is: `unit:rifleman`, `ground:<sig>:r2`, `obj:full:1:0:r3`, `title:landscape:1600x900`... */
  what: string;
}

export function artKey(p: KeyParts): string {
  return `v${ART_VERSION}|${p.map}|t${dprTier(p.dpr)}|${p.what}`;
}

/** Compact signature of a tile grid (changes when cover is destroyed). */
export function gridSignature(tiles: readonly (readonly string[])[]): string {
  const code: Record<string, string> = {
    open: '.',
    half: 'h',
    full: 'F',
    high: '^',
    hazard: '~',
    destructible: 'D',
  };
  return tiles.map((r) => r.map((t) => code[t] ?? '?').join('')).join('/');
}

/** Viewport size class for the title key art (baked once per class, not per pixel size). */
export function viewportClass(w: number, h: number): string {
  const orient = h > w ? 'portrait' : 'landscape';
  const long = Math.max(w, h);
  const bucket = long <= 900 ? 'S' : long <= 1500 ? 'M' : 'L';
  return `${orient}-${bucket}`;
}

const DB = 'lastlight-art';
const STORE = 'img';

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
const db = () => (dbPromise ??= open());

export async function cacheGet(key: string): Promise<HTMLCanvasElement | null> {
  const d = await db();
  if (!d) return null;
  const blob = await new Promise<Blob | null>((resolve) => {
    try {
      const r = d.transaction(STORE).objectStore(STORE).get(key);
      r.onsuccess = () => resolve((r.result as Blob | undefined) ?? null);
      r.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  if (!blob) return null;
  try {
    const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'premultiply' });
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d')?.drawImage(bmp, 0, 0);
    bmp.close();
    return c;
  } catch {
    return null;
  }
}

/** Fire-and-forget store (PNG-encodes off the critical path). */
export async function cachePut(key: string, canvas: HTMLCanvasElement): Promise<void> {
  const d = await db();
  if (!d) return;
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );
  if (!blob) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = d.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

/** Drop everything cached under an older art version. */
export async function cachePrune(): Promise<void> {
  const d = await db();
  if (!d) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = d.transaction(STORE, 'readwrite');
      const st = tx.objectStore(STORE);
      const cur = st.openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c) return;
        if (!String(c.key).startsWith(`v${ART_VERSION}|`)) c.delete();
        c.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
