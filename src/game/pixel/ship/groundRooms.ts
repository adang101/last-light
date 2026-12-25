/**
 * M4e: the ground war's rooms in the cutaway (bible: Rooms; the ground war), painted in the one perspective box like
 * every room (./box) and dressed here; ./rooms registers them in SHIP_ROOMS. All three are two cells wide.
 *
 *   Drop Bay (hull ring, no crew): three drop tubes in the back wall, one opened per tier (drops 1 / 2 / 3 a day), the
 *            others sealed behind hazard-striped plates; a launch hatch ring in the deck under each open tube, the
 *            gantry rail overhead, the Cinders' drop-armour rack at the left and the drop-master's console at the right.
 *            The pods are not in the base: the state overlay draws each tube racked, arming, launching or empty
 *            (./groundwar `dropTube`, at `DROP_BAY.tubes`).
 *   Weapons Deck (1 crew a cell): the Dawnbreaker's charging breech, a massive gun block whose barrel runs out through
 *            the right bulkhead toward the prow, fed by heavy bus bars from the capacitor bank at the left: 3 / 4 / 5
 *            glass capacitor columns by tier (the Charge it holds), the gunner's console under the barrel. The charge
 *            overlay (./groundwar `weaponsCharge`) fills the columns level by level and arcs between them.
 *   Hangar (no crew): a deck of numbered parking bays (2 / 4 / 6 by tier, the units it holds) under a gantry crane,
 *            the tool wall and a tyre-and-parts rack at the left, the big hangar door at the right with its warning
 *            beacon, a repair cradle with a welding arm. The parked units are sprites drawn on `HANGAR.slots`
 *            (./groundwar `hangarUnit`).
 * Tier 3 is the Aegis-alloy refit, as everywhere: pearl trim and teal seams on the room's own machine.
 */
import { PixelBuffer, outline } from '../buffer';
import {
  ACCENT,
  ALERT,
  AMBER,
  ARMOR,
  CHARCOAL,
  EMBER,
  GLASS,
  GOLD,
  GREEN,
  GUN,
  HAZARD,
  HULL,
  IVORY,
  KHAKI,
  OLIVE,
  ORANGE,
  OUTLINE,
  PEARL,
  RED,
  RUST,
  SCREEN,
  SUIT,
  TEAL,
  VISOR,
  type Ramp,
} from '../palette';
import { glowCone, plate, tn, windowHole, type Box, type BoxSpec } from './box';
import {
  consoleDesk,
  crate,
  crateOn,
  floorBlock,
  floorHazard,
  lights,
  pipeH,
  pipeV,
  screen,
  stencil,
  wallSign,
} from './props';

export interface GroundRoomStyle {
  spec: Omit<BoxSpec, 'cells' | 'tier'>;
  dress: (box: Box, tier: number, cells: number) => void;
  fore: (f: PixelBuffer, box: Box, tier: number) => void;
}

/** The charred heat-shield material (the Cinders' armour, soldier.ts SCORCH). */
export const SCORCH: Ramp = [
  CHARCOAL[0] as number,
  CHARCOAL[1] as number,
  RUST[1] as number,
  RUST[2] as number,
  RUST[3] as number,
];

// --- the Drop Bay -----------------------------------------------------------------------------------------------
/**
 * Fixed positions (two-cell room texture px) the overlays rely on: the three tubes (centre x, top and bottom of the
 * bore, bore width), the deck hatch under each, and its status lamp. A tier opens tubes 0..tier-1.
 */
export const DROP_BAY = {
  tubes: [
    { cx: 120, top: 34, bottom: 118, w: 30 },
    { cx: 176, top: 34, bottom: 118, w: 30 },
    { cx: 232, top: 34, bottom: 118, w: 30 },
  ],
  /** The lamp over each tube (centre). */
  lampY: 27,
} as const;

