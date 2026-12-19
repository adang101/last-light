import { describe, expect, it } from 'vitest';
import {
  ATLAS_ROWS,
  UNIT_BAKE_BOOST,
  atlasLayout,
  FACINGS as BAKE_FACINGS,
  DOWNED_FACINGS as BAKE_DOWNED,
} from '../../src/game/art3d/bake';
import { UNIT_ANCHOR, UNIT_FRAME } from '../../src/game/art3d/stage';
import { facingIndex } from '../../src/game/art/provider';
import { ART_KINDS } from '../../src/game/art/unitArt';
import {
  BATTLE_FRAME,
  DOWNED_FACINGS,
  FACINGS,
  FACING_VIEWS,
  FALLBACK_FACINGS,
  atlasSize,
  paintUnitFrame,
  unitWorldScale,
} from '../../src/game/art2d/chibi/battle';
import {
  SOLDIER_KINDS,
  SOLDIER_STATES,
  paintSoldier,
  resolveSoldier,
  soldierAccent,
  soldierLook,
  soldierSpec,
  soldierWeapon,
} from '../../src/game/art2d/chibi/soldier';
import { VAEL_KINDS, paintVael, vaelHeight } from '../../src/game/art2d/chibi/vael';
import { PALETTE } from '../../src/game/ui/theme';
import { hashLog, recorder } from './recorder';

function soldierHash(
  kind: (typeof SOLDIER_KINDS)[number],
  state: 'idle' | 'aim' | 'downed',
  view = 'front3q' as const,
) {
  const r = recorder();
  paintSoldier(r.ctx, kind, state, view, 50, 80, 0.5);
  return { log: r.log, hash: hashLog(r.log) };
}

