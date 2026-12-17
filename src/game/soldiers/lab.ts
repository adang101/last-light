/**
 * Soldiers and battle effects art lab (art-lab.html?soldiers=...): the M4b 2D contracts on one sheet.
 *   soldiers=abilities | bar | frames | ranks | gear | fx | all   (scale with &s=, default 2)
 * `abilities` shows every glyph in its class's row; `bar` composes a 6-slot ability bar in each frame state as the
 * battle HUD would; `ranks` the insignia, class marks and branch badges; `gear` every item at every mark plus the
 * empty slots and pips; `fx` the battle effects (status markers, decals, auras, dome, scan, splash, call-in...).
 */
import { ABILITIES } from '../../data/abilities';
import { battleFxTextures, type FxTexture } from '../battle/fxArt';
import { paintBattleFxKey } from '../battle/fxPaint';
import {
  ABILITY_FRAME_STATES,
  ABILITY_ICON_LOOK,
  ABILITY_ICON_SLOT,
  BRANCH_IDS,
  CLASS_IDS,
  GEAR_KINDS,
  MARKS,
  RANK_IDS,
  gearMarks,
  soldierKeys,
  soldierTextures,
  type AbilityFrameState,
} from './art';
import { paintSoldierKey } from './paint';

type G = CanvasRenderingContext2D;

function tex(key: string, s: number, bg?: string): HTMLCanvasElement {
  const t: FxTexture = (soldierTextures().find((x) => x.key === key) ??
    battleFxTextures().find((x) => x.key === key))!;
  const c = document.createElement('canvas');
  c.width = Math.round(t.w * s);
  c.height = Math.round(t.h * s);
  const g = c.getContext('2d') as G;
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
  }
  if (!paintSoldierKey(g, s, key)) paintBattleFxKey(g, s, key);
  return c;
}

/** An ability in a frame state, composed as the HUD would: frame, then the glyph with the state's look. */
function slot(id: string, st: AbilityFrameState, s: number): HTMLCanvasElement {
  const c = tex(soldierKeys.abilityFrame(st), s);
  const g = c.getContext('2d') as G;
  const look = ABILITY_ICON_LOOK[st];
  g.globalAlpha = look.alpha;
  const { x, y, w, h } = ABILITY_ICON_SLOT;
  g.drawImage(tex(soldierKeys.ability(id), s), x * s, y * s, w * s, h * s);
  g.globalAlpha = 1;
  return c;
}

export function soldiersLab(out: HTMLElement, params: URLSearchParams): void {
  const t0 = performance.now();
  const mode = params.get('soldiers') ?? 'all';
  const s = Number(params.get('s') ?? 2);
  const rows: HTMLCanvasElement[][] = [];
  const all = mode === 'all';
  if (mode === 'abilities' || all)
    for (const c of [...CLASS_IDS, 'command'])
      rows.push([
        ...(c === 'command'
          ? []
          : [tex(soldierKeys.classMark(c as (typeof CLASS_IDS)[number]), s)]),
        ...ABILITIES.filter((a) => a.classId === c).map((a) => tex(soldierKeys.ability(a.id), s)),
      ]);
  if (mode === 'bar' || all) {
    rows.push(ABILITY_FRAME_STATES.map((st) => tex(soldierKeys.abilityFrame(st), s)));
    const pick = ['suppress', 'kill_zone', 'shield_dome', 'field_turret', 'stim', 'rally'];
    const ids = pick.filter((id) => ABILITIES.some((a) => a.id === id));
    while (ids.length < 6) ids.push(ABILITIES[ids.length * 5]!.id);
    for (const st of ABILITY_FRAME_STATES) rows.push(ids.map((id) => slot(id, st, s)));
  }
  if (mode === 'ranks' || all) {
    rows.push(RANK_IDS.map((r) => tex(soldierKeys.rank(r), s)));
    rows.push(CLASS_IDS.map((c) => tex(soldierKeys.classMark(c), s)));
    rows.push(BRANCH_IDS.map((b) => tex(soldierKeys.branch(b), s)));
  }
  if (mode === 'gear' || all) {
    const pairs = gearMarks();
    for (let i = 0; i < pairs.length; i += 12)
      rows.push(pairs.slice(i, i + 12).map((p) => tex(soldierKeys.gear(p.id, p.mark), s)));
    rows.push([
      ...GEAR_KINDS.map((k) => tex(soldierKeys.gearSlot(k), s)),
      ...MARKS.map((m) => tex(soldierKeys.markPips(m), s)),
    ]);
  }
  if (mode === 'fx' || all) {
    const fx = battleFxTextures();
    const ground = '#3a3f38';
    const groups = ['status', 'decal', 'aura'];
    for (const grp of groups)
      rows.push(fx.filter((t) => t.key.split('.')[1] === grp).map((t) => tex(t.key, s, ground)));
    rows.push(
      fx
        .filter((t) => !groups.includes(t.key.split('.')[1]!) && t.h >= 100)
        .map((t) => tex(t.key, s, ground)),
    );
    rows.push(
      fx
        .filter((t) => !groups.includes(t.key.split('.')[1]!) && t.h < 100)
        .map((t) => tex(t.key, s, ground)),
    );
  }
  const pad = 10 * s;
  const W = Math.max(...rows.map((r) => r.reduce((a, c) => a + c.width + pad, pad)));
  const H = rows.reduce((a, r) => a + Math.max(...r.map((c) => c.height)) + pad, pad);
  const sheet = document.createElement('canvas');
  sheet.width = W;
  sheet.height = H;
  const g = sheet.getContext('2d') as G;
  g.fillStyle = '#1b2029';
  g.fillRect(0, 0, W, H);
  let y = pad;
  for (const r of rows) {
    let x = pad;
    for (const c of r) {
      g.drawImage(c, x, y);
      x += c.width + pad;
    }
    y += Math.max(...r.map((c) => c.height)) + pad;
  }
  out.appendChild(sheet);
  (window as unknown as Record<string, unknown>).labDone = performance.now() - t0;
}