/** A tube's bore: a dark recessed cylinder with ribs, a clamp ring at the top and the launch rails. */
function tubeBore(box: Box, t: (typeof DROP_BAY.tubes)[number], tier: number, open: boolean): void {
  const { b } = box;
  const x0 = t.cx - (t.w >> 1);
  const x1 = x0 + t.w - 1;
  // the collar round the bore (heavier at tier 2+, pearl at tier 3)
  const col = tier >= 3 ? PEARL : HULL;
  b.rect(x0 - 5, t.top - 4, t.w + 10, t.bottom - t.top + 5, OUTLINE);
  b.rect(x0 - 4, t.top - 3, t.w + 8, t.bottom - t.top + 3, tn(col, 3));
  b.vline(x0 - 4, t.top - 3, t.bottom - 1, tn(col, 4));
  b.vline(x1 + 4, t.top - 3, t.bottom - 1, tn(col, 1));
  b.hline(x0 - 4, x1 + 4, t.top - 3, tn(col, 5));
  for (let y = t.top + 6; y < t.bottom - 2; y += 12) {
    b.rect(x0 - 4, y, 3, 3, tn(col, 1));
    b.rect(x1 + 2, y, 3, 3, tn(col, 1));
  }
  if (!open) {
    // sealed: a blanking plate with hazard chevrons and a stencil
    b.rect(x0 - 1, t.top, t.w + 2, t.bottom - t.top, OUTLINE);
    b.rect(x0, t.top + 1, t.w, t.bottom - t.top - 2, tn(HULL, 2));
    b.hline(x0, x1, t.top + 1, tn(HULL, 4));
    for (let y = t.top + 30; y < t.top + 40; y++)
      for (let x = x0; x <= x1; x++) b.set(x, y, ((x + y) >> 2) % 2 ? tn(HAZARD, 1) : tn(SUIT, 1));
    for (const y of [t.top + 8, t.bottom - 12]) {
      b.rect(x0 + 3, y, 3, 3, tn(HULL, 4));
      b.rect(x1 - 5, y, 3, 3, tn(HULL, 4));
    }
    stencil(box, 'OFF', x0 + 9, t.top + 46, tn(HULL, 4));
    return;
  }
  // the bore: darkest at the back, ribbed, the two launch rails lit on their inner edge
  for (let x = x0; x <= x1; x++) {
    const d = Math.abs(x + 0.5 - t.cx) / (t.w / 2);
    b.vline(x, t.top, t.bottom - 1, d > 0.8 ? tn(HULL, 1) : d > 0.45 ? tn(SUIT, 1) : tn(SUIT, 0));
  }
  for (let y = t.top + 4; y < t.bottom; y += 8) b.hline(x0, x1, y, tn(HULL, 2));
  for (const rx of [x0 + 2, x1 - 3]) {
    b.rect(rx, t.top, 2, t.bottom - t.top, tn(GUN, 3));
    b.vline(rx + (rx < t.cx ? 1 : 0), t.top, t.bottom - 1, tn(GUN, 4));
  }
  // the clamp ring at the top of the bore, its two hydraulic jaws
  b.rect(x0 - 2, t.top, t.w + 4, 5, OUTLINE);
  b.rect(x0 - 1, t.top + 1, t.w + 2, 3, tn(ORANGE, 2));
  b.hline(x0 - 1, x1 + 1, t.top + 1, tn(ORANGE, 3));
  if (tier >= 3) b.hline(x0, x1, t.top + 5, tn(TEAL, 3));
}

