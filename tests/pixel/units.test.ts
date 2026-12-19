import { describe, expect, it } from 'vitest';
import {
  ATLAS_ROWS,
  PIXEL_KIND_OF_ART,
  PIXEL_UNITS,
  PIXEL_UNIT_KINDS,
  POSE_FRAMES,
  UNIT_POSES,
  bakeFrame,
  frameName,
  frameTable,
  pixelKindFor,
  pixelKindOfUnit,
  rampSwap,
  type PixelUnitKind,
} from '../../src/game/pixel/atlas';
import { PALETTE, ACCENT, RED } from '../../src/game/pixel/palette';
import { soldierFrame } from '../../src/game/pixel/soldier';
import { ART_KINDS } from '../../src/game/art/unitArt';
import { CLASSES } from '../../src/data/classes';
import { BOSS_UNITS, ENEMIES } from '../../src/data/enemies';

const valid = (px: Uint8Array): boolean => px.every((c) => c < PALETTE.length);

describe('P1 pixel battle units', () => {
  it('every game unit kind maps to its own pixel spec', () => {
    expect(Object.keys(PIXEL_KIND_OF_ART).sort()).toEqual([...ART_KINDS].sort());
    for (const k of Object.values(PIXEL_KIND_OF_ART)) expect(PIXEL_UNITS[k]).toBeDefined();
    for (const c of CLASSES) expect(pixelKindFor(c.id, 'player')).toBe(c.id);
    for (const e of [...ENEMIES, ...BOSS_UNITS]) expect(pixelKindFor(e.id, 'enemy')).toBe(e.id);
    expect(pixelKindFor('turret', 'player')).toBe('turret');
    expect(pixelKindOfUnit({ defId: 'stalker', team: 'enemy', cloaked: true })).toBe(
      'stalker_cloak',
    );
    expect(pixelKindOfUnit({ defId: 'colossus', team: 'enemy', enraged: true })).toBe(
      'colossus_enraged',
    );
    expect(pixelKindOfUnit({ defId: 'walker', team: 'enemy', legsDown: true })).toBe(
      'walker_crippled',
    );
  });

  it('frame tables are well formed', () => {
    expect(ATLAS_ROWS).toBe(UNIT_POSES.reduce((n, p) => n + POSE_FRAMES[p], 0));
    for (const k of PIXEL_UNIT_KINDS) {
      const spec = PIXEL_UNITS[k];
      const t = frameTable(spec);
      expect(t.length).toBe(8 * ATLAS_ROWS);
      expect(new Set(t.map((f) => f.name)).size).toBe(t.length);
      for (const f of t) {
        expect(f.x + f.w).toBeLessThanOrEqual(spec.cell.w * 8);
        expect(f.y + f.h).toBeLessThanOrEqual(spec.cell.h * ATLAS_ROWS);
        expect(f.name).toBe(frameName(f.pose, f.facing, f.frame));
      }
      expect(spec.cell.w % 8).toBe(0);
      expect(spec.cell.h % 8).toBe(0);
    }
  });

  it('standing heights sit in each unit band, feet on the anchor, inside the cell', () => {
    for (const k of PIXEL_UNIT_KINDS) {
      const spec = PIXEL_UNITS[k];
      for (const facing of [0, 2, 5, 7]) {
        const b = bakeFrame(k, 'idle', facing, 0);
        expect([b.w, b.h]).toEqual([spec.cell.w, spec.cell.h]);
        expect(valid(b.px)).toBe(true);
        const bb = b.bounds();
        expect(bb, k).not.toBeNull();
        if (!bb) continue;
        const h = bb.y1 - bb.y0 + 1;
        expect(h, `${k} ${facing}`).toBeGreaterThanOrEqual(spec.height[0]);
        expect(h, `${k} ${facing}`).toBeLessThanOrEqual(spec.height[1]);
        expect(bb.y1, k).toBeLessThan(spec.cell.h - 1);
        expect(bb.y1, k).toBeGreaterThanOrEqual(spec.anchor.y - 26);
        expect(bb.x0, k).toBeGreaterThan(0);
        expect(bb.y0, k).toBeGreaterThan(0);
        expect(bb.x1, k).toBeLessThan(spec.cell.w - 1);
      }
    }
  }, 60_000);

  it('action poses stay inside the cell and keep the palette limited', () => {
    for (const k of PIXEL_UNIT_KINDS) {
      const spec = PIXEL_UNITS[k];
      const cols = new Set<number>();
      for (const [pose, fr, facing] of [
        ['idle', 1, 0],
        ['walk', 1, 6],
        ['shoot', 0, 7],
        ['hit', 0, 3],
        ['downed', 0, 1],
        ['downed', 1, 6],
      ] as const) {
        const b = bakeFrame(k, pose, facing, fr);
        const bb = b.bounds();
        expect(bb, `${k} ${pose}`).not.toBeNull();
        if (bb) {
          expect(bb.x0, `${k} ${pose}`).toBeGreaterThanOrEqual(0);
          expect(bb.y0, `${k} ${pose}`).toBeGreaterThan(0);
          expect(bb.x1, `${k} ${pose}`).toBeLessThan(spec.cell.w);
          expect(bb.y1, `${k} ${pose}`).toBeLessThan(spec.cell.h);
        }
        for (const c of b.colours()) cols.add(c);
      }
      expect(cols.size, k).toBeLessThanOrEqual(spec.faction === 'squad' ? 40 : 30);
    }
  }, 60_000);

  it('baking is deterministic and the rifleman is the approved style test', () => {
    const k: PixelUnitKind = 'colossus';
    expect(bakeFrame(k, 'walk', 3, 2).px).toEqual(bakeFrame(k, 'walk', 3, 2).px);
    // Screen facing 0 (toward the camera) is grid SE.
    expect(bakeFrame('rifleman', 'aim', 0).px).toEqual(soldierFrame('SE', 'aim').px);
    expect(bakeFrame('rifleman', 'idle', 1, 2).px).toEqual(soldierFrame('S', 'idle', 2).px);
  });

  it('a shoot frame differs from aim (muzzle flash) and classes differ', () => {
    for (const k of ['rifleman', 'heavy', 'warden', 'thresher'] as const)
      expect(bakeFrame(k, 'shoot', 7, 0).px).not.toEqual(bakeFrame(k, 'aim', 7, 0).px);
    const classes = ['rifleman', 'marksman', 'heavy', 'engineer', 'medic', 'scout'] as const;
    const sigs = classes.map((c) => Array.from(bakeFrame(c, 'idle', 0).px).join(','));
    expect(new Set(sigs).size).toBe(classes.length);
  });

  it('ramp swaps map a ramp tone for tone', () => {
    const m = rampSwap(ACCENT, RED);
    expect(m.get(ACCENT[0] as number)).toBe(RED[0]);
    expect(m.size).toBe(ACCENT.length);
  });
});
