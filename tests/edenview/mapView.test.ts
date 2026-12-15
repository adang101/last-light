import { describe, expect, it } from 'vitest';
import { FRAMES, hexToScreen } from '../../src/game/eden/art';
import {
  HARD_MAX_ZOOM,
  clampView,
  fitView,
  fitZoom,
  keepInView,
  mapBounds,
  panBy,
  pickHex,
  screenToTable,
  tableToScreen,
  wheelFactor,
  zoomAt,
  zoomLimits,
} from '../../src/game/eden/mapView';
import { generateEden } from '../../src/shared/eden/generate';
import { hexKey } from '../../src/shared/eden/hex';

const hexes = generateEden(2, 0).hexes;
const bounds = mapBounds(hexes);
const phone = { x: 0, y: 146, w: 390, h: 560 };
const desk = { x: 0, y: 100, w: 940, h: 640 };

describe('war table camera', () => {
  it('bounds cover every hex tile', () => {
    const T = FRAMES.tile;
    for (const h of hexes) {
      const p = hexToScreen(h.q, h.r);
      expect(p.x - T.anchor.x).toBeGreaterThanOrEqual(bounds.x - 1e-6);
      expect(p.x + T.w - T.anchor.x).toBeLessThanOrEqual(bounds.x + bounds.w + 1e-6);
      expect(p.y - T.anchor.y).toBeGreaterThanOrEqual(bounds.y - 1e-6);
      expect(p.y + T.h - T.anchor.y).toBeLessThanOrEqual(bounds.y + bounds.h + 1e-6);
    }
  });

  it('fits the whole map: on a phone the width decides, and the map fills it', () => {
    const v = fitView(bounds, phone);
    expect(v.zoom).toBeCloseTo((phone.w - 20) / bounds.w, 5);
    expect(bounds.w * v.zoom).toBeGreaterThan(phone.w * 0.9);
    expect(bounds.h * v.zoom).toBeLessThan(phone.h);
    const d = fitView(bounds, desk);
    expect(bounds.w * d.zoom).toBeLessThanOrEqual(desk.w);
    expect(bounds.h * d.zoom).toBeLessThanOrEqual(desk.h);
    expect(fitZoom(bounds, desk)).toBeCloseTo(d.zoom, 8);
  });

  it('the fitted map is centred in the viewport', () => {
    const v = fitView(bounds, phone);
    const c = tableToScreen(v, phone, bounds.x + bounds.w / 2, bounds.y + bounds.h / 2);
    expect(c.x).toBeCloseTo(phone.x + phone.w / 2, 5);
    expect(c.y).toBeCloseTo(phone.y + phone.h / 2, 5);
  });

  it('clamps the zoom between a bit under the fit and a close-up', () => {
    const lim = zoomLimits(bounds, phone);
    const fit = fitZoom(bounds, phone);
    expect(lim.min).toBeLessThan(fit);
    expect(lim.max).toBeGreaterThan(fit);
    expect(lim.max).toBeLessThanOrEqual(HARD_MAX_ZOOM);
    expect(clampView({ zoom: 0.001, cx: 0, cy: 0 }, bounds, phone, lim).zoom).toBe(lim.min);
    expect(clampView({ zoom: 99, cx: 0, cy: 0 }, bounds, phone, lim).zoom).toBe(lim.max);
  });

  it('keeps the map on screen when panned, and centred while it fits', () => {
    const lim = zoomLimits(bounds, desk);
    const zoomed = clampView({ zoom: lim.max, cx: 1e6, cy: -1e6 }, bounds, desk, lim);
    const right = tableToScreen(zoomed, desk, bounds.x + bounds.w, bounds.y);
    expect(right.x).toBeLessThanOrEqual(desk.x + desk.w + 60);
    expect(right.x).toBeGreaterThan(desk.x + desk.w / 2 - 1);
    const small = clampView({ zoom: lim.min, cx: 500, cy: 500 }, bounds, desk, lim);
    expect(small.cx).toBeCloseTo(bounds.x + bounds.w / 2, 5);
  });

  it('screen and table points round-trip', () => {
    const v = { zoom: 0.7, cx: 30, cy: -20 };
    const p = tableToScreen(v, desk, 120, 45);
    const t = screenToTable(v, desk, p.x, p.y);
    expect(t.x).toBeCloseTo(120, 6);
    expect(t.y).toBeCloseTo(45, 6);
  });

  it('zooms around a point and panning moves the table with the finger', () => {
    const v = { zoom: 0.5, cx: 0, cy: 0 };
    const before = screenToTable(v, desk, 700, 300);
    const z = zoomAt(v, desk, 1.2, 700, 300);
    const after = screenToTable(z, desk, 700, 300);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    const moved = panBy(v, 50, -30);
    const p = tableToScreen(moved, desk, 0, 0);
    expect(p.x).toBeCloseTo(desk.x + desk.w / 2 + 50, 6);
    expect(p.y).toBeCloseTo(desk.y + desk.h / 2 - 30, 6);
  });

  it('wheel: scrolling up zooms in, down zooms out, symmetric', () => {
    expect(wheelFactor(-100)).toBeGreaterThan(1);
    expect(wheelFactor(100)).toBeLessThan(1);
    expect(wheelFactor(-100) * wheelFactor(100)).toBeCloseTo(1, 8);
  });

  it('picks the hex under a screen point, and nothing off the map', () => {
    const v = fitView(bounds, desk);
    const known = new Set(hexes.map((h) => hexKey(h.q, h.r)));
    const has = (q: number, r: number) => known.has(hexKey(q, r));
    for (const h of hexes) {
      const p = hexToScreen(h.q, h.r);
      const s = tableToScreen(v, desk, p.x, p.y);
      expect(pickHex(v, desk, s.x, s.y, has)).toEqual({ q: h.q, r: h.r });
    }
    expect(pickHex(v, desk, desk.x + 2, desk.y + 2, has)).toBeNull();
    expect(pickHex(v, desk, -5, -5, has)).toBeNull(); // outside the viewport
  });

  it('keepInView nudges a hidden point into the viewport and leaves a visible one alone', () => {
    const v = { zoom: 1, cx: 0, cy: 0 };
    expect(keepInView(v, desk, 0, 0)).toBe(v);
    const moved = keepInView(v, desk, 2000, 0);
    const s = tableToScreen(moved, desk, 2000, 0);
    expect(s.x).toBeLessThanOrEqual(desk.x + desk.w);
    expect(s.x).toBeGreaterThanOrEqual(desk.x);
  });
});