const dropBay: GroundRoomStyle = {
  spec: { light: 'forge', wall: HULL, wallTone: 2, floor: 'grate', bare: true },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    // the gantry rail along the ceiling and its trolley over the first tube
    b.rect(bl, bt + 1, br - bl + 1, 5, OUTLINE);
    b.rect(bl + 1, bt + 2, br - bl - 1, 3, tn(GUN, 3));
    b.hline(bl + 1, br - 1, bt + 2, tn(GUN, 4));
    for (let x = bl + 6; x < br; x += 14) b.vline(x, bt + 2, bt + 4, tn(GUN, 1));
    DROP_BAY.tubes.forEach((t, i) => {
      const open = i < tier;
      tubeBore(box, t, tier, open);
      // the status lamp over the tube (dark: the overlay lights it by state)
      b.rect(t.cx - 3, DROP_BAY.lampY - 2, 7, 5, OUTLINE);
      b.rect(t.cx - 2, DROP_BAY.lampY - 1, 5, 3, open ? tn(GREEN, 1) : tn(HULL, 2));
      // the deck hatch: a hazard ring in the floor in front of the bore
      if (open) floorHazard(box, t.cx - 18, t.cx + 18, 0.04, 0.16);
    });
    // the drop-armour rack at the left: two scorched suits hung on a frame
    const rx = bl + 6;
    plate(box, rx, bt + 22, 44, 72, HULL, 1);
    for (let k = 0; k < 2; k++) {
      const cx = rx + 11 + k * 22;
      const y = bt + 30;
      b.rect(cx - 7, y - 1, 15, 3, tn(GUN, 3)); // the hanger
      b.rect(cx - 5, y + 2, 11, 9, OUTLINE);
      b.rect(cx - 4, y + 3, 9, 7, tn(SCORCH, 2)); // the helmet
      b.rect(cx - 3, y + 6, 7, 2, tn(VISOR, 1));
      b.rect(cx - 9, y + 11, 19, 22, OUTLINE);
      b.rect(cx - 8, y + 12, 17, 20, tn(SCORCH, 2)); // the torso and pauldrons
      b.rect(cx - 8, y + 12, 4, 6, tn(SCORCH, 4));
      b.rect(cx + 5, y + 12, 4, 6, tn(SCORCH, 3));
      b.rect(cx - 3, y + 16, 7, 9, tn(SCORCH, 1));
      b.set(cx, y + 20, tn(EMBER, 3));
      b.rect(cx - 6, y + 33, 5, 22, OUTLINE);
      b.rect(cx + 2, y + 33, 5, 22, OUTLINE);
      b.rect(cx - 5, y + 33, 3, 21, tn(SCORCH, 2));
      b.rect(cx + 3, y + 33, 3, 21, tn(SCORCH, 1));
      // the fins of the heat shield behind the shoulders
      b.line(cx - 7, y + 10, cx - 9, y + 4, tn(SCORCH, 3));
      b.line(cx + 7, y + 10, cx + 9, y + 4, tn(SCORCH, 3));
    }
    stencil(box, 'OAST', rx + 13, bt + 90, tn(ORANGE, 3));
    // the drop-master's console at the right: launch keys, the descent plot, a vent
    const kx = br - 36;
    consoleDesk(box, kx, 34, ORANGE, 2);
    screen(
      box,
      kx + 3,
      bt + 38,
      28,
      18,
      tier >= 2 ? 'map' : 'graph',
      tier >= 2 ? SCREEN : GREEN,
      7,
    );
    b.rect(kx + 9, bt + 62, 5, 5, OUTLINE);
    b.rect(kx + 10, bt + 63, 3, 3, tn(ALERT, 1)); // the launch key under its guard
    b.rect(kx + 19, bt + 62, 5, 5, OUTLINE);
    b.rect(kx + 20, bt + 63, 3, 3, tn(AMBER, 1));
    lights(box, kx + 4, bt + 16, [tn(GREEN, 3), tn(AMBER, 1), tn(ALERT, 1), tn(GREEN, 3)]);
    if (tier >= 2) {
      // a spare heat shield and fins racked under the console's shelf
      const c = crate(box, bl + 56, 18, 12, 0.08, 0.24, OLIVE);
      stencil(box, 'OAST', c.x0 + 1, c.y0 + 3, tn(ORANGE, 2));
    }
    // vents either side of the tubes for the launch gas
    pipeV(box, DROP_BAY.tubes[0].cx - 30, bt + 6, bb - 4, HULL, 2);
    pipeV(box, DROP_BAY.tubes[2].cx + 30, bt + 6, bb - 4, HULL, 2);
    wallSign(box, 'DROP', DROP_BAY.tubes[1].cx + 22, bt + 10);
  },
  fore: (f, box, tier) => {
    // a hazard post and chain at the front of the deck, a coil of launch cable hung from the ceiling
    const B = box.B;
    for (const px of [box.L + 40, box.L + 92]) {
      f.rect(px - 1, B - 20, 5, box.H - B + 20, OUTLINE);
      for (let y = B - 19; y < box.H; y++)
        f.rect(px, y, 3, 1, (y >> 2) % 2 ? tn(HAZARD, 1) : tn(SUIT, 1));
    }
    for (let x = box.L + 44; x < box.L + 92; x++) {
      const t = (x - box.L - 44) / 48;
      const y = Math.round(B - 16 + 7 * 4 * t * (1 - t));
      f.set(x, y, (x >> 1) % 2 ? tn(HAZARD, 2) : tn(GUN, 3));
      f.set(x, y + 1, OUTLINE);
    }
    const cx = box.R - 30;
    for (let y = 0; y < box.T + (tier >= 2 ? 22 : 14); y++) {
      f.rect(cx, y, 3, 1, tn(SUIT, 1));
      f.set(cx + 1, y, tn(SUIT, 2));
    }
    f.rect(cx - 4, box.T + (tier >= 2 ? 22 : 14), 11, 7, tn(ORANGE, 1));
    f.hline(cx - 4, cx + 6, box.T + (tier >= 2 ? 22 : 14), tn(ORANGE, 3));
    outline(f);
  },
};

