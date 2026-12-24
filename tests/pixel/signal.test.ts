import { describe, expect, it } from 'vitest';
import en from '../../src/i18n/locales/en.json';
import {
  CELL_W,
  COMMS_FRAMES,
  COMMS_MODES,
  CORE_FRAMES,
  ROOM_H,
  SIGNAL_ICON,
  SIGNAL_ICONS,
  SIGNAL_SOURCE_IDS,
  colonyKeys,
  signalTextures,
} from '../../src/game/colony/art';
import { paintSignalKey, signalPixelArt } from '../../src/game/colony/signalArt';
import { pixelColonyKey, pixelColonyKeys } from '../../src/game/colony/pixelArt';
import { placeholderSpecs } from '../../src/game/colony/placeholderArt';
import { colonyJobs } from '../../src/game/art3d/colony/bake';
import {
  FIELD_FRAMES,
  FRAMES,
  PULSE_FRAMES,
  QUIET_LEVELS,
  RECON_FRAMES,
  SIGNAL_LEVELS,
  SWEEP_FRAMES,
  edenKeys,
  edenTextures,
  quietLevel,
  signalLevel,
} from '../../src/game/eden/art';
import { isSignalPiece, paintSignalPiece } from '../../src/game/eden/signalDecals';
import { placeholderEdenSpecs } from '../../src/game/eden/placeholderArt';
import { pixelArtFor } from '../../src/game/pixel/icons';
import { pixelHash } from '../../src/game/pixel/icons/ink';
import {
  SIGNAL_ICON_IDS,
  SIGNAL_SOURCE_ICON_IDS,
  signalIcon,
} from '../../src/game/pixel/icons/signalIcons';
import { AF } from '../../src/game/pixel/eden/inks';
import { pieceArt } from '../../src/game/pixel/eden/pieces';
import { improvementModel } from '../../src/game/pixel/eden/models';
import * as ES from '../../src/game/pixel/eden/signal';
import { OUTLINE, PALETTE, TRANSPARENT } from '../../src/game/pixel/palette';
import type { PixelBuffer } from '../../src/game/pixel/buffer';
import { COMMS, DAMPENER, shipRoom } from '../../src/game/pixel/ship/rooms';
import * as SS from '../../src/game/pixel/ship/signal';
import { WORLD_W } from '../../src/game/colony/layout';

const inPalette = (b: PixelBuffer): boolean => b.px.every((c) => c < PALETTE.length);
const lit = (b: PixelBuffer): number => [...b.px].filter((c) => c !== TRANSPARENT).length;

describe('M4d the Signal: the cutaway', () => {
  it('paints the Dampener Core and the Comms Array at every tier, deterministic and distinct', () => {
    for (const [type, cells] of [
      ['dampener_core', 2],
      ['comms_array', 1],
    ] as const) {
      const hashes = new Set<number>();
      for (const tier of [1, 2, 3]) {
        const a = shipRoom(type, tier, cells);
        const b = shipRoom(type, tier, cells);
        expect([a.base.w, a.base.h], type).toEqual([cells * CELL_W, ROOM_H]);
        expect(pixelHash(a.base)).toBe(pixelHash(b.base));
        expect(pixelHash(a.fg)).toBe(pixelHash(b.fg));
        expect(inPalette(a.base) && inPalette(a.fg)).toBe(true);
        // the depth effect: a window on the stars behind and foreground pieces over the crew
        expect(a.windows.length, `${type} t${tier}`).toBeGreaterThan(0);
        expect(lit(a.fg), `${type} t${tier}`).toBeGreaterThan(100);
        hashes.add(pixelHash(a.base));
      }
      expect(hashes.size, type).toBe(3);
    }
  }, 60_000);

  it('keeps the rooms no longer the Sensor Suite stand-ins', () => {
    const sensor = pixelHash(shipRoom('sensor_suite', 1, 1).base);
    expect(pixelHash(shipRoom('comms_array', 1, 1).base)).not.toBe(sensor);
    expect(pixelHash(shipRoom('dampener_core', 1, 2).base)).not.toBe(
      pixelHash(shipRoom('sensor_suite', 1, 2).base),
    );
  });

  it('draws the working frames over the room geometry, each frame and mode its own', () => {
    expect(SS.CORE_FRAMES).toBe(CORE_FRAMES);
    expect(SS.COMMS_FRAMES).toBe(COMMS_FRAMES);
    expect([...SS.COMMS_MODES]).toEqual([...COMMS_MODES]);
    const core = Array.from({ length: CORE_FRAMES }, (_, f) => SS.coreActive(f));
    for (const b of core) {
      expect([b.w, b.h]).toEqual([2 * CELL_W, ROOM_H]);
      expect(inPalette(b)).toBe(true);
      // the heart is lit in every frame
      expect(b.get(DAMPENER.cx, DAMPENER.heartTop + 10)).not.toBe(TRANSPARENT);
    }
    expect(new Set(core.map(pixelHash)).size).toBe(CORE_FRAMES);
    const comms = COMMS_MODES.flatMap((m) =>
      Array.from({ length: COMMS_FRAMES }, (_, f) => SS.commsActive(m, f)),
    );
    for (const b of comms) {
      expect([b.w, b.h]).toEqual([CELL_W, ROOM_H]);
      expect(inPalette(b)).toBe(true);
    }
    expect(new Set(comms.map(pixelHash)).size).toBe(comms.length);
    // the mode's lamp: amber on broadcast, green on tight-beam, never both
    const amber = (b: PixelBuffer) => b.get(COMMS.lamps.x + 1, COMMS.lamps.y + 1) !== TRANSPARENT;
    const green = (b: PixelBuffer) => b.get(COMMS.lamps.x + 8, COMMS.lamps.y + 1) !== TRANSPARENT;
    expect(amber(SS.commsActive('broadcast', 0)) && !green(SS.commsActive('broadcast', 0))).toBe(
      true,
    );
    expect(green(SS.commsActive('tight', 0)) && !amber(SS.commsActive('tight', 0))).toBe(true);
    expect(pixelHash(SS.coreActive(1))).toBe(pixelHash(SS.coreActive(1 + CORE_FRAMES)));
  });
});