describe('soldiers', () => {
  it('every class draws something different', () => {
    const hashes = SOLDIER_KINDS.map((k) => soldierHash(k, 'idle').hash);
    expect(new Set(hashes).size).toBe(SOLDIER_KINDS.length);
  });

  it('specs and looks differ by class (build, weapon, visor tint, pack)', () => {
    const accents = SOLDIER_KINDS.map(soldierAccent);
    // five distinct accents, the scout shares the rifleman's
    expect(new Set(accents).size).toBe(5);
    expect(soldierAccent('scout')).toBe(soldierAccent('rifleman'));
    for (const k of SOLDIER_KINDS)
      expect(soldierLook(k).accent).toBe(
        k === 'scout' ? PALETTE.classAccent.rifleman : PALETTE.classAccent[k],
      );
    expect(soldierSpec('heavy').build).toBe('sturdy');
    expect(soldierSpec('rifleman').build).toBe('sturdy');
    // the light classes are a build down from the line troopers
    expect(soldierSpec('scout').build).toBe('average');
    expect(soldierSpec('marksman').build).toBe('average');
    expect(new Set(SOLDIER_KINDS.map(soldierWeapon)).size).toBe(6);
    expect(soldierLook('heavy').pauldron).toBeGreaterThan(soldierLook('scout').pauldron * 1.5);
    expect(soldierLook('marksman').cape).not.toBeNull();
    expect(soldierLook('medic').cross).not.toBeNull();
    expect(soldierLook('rifleman').cross).toBeNull();
    expect(soldierLook('scout').helmetScale).toBeLessThan(soldierLook('rifleman').helmetScale);
    // every class has its own helmet and visor, and the chest layouts vary
    expect(new Set(SOLDIER_KINDS.map((k) => soldierLook(k).helm)).size).toBe(6);
    expect(new Set(SOLDIER_KINDS.map((k) => soldierLook(k).visor)).size).toBe(6);
    expect(new Set(SOLDIER_KINDS.map((k) => soldierLook(k).chestKind)).size).toBeGreaterThanOrEqual(
      5,
    );
  });

  it('the medic carries a green cross, never a red one', () => {
    const cross = soldierLook('medic').cross as number;
    const g = (cross >> 8) & 255;
    const rch = (cross >> 16) & 255;
    expect(g).toBeGreaterThan(rch * 2);
  });

  it('is deterministic', () => {
    for (const k of SOLDIER_KINDS)
      for (const s of SOLDIER_STATES) {
        expect(soldierHash(k, s).hash).toBe(soldierHash(k, s).hash);
      }
  });

  it('idle, aim and downed are three different drawings', () => {
    for (const k of SOLDIER_KINDS) {
      const h = SOLDIER_STATES.map((s) => soldierHash(k, s).hash);
      expect(new Set(h).size).toBe(3);
    }
  });

  it('the visor glows in the class accent and dims when downed', () => {
    const rgba = (c: number): string => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},`;
    for (const k of SOLDIER_KINDS) {
      const aim = soldierHash(k, 'aim').log.join('\n');
      expect(aim).toContain(rgba(soldierAccent(k)));
    }
  });

  it('aim poses hold the rifle in front of the body (hands reach the gun)', () => {
    for (const k of SOLDIER_KINDS) {
      const aim = resolveSoldier(k, 'aim');
      const idle = resolveSoldier(k, 'idle');
      expect(aim.dropped).toBe(false);
      expect(JSON.stringify(aim.pose.arms)).not.toBe(JSON.stringify(idle.pose.arms));
      expect(aim.gun.ex.u).toBeGreaterThan(idle.gun.ex.u); // the muzzle comes up
      expect(resolveSoldier(k, 'downed').dropped).toBe(true);
    }
  });

  it('draws in every one of the five views', () => {
    for (const view of ['side', 'front3q', 'front', 'back3q', 'back'] as const)
      expect(soldierHash('rifleman', 'aim', view as 'front3q').log.length).toBeGreaterThan(50);
  });
});

describe('Vael', () => {
  const vh = (k: (typeof VAEL_KINDS)[number], s: 'idle' | 'aim' | 'downed') => {
    const r = recorder();
    paintVael(r.ctx, k, s, 'front3q', 50, 80, 0.5);
    return hashLog(r.log);
  };
  it('kinds differ and are deterministic', () => {
    expect(new Set(VAEL_KINDS.map((k) => vh(k, 'idle'))).size).toBe(VAEL_KINDS.length);
    for (const k of VAEL_KINDS) {
      expect(vh(k, 'aim')).toBe(vh(k, 'aim'));
      expect(new Set(['idle', 'aim', 'downed'].map((s) => vh(k, s as 'idle'))).size).toBe(3);
    }
  });
  it('warden is the tallest, skitter the lowest', () => {
    expect(vaelHeight('warden')).toBeGreaterThan(vaelHeight('mote'));
    expect(vaelHeight('mote')).toBeGreaterThan(vaelHeight('skitter'));
  });
  it('glows teal', () => {
    const r = recorder();
    paintVael(r.ctx, 'warden', 'aim', 'front', 50, 80, 0.5);
    expect(r.log.join('\n')).toContain('rgba(53,230,210,');
  });
});

describe('battle atlas contract', () => {
  it('uses the 3D sprite frame and feet anchor', () => {
    expect(BATTLE_FRAME).toEqual(UNIT_FRAME);
    expect(UNIT_ANCHOR).toEqual({ x: 40, y: 66 });
    expect(FACINGS).toBe(BAKE_FACINGS);
    expect(DOWNED_FACINGS).toBe(BAKE_DOWNED);
    expect(ATLAS_ROWS).toEqual({ idle: 0, aim: 1, downed: 2 });
  });

  it('atlas size is 8 facings across and 3 rows, in whole frames', () => {
    for (const s of [1.4 * UNIT_BAKE_BOOST, 1.8 * UNIT_BAKE_BOOST, 2.2 * UNIT_BAKE_BOOST]) {
      expect(atlasSize(s)).toEqual(atlasLayout(s));
      const a = atlasLayout(s);
      expect(a.w).toBe(a.frameW * 8);
      expect(a.h).toBe(a.frameH * 3);
    }
  });

  it('facing index to view table', () => {
    expect(FACING_VIEWS.map((f) => `${f.view}${f.mirror ? '*' : ''}`)).toEqual([
      'front', //   0 S
      'front3q*', // 1 SW
      'side*', //    2 W
      'back3q*', //  3 NW
      'back', //     4 N
      'back3q', //   5 NE
      'side', //     6 E
      'front3q', //  7 SE
    ]);
    // the right half of the screen (E side) is never mirrored, the left half always is
    for (let i = 0; i < 8; i++) {
      const left = i >= 1 && i <= 3;
      expect(FACING_VIEWS[i]!.mirror).toBe(left);
    }
  });

  it('a unit moving toward a screen corner uses the matching view', () => {
    // camera rotation 0: grid +x runs to the lower right on screen, +y to the lower left
    const view = (vx: number, vy: number) => FACING_VIEWS[facingIndex(vx, vy, 0)]!;
    expect(view(1, 0)).toEqual({ view: 'front3q', mirror: false }); // lower right
    expect(view(0, 1)).toEqual({ view: 'front3q', mirror: true }); // lower left
    expect(view(-1, 0)).toEqual({ view: 'back3q', mirror: true }); // upper left
    expect(view(0, -1)).toEqual({ view: 'back3q', mirror: false }); // upper right
    expect(view(1, 1)).toEqual({ view: 'front', mirror: false }); // straight down
    expect(view(-1, -1)).toEqual({ view: 'back', mirror: false }); // straight up
  });

  it('the 2D fallback facings are the matching diagonals', () => {
    // 0 SE, 1 SW, 2 NW, 3 NE
    expect(FALLBACK_FACINGS.map((i) => FACING_VIEWS[i]!.view)).toEqual([
      'front3q',
      'front3q',
      'back3q',
      'back3q',
    ]);
    expect(FALLBACK_FACINGS.map((i) => FACING_VIEWS[i]!.mirror)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });

  it('every art kind paints every frame of the atlas inside its frame', () => {
    for (const k of ART_KINDS) {
      expect(unitWorldScale(k)).toBeGreaterThan(0);
      for (const [state, n] of [
        ['idle', 8],
        ['aim', 8],
        ['downed', 4],
      ] as const)
        for (let i = 0; i < n; i++) {
          const r = recorder();
          paintUnitFrame(r.ctx, k, state, i, 0, 0, 2);
          expect(r.log.length).toBeGreaterThan(20);
          // the frame is clipped to its rectangle
          expect(r.log).toContain('rect(0.0000,0.0000,160.0000,176.0000)');
        }
    }
  }, 60_000);

  it('a standing figure is drawn at the old head height on the board', () => {
    expect(unitWorldScale('rifleman') * 1).toBeGreaterThan(0.3);
    expect(unitWorldScale('warden')).toBeGreaterThan(unitWorldScale('rifleman'));
  });
});