// --- the Weapons Deck -----------------------------------------------------------------------------------------------
/** Fixed positions for the charge overlay: the capacitor columns (x, glass top and bottom, width), the breech. */
export const WEAPONS = {
  caps: [0, 1, 2, 3, 4].map((i) => ({ x: 52 + i * 19, top: 46, bottom: 104, w: 11 })),
  /** The breech's charge window and the muzzle side of the barrel where the shot leaves the room. */
  breech: { x: 214, y: 52, w: 26, h: 14 },
  barrel: { x0: 238, x1: 339, y: 46 },
  /** The bus bar from the bank to the breech (its run along the wall). */
  bus: { x0: 52, x1: 214, y: 38 },
} as const;
/** Capacitor columns installed at a tier (the Charge the deck holds: 3 / 4 / 5). */
export const capsAtTier = (tier: number): number => Math.max(3, Math.min(5, tier + 2));

const weaponsDeck: GroundRoomStyle = {
  spec: { light: 'amber', wall: HULL, wallTone: 3, floor: 'plate', bare: true },
  dress: (box, tier) => {
    const { b, bt, bb, bl } = box;
    const W = WEAPONS;
    const n = capsAtTier(tier);
    // the bus bars: heavy gold bars from the bank along the wall into the breech
    for (const dy of [0, 5]) {
      b.rect(W.bus.x0 - 2, W.bus.y + dy - 1, W.bus.x1 - W.bus.x0 + 4, 4, OUTLINE);
      b.rect(W.bus.x0 - 1, W.bus.y + dy, W.bus.x1 - W.bus.x0 + 2, 2, tn(GOLD, 2));
      b.hline(W.bus.x0 - 1, W.bus.x1, W.bus.y + dy, tn(GOLD, 3));
    }
    for (let x = W.bus.x0 + 8; x < W.bus.x1; x += 24) {
      b.rect(x, W.bus.y - 2, 3, 10, OUTLINE);
      b.rect(x + 1, W.bus.y - 1, 1, 8, tn(HULL, 4));
    }
    // the capacitor bank: a plinth, then the glass columns in their cages (dark until charged: the overlay)
    floorBlock(box, W.caps[0]!.x - 6, 5 * 19 + 4, 10, 0.0, 0.18, HULL, 2);
    W.caps.forEach((c, i) => {
      const fitted = i < n;
      b.rect(c.x - 2, c.top - 6, c.w + 4, c.bottom - c.top + 10, OUTLINE);
      b.rect(c.x - 1, c.top - 5, c.w + 2, 4, tn(tier >= 3 ? PEARL : HULL, 4)); // cap
      b.rect(c.x - 1, c.bottom, c.w + 2, 3, tn(HULL, 3)); // foot
      if (!fitted) {
        // an empty socket: the cage only, a hazard band
        b.rect(c.x, c.top - 1, c.w, c.bottom - c.top + 1, tn(HULL, 1));
        for (let y = c.top + 20; y < c.top + 26; y++)
          for (let x = c.x; x < c.x + c.w; x++)
            b.set(x, y, ((x + y) >> 1) % 2 ? tn(HAZARD, 1) : tn(SUIT, 1));
        return;
      }
      for (let x = c.x; x < c.x + c.w; x++) {
        const d = Math.abs(x + 0.5 - (c.x + c.w / 2)) / (c.w / 2);
        b.vline(x, c.top - 1, c.bottom - 1, d > 0.7 ? tn(GLASS, 2) : tn(GLASS, 1));
      }
      b.vline(c.x + 1, c.top, c.bottom - 2, tn(GLASS, 4)); // glare
      for (let y = c.top + 8; y < c.bottom - 2; y += 10)
        b.hline(c.x - 1, c.x + c.w, y, tn(HULL, 3));
      // the cable from the cap up to the bus
      b.vline(c.x + (c.w >> 1), W.bus.y + 8, c.top - 7, tn(GOLD, 1));
      if (tier >= 3) b.hline(c.x, c.x + c.w - 1, c.bottom - 2, tn(TEAL, 3));
    });
    stencil(box, 'CHG', W.caps[0]!.x + 2, W.caps[0]!.bottom + 6, tn(GOLD, 3));
    // the barrel: a massive cylinder from the breech out through the right bulkhead
    const by = W.barrel.y;
    for (let k = -12; k <= 12; k++) {
      const r = Math.abs(k) / 12;
      b.hline(
        W.barrel.x0,
        W.barrel.x1,
        by + k,
        r > 0.85 ? tn(GUN, 1) : k < -4 ? tn(GUN, 4) : k < 4 ? tn(GUN, 3) : tn(GUN, 2),
      );
    }
    b.hline(W.barrel.x0, W.barrel.x1, by - 13, OUTLINE);
    b.hline(W.barrel.x0, W.barrel.x1, by + 13, OUTLINE);
    for (let x = W.barrel.x0 + 14; x < W.barrel.x1; x += 22) {
      // the coil rings of the accelerator
      b.rect(x, by - 15, 6, 31, OUTLINE);
      b.rect(x + 1, by - 14, 4, 29, tn(tier >= 3 ? PEARL : HULL, 3));
      b.vline(x + 1, by - 14, by + 14, tn(tier >= 3 ? PEARL : HULL, 5));
      if (tier >= 3) b.rect(x + 2, by - 2, 2, 4, tn(TEAL, 4));
    }
    // the breech block: a heavy armoured box with the charge window, hydraulic recoil rams under it
    const br0 = W.breech;
    b.rect(br0.x - 20, by - 22, 46, 46, OUTLINE);
    b.rect(br0.x - 19, by - 21, 44, 44, tn(ARMOR, 2));
    b.hline(br0.x - 19, br0.x + 24, by - 21, tn(ARMOR, 4));
    b.vline(br0.x - 19, by - 21, by + 22, tn(ARMOR, 3));
    b.rect(br0.x - 19, by + 18, 44, 5, tn(ARMOR, 1));
    b.rect(br0.x - 1, br0.y - 1, br0.w + 2 - 4, br0.h + 2, OUTLINE);
    b.rect(br0.x, br0.y, br0.w - 4, br0.h, tn(GLASS, 1)); // dark until the overlay charges it
    for (const [x, y] of [
      [br0.x - 16, by - 18],
      [br0.x + 20, by - 18],
      [br0.x - 16, by + 14],
    ] as const)
      b.rect(x, y, 2, 2, tn(ARMOR, 5));
    for (const x of [br0.x - 14, br0.x + 12]) {
      b.rect(x, by + 24, 8, bb - by - 24, OUTLINE);
      b.rect(x + 1, by + 24, 6, bb - by - 25, tn(GUN, 3));
      b.rect(x + 2, by + 24, 2, (bb - by - 24) >> 1, tn(IVORY, 4)); // the polished ram
    }
    // hazard banding on the deck under the breech: the recoil zone
    floorHazard(box, br0.x - 24, br0.x + 30, 0.02, 0.14);
    // the gunner's console under the barrel's run, the firing solution and the Charge readout
    const kx = W.barrel.x0 + 34;
    consoleDesk(box, kx, 40, RED, 4);
    screen(box, kx + 4, by + 22, 30, 16, 'radar', tier >= 2 ? GREEN : SCREEN, 3);
    lights(box, bl + 4, bt + 4, [tn(AMBER, 2), tn(AMBER, 1), tn(ALERT, 1)]);
    // the coolant line to the bank, frosted blue
    pipeH(box, bl + 2, W.caps[0]!.x - 8, bb - 40, ACCENT, 2);
    pipeV(box, bl + 2, bt + 8, bb - 40, ACCENT, 2);
    if (tier >= 2) {
      // a second gunner's display and a spare capacitor in its crate
      screen(box, kx - 16, by + 26, 12, 12, 'graph', AMBER, 9);
      const c = crate(box, W.caps[4]!.x + 18, 16, 12, 0.1, 0.26, OLIVE);
      stencil(box, 'CHG', c.x0 + 2, c.y0 + 3, tn(GOLD, 3));
    }
    wallSign(box, 'WPN', W.caps[4]!.x + 24, bt + 60);
  },
  fore: (f, box, tier) => {
    // a thick power cable looping across the front and a coolant tank in the right corner
    const B = box.B;
    for (let x = box.L + 4; x < box.L + 120; x++) {
      const t = (x - box.L - 4) / 116;
      const y = Math.round(B + 2 - 10 * Math.sin(t * Math.PI));
      f.rect(x, y, 1, 3, tn(SUIT, 1));
      f.set(x, y, tn(SUIT, 3));
    }
    const x = box.R - 30;
    f.rect(x, B - 18, 22, box.H - B + 18, tn(ACCENT, 1));
    f.vline(x + 2, B - 17, box.H - 1, tn(ACCENT, 3));
    f.hline(x, x + 21, B - 18, tn(ACCENT, 2));
    f.rect(x + 6, B - 12, 10, 4, tn(IVORY, tier >= 2 ? 4 : 3));
    outline(f);
  },
};

