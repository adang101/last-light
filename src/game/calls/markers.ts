/**
 * The calls on the war table (M4k; pure): the ring under the call's marker, then the link and lead marks over it, all
 * on the hex's centre. A hex that already has something on it (a story site, a squad, a strike) keeps its middle: the
 * call steps down and to the left, without its ring, so neither hides the other. Cheap: it runs every frame and only
 * reads the open calls.
 */
import { CALL_OPEN } from '../../data/calls';
import type { ArchetypeId } from '../../data/calls';
import type { ColonyState } from '../../shared/colony';
import { parseHexKey } from '../../shared/eden/hex';
import { CALL_FRAME_MS, callRingKey, edenKeys, hexToScreen } from '../eden/art';
import type { MarkerSprite } from '../squads/missionLayers';

/** Where a call's marker stands on a hex something else has the middle of. */
export const CALL_ASIDE = { x: -24, y: 14 } as const;

/** The place of a call that closed this session: drawn unlit and struck out, with no ring. */
export interface SpentCall {
  hex: string;
  archetype: ArchetypeId;
}

export function callMarkers(
  state: Pick<ColonyState, 'calls'>,
  minute: number,
  timeMs: number,
  still: boolean,
  taken: ReadonlySet<string>,
  spent: readonly SpentCall[] = [],
): MarkerSprite[] {
  const out: MarkerSprite[] = [];
  const frame = still ? 0 : Math.floor(timeMs / CALL_FRAME_MS) % 2;
  const open = state.calls?.open ?? [];
  const at = (hex: string): { x: number; y: number } | null => {
    const h = parseHexKey(hex);
    if (!h) return null;
    const p = hexToScreen(h.q, h.r);
    return taken.has(hex) ? { x: p.x + CALL_ASIDE.x, y: p.y + CALL_ASIDE.y } : p;
  };
  for (const s of spent) {
    if (open.some((c) => c.hex === s.hex)) continue;
    const p = at(s.hex);
    if (!p) continue;
    out.push({
      id: `spent:${s.hex}`,
      missionId: '',
      kind: 'call',
      key: edenKeys.callSpent(s.archetype),
      x: p.x,
      y: p.y,
      alpha: 1,
      hex: s.hex,
    });
  }
  for (const c of open) {
    const p = at(c.hex);
    if (!p) continue;
    const base = { missionId: '', callId: c.id, hex: c.hex, x: p.x, y: p.y, alpha: 1 };
    const running = c.missionId === undefined;
    const left = c.closesAt - minute;
    if (running && left <= 0) continue;
    // With a squad on its way the clock has stopped: no ring.
    if (running && !taken.has(c.hex)) {
      out.push({
        ...base,
        id: `${c.id}:ring`,
        kind: 'call_ring',
        key: callRingKey(left, c.closesAt - c.openedAt || CALL_OPEN[0], frame),
      });
    }
    out.push({ ...base, id: c.id, kind: 'call', key: edenKeys.callMarker(c.archetype, frame) });
    if (c.pair !== undefined && open.some((x) => x.id === c.pair)) {
      out.push({ ...base, id: `${c.id}:link`, kind: 'call_mark', key: edenKeys.callLink });
    }
    if (c.chain > 1) {
      out.push({ ...base, id: `${c.id}:lead`, kind: 'call_mark', key: edenKeys.callLead });
    }
  }
  return out;
}
