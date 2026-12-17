import { describe, expect, it } from 'vitest';
import { M4B_CONSTRUCTS, VAEL_KINDS, paintVael, vaelHeight } from '../../src/game/art2d/chibi/vael';
import { unitWorldScale } from '../../src/game/art2d/chibi/battle';
import {
  ART_KINDS,
  ART_VARIANTS,
  artKindFor,
  artKindOfUnit,
  withVariants,
} from '../../src/game/art/unitArt';
import { sideOfKind } from '../../src/game/art3d/outline';
import { hashLog, recorder } from './recorder';

const draw = (k: (typeof VAEL_KINDS)[number], s: 'idle' | 'aim' | 'downed', view = 'front3q') => {
  const r = recorder();
  paintVael(r.ctx, k, s, view as 'front3q', 50, 80, 0.5);
  return r.log;
};

describe('M4b Aegis constructs (battle sheets)', () => {
  it('has the five Aegis units, the Castellan, their state looks and the field turret', () => {
    for (const k of [
      'sentry',
      'stalker',
      'colossus',
      'walker',
      'skiff',
      'hierarch',
      'stalker_cloak',
      'colossus_enraged',
      'walker_crippled',
      'turret',
    ] as const) {
      expect(VAEL_KINDS).toContain(k);
      expect(ART_KINDS).toContain(k);
      expect(unitWorldScale(k)).toBeGreaterThan(0);
    }
    expect(M4B_CONSTRUCTS.length).toBeGreaterThanOrEqual(10);
  });

  it('every construct draws idle, aim and downed in every view, each different', () => {
    for (const k of M4B_CONSTRUCTS) {
      for (const v of ['side', 'front3q', 'front', 'back3q', 'back'])
        for (const s of ['idle', 'aim', 'downed'] as const)
          expect(draw(k, s, v).length, `${k} ${s} ${v}`).toBeGreaterThan(20);
      const hashes = (['idle', 'aim', 'downed'] as const).map((s) => hashLog(draw(k, s)));
      expect(new Set(hashes).size, k).toBe(3);
    }
  });

  it('the state looks differ from their base kinds', () => {
    for (const [base, variant] of Object.entries(ART_VARIANTS))
      expect(hashLog(draw(base as 'stalker', 'idle'))).not.toBe(
        hashLog(draw(variant as 'stalker', 'idle')),
      );
  });

  it('keeps the cloaked Stalker readable: a bright rim and seams over a faint body', () => {
    const log = draw('stalker_cloak', 'idle').join('\n');
    expect(log).toContain('rgba(191,248,240,'); // the rim
    expect(log).toMatch(/globalAlpha=0\.2/);
  });

  it('the enraged Bulwark burns hot, the calm one teal', () => {
    expect(draw('colossus_enraged', 'aim').join('\n')).toContain('rgba(255,90,46,');
    expect(draw('colossus', 'aim').join('\n')).not.toContain('rgba(255,90,46,');
  });

  it('heights: the Castellan towers, the Breaker over the Lancer, the turret lowest', () => {
    expect(vaelHeight('hierarch')).toBeGreaterThan(vaelHeight('walker'));
    expect(vaelHeight('walker')).toBeGreaterThan(vaelHeight('sentry'));
    for (const k of M4B_CONSTRUCTS) expect(vaelHeight('turret')).toBeLessThanOrEqual(vaelHeight(k));
  });

  it('picks the art kind for a unit as it stands', () => {
    expect(artKindFor('sentry', 'enemy')).toBe('sentry');
    expect(artKindOfUnit({ defId: 'stalker', team: 'enemy', cloaked: true })).toBe('stalker_cloak');
    expect(artKindOfUnit({ defId: 'stalker', team: 'enemy' })).toBe('stalker');
    expect(artKindOfUnit({ defId: 'colossus', team: 'enemy', enraged: true })).toBe(
      'colossus_enraged',
    );
    expect(artKindOfUnit({ defId: 'walker', team: 'enemy', legsDown: true })).toBe(
      'walker_crippled',
    );
    expect(artKindOfUnit({ defId: 'rifleman', team: 'player', cloaked: true })).toBe('rifleman');
    expect(withVariants(['stalker', 'rifleman']).sort()).toEqual(
      ['rifleman', 'stalker', 'stalker_cloak'].sort(),
    );
  });

  it('outlines constructs as Vael, the turret as squad', () => {
    expect(sideOfKind('turret')).toBe('squad');
    expect(sideOfKind('engineer')).toBe('squad');
    for (const k of M4B_CONSTRUCTS.filter((x) => x !== 'turret'))
      expect(sideOfKind(k)).toBe('vael');
    expect(sideOfKind('kel_vas')).toBe('vael');
  });
});