// --- the Hangar -----------------------------------------------------------------------------------------------------
/**
 * The parking bays (texture px of the two-cell room): the ground point under each parked unit's centre (a unit sprite
 * is drawn with its feet there), in fill order; a tier holds 2 / 4 / 6. Back row first, so later slots draw in front.
 */
export const HANGAR = {
  slots: [
    { x: 104, y: 122 },
    { x: 172, y: 122 },
    { x: 240, y: 122 },
    { x: 88, y: 136 },
    { x: 172, y: 136 },
    { x: 256, y: 136 },
  ],
} as const;
export const hangarCapacity = (tier: number): number => Math.max(2, Math.min(6, tier * 2));

const hangar: GroundRoomStyle = {
  spec: { light: 'cold', wall: HULL, wallTone: 3, floor: 'plate', bare: true },
  dress: (box, tier) => {
    const { b, bt, bb, bl, br } = box;
    // the hangar door at the right: a tall shutter of horizontal slats, hazard-striped jambs, a beacon
    const dx = br - 54;
    b.rect(dx - 5, bt + 6, 58, bb - bt - 5, OUTLINE);
    for (let y = bt + 7; y < bb; y++) {
      const k = (y - bt - 7) % 7;
      b.hline(dx, br - 2, y, k === 0 ? tn(HULL, 5) : k === 6 ? tn(HULL, 1) : tn(HULL, 3));
    }
    for (const jx of [dx - 4, br - 1]) {
      for (let y = bt + 7; y < bb; y++)
        b.rect(jx, y, 3, 1, ((y + jx) >> 2) % 2 ? tn(HAZARD, 1) : tn(SUIT, 1));
    }
    b.rect(dx + 20, bt + 1, 7, 5, OUTLINE);
    b.rect(dx + 21, bt + 2, 5, 3, tn(AMBER, 1));
    stencil(box, 'HGR', dx + 18, bb - 28, tn(HULL, 1));
    if (tier >= 3) b.hline(dx, br - 2, bt + 20, tn(TEAL, 3));
    // the gantry crane: a beam across the ceiling, the trolley, a hook block on its cable
    b.rect(bl, bt + 3, dx - bl - 6, 6, OUTLINE);
    b.rect(bl + 1, bt + 4, dx - bl - 8, 4, tn(HAZARD, 1));
    for (let x = bl + 2; x < dx - 8; x += 8) b.line(x, bt + 7, x + 4, bt + 4, tn(HAZARD, 0));
    const hx = bl + 120;
    b.rect(hx - 6, bt + 8, 13, 6, OUTLINE);
    b.rect(hx - 5, bt + 9, 11, 4, tn(GUN, 3));
    b.vline(hx, bt + 14, bt + 40, tn(GUN, 2));
    b.rect(hx - 3, bt + 40, 7, 6, OUTLINE);
    b.rect(hx - 2, bt + 41, 5, 4, tn(HAZARD, 2));
    b.line(hx, bt + 46, hx + 2, bt + 50, tn(GUN, 4));
    // the tool wall at the left: a pegboard of tools and a wheel-and-parts rack under it
    plate(box, bl + 4, bt + 18, 40, 34, OLIVE, 2);
    for (const [ox, h, c] of [
      [5, 16, tn(HULL, 4)],
      [11, 12, tn(ORANGE, 3)],
      [17, 18, tn(HULL, 3)],
      [24, 10, tn(ALERT, 1)],
      [31, 14, tn(HULL, 4)],
    ] as const) {
      b.rect(bl + 4 + ox, bt + 22, 2, h, c);
      b.rect(bl + 3 + ox, bt + 22, 4, 2, c);
    }
    const rack = floorBlock(box, bl + 4, 40, 30, 0.0, 0.14, HULL, 1);
    for (let k = 0; k < 3; k++) {
      const wx = rack.x0 + 7 + k * 12;
      const wy = rack.y0 + 12;
      for (let j = -5; j <= 5; j++)
        for (let i = -5; i <= 5; i++) {
          const d = Math.hypot(i, j);
          if (d <= 5.4)
            b.set(wx + i, wy + j, d > 3.6 ? tn(SUIT, 1) : d > 1.8 ? tn(GUN, 3) : tn(GUN, 4));
        }
    }
    // the repair cradle with its welding arm, by the door (lit at tier 2+)
    const ax = dx - 14;
    floorBlock(box, ax - 6, 14, 8, 0.0, 0.1, HULL, 2);
    b.line(ax, bb - 14, ax + 10, bt + 48, tn(ORANGE, 2));
    b.line(ax + 1, bb - 14, ax + 11, bt + 48, tn(ORANGE, 3));
    b.line(ax + 10, bt + 48, ax + 2, bt + 66, tn(ORANGE, 2));
    b.rect(ax, bt + 65, 4, 3, tn(GUN, 4));
    if (tier >= 2) {
      glowCone(box, ax + 2, bt + 68, bb - 4, 1, 4, tn(VISOR, 0));
      b.set(ax + 2, bt + 68, tn(VISOR, 4));
    }
    // the parking bays: painted outlines on the deck, numbered, only the tier's bays marked
    const cap = hangarCapacity(tier);
    HANGAR.slots.forEach((s, i) => {
      if (i >= cap) return;
      const back = s.y < 130;
      const hw = back ? 26 : 30;
      const c = tn(HAZARD, back ? 0 : 1);
      b.hline(s.x - hw, s.x - hw + 6, s.y + 2, c);
      b.hline(s.x + hw - 6, s.x + hw, s.y + 2, c);
      b.set(s.x - hw, s.y + 1, c);
      b.set(s.x + hw, s.y + 1, c);
      stencil(box, String(i + 1), s.x - 1, s.y - 1, tn(HULL, 4));
    });
    // a small window high on the back wall, a status board
    windowHole(box, bl + 60, bt + 14, 30, 14, 4);
    screen(box, bl + 150, bt + 18, 26, 14, 'text', SCREEN, 4);
    lights(box, bl + 150, bt + 38, [tn(GREEN, 3), tn(GREEN, 3), tn(AMBER, 1)]);
    if (tier >= 2) {
      const c = crate(box, bl + 186, 18, 12, 0.02, 0.12, KHAKI);
      crateOn(box, c, 2, 12, 7, OLIVE);
    }
    wallSign(box, 'HGR', bl + 100, bt + 14);
  },
  fore: (f, box) => {
    // a tool cart in the left corner and a fuel drum
    const B = box.B;
    const x = box.L + 8;
    f.rect(x, B - 14, 30, 8, tn(ALERT, 1));
    f.hline(x, x + 29, B - 14, tn(ALERT, 2));
    f.rect(x + 2, B - 6, 3, box.H - B + 6, tn(GUN, 2));
    f.rect(x + 25, B - 6, 3, box.H - B + 6, tn(GUN, 2));
    f.rect(x + 4, B - 18, 6, 4, tn(GUN, 4));
    f.rect(x + 14, B - 17, 10, 3, tn(HULL, 4));
    const dx = box.R - 24;
    f.rect(dx, B - 12, 14, box.H - B + 12, tn(ORANGE, 1));
    f.vline(dx + 2, B - 11, box.H - 1, tn(ORANGE, 3));
    f.hline(dx, dx + 13, B - 6, tn(ORANGE, 0));
    outline(f);
  },
};

export const GROUND_ROOMS = { drop_bay: dropBay, weapons_deck: weaponsDeck, hangar } as const;
