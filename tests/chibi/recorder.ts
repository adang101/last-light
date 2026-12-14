/** A 2D context that records every call and property write, so drawing can be hashed and inspected. */
export interface Recorder {
  ctx: CanvasRenderingContext2D;
  log: string[];
}

const fmt = (v: unknown): string => {
  if (typeof v === 'number') return Number.isFinite(v) ? v.toFixed(4) : String(v);
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object') return 'obj';
  return String(v);
};

export function recorder(): Recorder {
  const log: string[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(t, prop: string) {
      if (prop in t) return t[prop];
      return (...args: unknown[]) => {
        log.push(`${prop}(${args.map(fmt).join(',')})`);
        return undefined;
      };
    },
    set(t, prop: string, value) {
      t[prop] = value;
      log.push(`${prop}=${fmt(value)}`);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, log };
}

/** FNV-1a hash of the recorded drawing. */
export function hashLog(log: readonly string[]): number {
  let h = 0x811c9dc5;
  for (const line of log) {
    for (let i = 0; i < line.length; i++) {
      h ^= line.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 10;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