describe('M4d the Signal: colony textures and icons', () => {
  it('lists every Signal texture once and paints each at its contract size from the pixel art', () => {
    const tex = signalTextures();
    const keys = tex.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toHaveLength(
      CORE_FRAMES + COMMS_MODES.length * COMMS_FRAMES + SIGNAL_ICONS.length,
    );
    const eager = new Set(pixelColonyKeys());
    const specs = new Set(placeholderSpecs().map((s) => s.key));
    const jobs = new Set(colonyJobs().map((j) => j.key));
    for (const t of tex) {
      const b = signalPixelArt(t.key);
      expect(b, t.key).not.toBeNull();
      const icon = t.key.startsWith('colony.icon.signal.');
      expect([b!.w, b!.h], t.key).toEqual(icon ? [16, 16] : [t.w, t.h]);
      expect(inPalette(b!), t.key).toBe(true);
      expect(lit(b!), t.key).toBeGreaterThan(10);
      if (icon) {
        expect([t.w, t.h]).toEqual([SIGNAL_ICON, SIGNAL_ICON]);
        expect(pixelColonyKey(t.key, WORLD_W), t.key).toBeNull();
        expect(pixelArtFor(t.key), t.key).not.toBeNull();
      } else expect(pixelColonyKey(t.key, WORLD_W), t.key).not.toBeNull();
      expect(eager.has(t.key), t.key).toBe(true);
      expect(specs.has(t.key), t.key).toBe(true);
      expect(jobs.has(t.key), t.key).toBe(true);
    }
    expect(signalPixelArt(colonyKeys.coreActive(0))).not.toBeNull();
    expect(signalPixelArt('colony.fx.fire.0')).toBeNull();
  }, 60_000);

  it('is painted into 2D canvases by the placeholder and the 3D bake', () => {
    let rects = 0;
    const ctx = {
      fillStyle: '',
      fillRect: () => rects++,
      clearRect: () => undefined,
    } as unknown as CanvasRenderingContext2D;
    for (const t of signalTextures()) expect(paintSignalKey(ctx, t.key), t.key).toBe(true);
    expect(rects).toBeGreaterThan(1000);
    expect(paintSignalKey(ctx, 'colony.fx.fire.0')).toBe(false);
  });

  it('has an icon for every Signature source the rules list, and the doctrines, priorities and orders', () => {
    const sources = Object.keys(en)
      .filter((k) => k.startsWith('signal.source.'))
      .map((k) => k.slice('signal.source.'.length));
    expect(sources.length).toBeGreaterThan(10);
    expect([...SIGNAL_SOURCE_ICON_IDS].sort()).toEqual([...sources].sort());
    expect([...SIGNAL_SOURCE_IDS].sort()).toEqual([...sources].sort());
    expect([...SIGNAL_ICON_IDS].sort()).toEqual([...SIGNAL_ICONS].sort());
    for (const id of [
      'signature',
      'detection',
      'spike',
      'silent',
      'overwhelming',
      'suppressor',
      'quiet',
      'go_quiet',
      'tight_beam',
    ])
      expect(SIGNAL_ICON_IDS).toContain(id);
    const hashes = SIGNAL_ICON_IDS.map((id) => pixelHash(signalIcon(id)));
    expect(new Set(hashes).size).toBe(hashes.length);
    for (const id of SIGNAL_ICON_IDS) {
      expect(pixelHash(signalIcon(id))).toBe(pixelHash(signalIcon(id)));
      // a 1 px margin: the outline never runs off the icon
      const b = signalIcon(id);
      const edge = (x: number, y: number) => b.get(x, y) === TRANSPARENT || b.get(x, y) === OUTLINE;
      for (let i = 0; i < 16; i++)
        expect(edge(i, 0) && edge(i, 15) && edge(0, i) && edge(15, i), `${id} ${i}`).toBe(true);
    }
  });
});

describe('M4d the Signal: the war table', () => {
  const signalKeys = () => edenTextures().filter((t) => isSignalPiece(t.key));

  it('draws every Signal key of the Eden contract in its frame, deterministic and in the palette', () => {
    expect(ES.SIGNAL_LEVELS).toBe(SIGNAL_LEVELS);
    expect(ES.PULSE_FRAMES).toBe(PULSE_FRAMES);
    expect(ES.QUIET_LEVELS).toBe(QUIET_LEVELS);
    expect(ES.FIELD_FRAMES).toBe(FIELD_FRAMES);
    expect(ES.SWEEP_FRAMES).toBe(SWEEP_FRAMES);
    expect(ES.RECON_FRAMES).toBe(RECON_FRAMES);
    const ts = signalKeys();
    expect(ts).toHaveLength(
      SIGNAL_LEVELS * PULSE_FRAMES +
        QUIET_LEVELS +
        6 +
        FIELD_FRAMES +
        SWEEP_FRAMES +
        RECON_FRAMES +
        1,
    );
    const hashes = new Set<number>();
    for (const t of ts) {
      const b = pieceArt(t.key);
      expect(b, t.key).not.toBeNull();
      const f = AF[t.frame as keyof typeof AF];
      expect([b!.w, b!.h], t.key).toEqual([f.w, f.h]);
      expect([b!.w * 2, b!.h * 2], t.key).toEqual([FRAMES[t.frame].w, FRAMES[t.frame].h]);
      expect(inPalette(b!), t.key).toBe(true);
      expect(lit(b!), t.key).toBeGreaterThan(8);
      expect(pixelHash(pieceArt(t.key)!)).toBe(pixelHash(b!));
      hashes.add(pixelHash(b!));
    }
    expect(hashes.size).toBe(ts.length);
  }, 60_000);

  it('gives the Pylon its own model and paints the Signal in every 2D source', () => {
    expect(pixelHash(improvementModel('dampener_pylon'))).not.toBe(
      pixelHash(improvementModel('sensor_mast')),
    );
    const specs = new Set(placeholderEdenSpecs().map((s) => s.key));
    let rects = 0;
    const ctx = {
      fillStyle: '',
      fillRect: () => rects++,
    } as unknown as CanvasRenderingContext2D;
    for (const t of signalKeys()) {
      expect(specs.has(t.key), t.key).toBe(true);
      expect(paintSignalPiece(ctx, 1, t.key), t.key).toBe(true);
    }
    expect(rects).toBeGreaterThan(1000);
    expect(paintSignalPiece(ctx, 1, edenKeys.pulse)).toBe(false);
  });

  it('grows the pulse with the noise and the quiet with the dampening', () => {
    const pulseLit = (l: number) => lit(ES.pulse(l, 0));
    for (let l = 2; l <= SIGNAL_LEVELS; l++)
      expect(pulseLit(l), `${l}`).toBeGreaterThan(pulseLit(l - 1));
    for (let l = 2; l <= QUIET_LEVELS; l++)
      expect(lit(ES.quiet(l)), `${l}`).toBeGreaterThan(lit(ES.quiet(l - 1)));
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(signalLevel)).toEqual([0, 1, 2, 2, 3, 3, 4, 4]);
    expect([0, 2, 4, 6, 10].map(quietLevel)).toEqual([0, 1, 2, 3, 3]);
    expect(edenKeys.signalPulse(SIGNAL_LEVELS, PULSE_FRAMES - 1)).toBe('eden.signal.pulse.4.2');
  });
});
