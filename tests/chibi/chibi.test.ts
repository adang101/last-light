import { describe, expect, it, vi } from 'vitest';
import {
  COLONIST_FRAMES,
  COLONIST_H,
  COLONIST_VARIANTS,
  COLONIST_W,
} from '../../src/game/colony/art';
import {
  COLONIST_ROLES,
  COLONIST_VARIANT_SPECS,
  COLONIST_UNIT,
  HAIR_STYLES,
  HEADGEARS,
  MOODS,
  POSE_FRAMES,
  POSE_NAMES,
  VIEWS,
  colonistFrameNames,
  colonistSpec,
  colonistVariantSpec,
  makeColonistSheet,
  paintChibi,
  paintColonistFrame,
  paintColonistSheet,
  poseAt,
  solveRig,
  HEAD_TURN_MAX,
  type Accessory,
  type ChibiSpec,
  type OuterLayer,
  type Tool,
} from '../../src/game/art2d/chibi';
import { COLONIST_FLOOR, COLONIST_VIEW } from '../../src/game/art2d/chibi/sheet';
import { hashLog, recorder } from './recorder';

function draw(
  spec: ChibiSpec,
  pose = poseAt('idle', 0),
  view: Parameters<typeof paintChibi>[3] = 'side',
) {
  const r = recorder();
  paintChibi(r.ctx, spec, pose, view, 50, 80, COLONIST_UNIT);
  return r.log;
}

const base = colonistVariantSpec(0);

describe('determinism', () => {
  it('the same spec, pose and view always draw the same thing', () => {
    for (let v = 0; v < COLONIST_VARIANTS; v++) {
      for (const name of POSE_NAMES) {
        for (let f = 0; f < POSE_FRAMES[name]; f++) {
          const spec = colonistVariantSpec(v);
          const a = hashLog(draw(spec, poseAt(name, f)));
          const b = hashLog(draw(spec, poseAt(name, f)));
          expect(b).toBe(a);
        }
      }
    }
  }, 60_000);

  it('different specs, poses and views draw differently', () => {
    const hashes = new Set<number>();
    for (let v = 0; v < COLONIST_VARIANTS; v++) hashes.add(hashLog(draw(colonistVariantSpec(v))));
    expect(hashes.size).toBe(COLONIST_VARIANTS);
    const poses = new Set<number>();
    for (const name of POSE_NAMES) {
      for (let f = 0; f < POSE_FRAMES[name]; f++) poses.add(hashLog(draw(base, poseAt(name, f))));
    }
    expect(poses.size).toBe(POSE_NAMES.reduce((n, p) => n + POSE_FRAMES[p], 0));
    const views = new Set(VIEWS.map((v) => hashLog(draw(base, poseAt('idle', 0), v))));
    expect(views.size).toBe(VIEWS.length);
  });

  it('colonistSpec is a pure function of its seed', () => {
    expect(colonistSpec('colonist-12')).toEqual(colonistSpec('colonist-12'));
    expect(colonistSpec(7)).toEqual(colonistSpec(7));
  });
});

describe('every part draws cleanly', () => {
  const clean = (log: string[]): void => {
    expect(log.length).toBeGreaterThan(50);
    const bad = log.filter((l) => l.includes('NaN') || l.includes('Infinity'));
    expect(bad.slice(0, 3)).toEqual([]);
  };

  it('all views of every pose', () => {
    for (const view of VIEWS) {
      for (const name of POSE_NAMES) clean(draw(base, poseAt(name, 0), view));
    }
  });

  it('all hair styles, headgear, moods and builds', () => {
    for (const hair of HAIR_STYLES) {
      for (const view of VIEWS) clean(draw({ ...base, hair }, poseAt('walk', 1), view));
    }
    for (const headgear of HEADGEARS) {
      for (const view of VIEWS) clean(draw({ ...base, headgear }, poseAt('idle', 1), view));
    }
    for (const mood of MOODS) {
      for (const view of VIEWS) clean(draw({ ...base, mood }, poseAt('idle', 0), view));
    }
    for (const build of ['slim', 'average', 'sturdy'] as const) clean(draw({ ...base, build }));
  });

  it('all outfit layers, accessories, tools and facial hair', () => {
    const layers: OuterLayer[] = ['none', 'jacket', 'apron', 'labcoat', 'vest'];
    for (const layer of layers) {
      for (const baseG of ['coveralls', 'shirt', 'sweater'] as const) {
        for (const sleeves of ['long', 'rolled', 'short'] as const) {
          const spec = { ...base, outfit: { ...base.outfit, base: baseG, layer, sleeves } };
          for (const view of VIEWS) clean(draw(spec, poseAt('work', 1), view));
        }
      }
    }
    const accessories: Accessory[] = [
      'scarf',
      'toolbelt',
      'goggles',
      'gloves',
      'armband',
      'lamp',
      'glasses',
    ];
    clean(draw({ ...base, accessories }, poseAt('idle', 0), 'front3q'));
    const tools: Tool[] = [
      'none',
      'wrench',
      'clipboard',
      'ladle',
      'trowel',
      'pick',
      'tablet',
      'crate',
      'rifle',
    ];
    for (const tool of tools)
      clean(draw({ ...base, tool }, poseAt(tool === 'crate' ? 'carry' : 'work', 0)));
    for (const facialHair of ['none', 'stubble', 'moustache', 'goatee', 'beard'] as const) {
      for (const view of VIEWS) clean(draw({ ...base, facialHair }, poseAt('idle', 0), view));
    }
  }, 60_000);
});

describe('colonist variety', () => {
  const attrs = (s: ChibiSpec): Array<string | number> => [
    s.skin,
    s.hair,
    s.hairColor,
    s.build,
    s.headgear,
    s.headgearColor,
    s.outfit.base,
    s.outfit.layer,
    s.outfit.top,
    s.outfit.outer,
    s.tool,
    s.accent,
    s.facialHair,
    s.age,
    s.jaw,
  ];

  it('has 8 variants, and any two differ in at least 3 visible attributes', () => {
    expect(COLONIST_VARIANT_SPECS).toHaveLength(COLONIST_VARIANTS);
    for (let i = 0; i < COLONIST_VARIANTS; i++) {
      for (let j = i + 1; j < COLONIST_VARIANTS; j++) {
        const a = attrs(COLONIST_VARIANT_SPECS[i]!);
        const b = attrs(COLONIST_VARIANT_SPECS[j]!);
        const diff = a.filter((v, k) => v !== b[k]).length;
        expect(diff, `${i} vs ${j}`).toBeGreaterThanOrEqual(3);
      }
    }
    expect(new Set(COLONIST_VARIANT_SPECS.map((s) => s.skin)).size).toBe(COLONIST_VARIANTS);
    expect(new Set(COLONIST_VARIANT_SPECS.map((s) => s.accent)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(COLONIST_VARIANT_SPECS.map((s) => s.build)).size).toBe(3);
  });

  it('seeded colonists vary and follow their role', () => {
    const specs = Array.from({ length: 60 }, (_, i) => colonistSpec(`c${i}`));
    expect(new Set(specs.map((s) => s.hair)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(specs.map((s) => s.skin)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(specs.map((s) => s.outfit.layer)).size).toBeGreaterThanOrEqual(3);
    for (const role of COLONIST_ROLES) expect(colonistSpec('x', { role }).tool).toBeDefined();
    expect(colonistSpec('m', { role: 'medic' }).outfit.layer).toBe('labcoat');
    expect(colonistSpec('e', { role: 'engineer' }).headgear).toBe('hardhat');
    expect(colonistSpec('k', { role: 'cook' }).outfit.layer).toBe('apron');
  });
});

describe('the colonist frame contract', () => {
  it('names frames pose + index in sheet order', () => {
    expect(colonistFrameNames()).toEqual([
      'idle0',
      'idle1',
      'walk0',
      'walk1',
      'walk2',
      'walk3',
      'work0',
      'work1',
    ]);
    expect(colonistFrameNames()).toHaveLength(
      COLONIST_FRAMES.idle + COLONIST_FRAMES.walk + COLONIST_FRAMES.work,
    );
  });

  it('puts the feet at the bottom centre of a 48 x 72 frame, facing right', () => {
    const r = recorder();
    paintColonistFrame(r.ctx, base, 'idle', 0, 96, 0);
    const first = r.log.find((l) => l.startsWith('translate('))!;
    expect(first).toBe(
      `translate(${(96 + COLONIST_W / 2).toFixed(4)},${COLONIST_FLOOR.toFixed(4)})`,
    );
    expect(COLONIST_W).toBe(48);
    expect(COLONIST_H).toBe(72);
    expect(COLONIST_H - COLONIST_FLOOR).toBeLessThanOrEqual(4);
  });

  it('keeps every figure inside its frame in every colony pose', () => {
    for (let v = 0; v < COLONIST_VARIANTS; v++) {
      const spec = colonistVariantSpec(v);
      for (const name of ['idle', 'walk', 'work'] as const) {
        for (let f = 0; f < COLONIST_FRAMES[name]; f++) {
          const k = COLONIST_UNIT * spec.stature;
          const rig = solveRig(spec, poseAt(name, f), COLONIST_VIEW);
          const px = (x: number): number => COLONIST_W / 2 + x * k;
          const py = (y: number): number => COLONIST_FLOOR + y * k;
          const top = py(rig.head.c.y - rig.head.Ru * 1.3);
          expect(top, `${v} ${name}${f} top`).toBeGreaterThanOrEqual(0);
          for (const arm of rig.arms) {
            const h = rig.P(arm.hand);
            expect(py(h.y - 6)).toBeGreaterThanOrEqual(0);
            expect(px(h.x - 6)).toBeGreaterThanOrEqual(0);
            expect(px(h.x + 5.3)).toBeLessThanOrEqual(COLONIST_W);
          }
          for (const leg of rig.legs) {
            const a = rig.P(leg.ankle);
            expect(px(a.x - 6)).toBeGreaterThanOrEqual(0);
            expect(px(a.x + 14)).toBeLessThanOrEqual(COLONIST_W);
            expect(py(a.y)).toBeLessThanOrEqual(COLONIST_H);
          }
        }
      }
    }
  });

  it('paints whole sheets and makes sheet canvases of the right size', () => {
    const r = recorder();
    paintColonistSheet(r.ctx, 3);
    expect(r.log.length).toBeGreaterThan(500);
    for (const scale of [1.5, 2, 2.5]) {
      const made: Array<{ width: number; height: number }> = [];
      vi.stubGlobal('document', {
        createElement: () => {
          const c = { width: 0, height: 0, getContext: () => recorder().ctx };
          made.push(c);
          return c;
        },
      });
      const sheet = makeColonistSheet(2, scale);
      vi.unstubAllGlobals();
      expect(sheet.width).toBe(Math.round(COLONIST_W * scale) * 8);
      expect(sheet.height).toBe(Math.round(COLONIST_H * scale));
    }
  });
});

describe('rig and poses (pure geometry)', () => {
  it('grounds the lowest sole on the floor in every pose', () => {
    for (const name of POSE_NAMES) {
      for (let f = 0; f < POSE_FRAMES[name]; f++) {
        const pose = poseAt(name, f);
        const rig = solveRig(base, pose, 'side');
        const lowest = Math.min(...rig.legs.map((l) => l.ankle.u));
        // ankle joint sits above the sole by 4.5 (minus foot pitch effects); rise lifts the whole body
        expect(lowest).toBeGreaterThan(pose.rise + 2);
        expect(lowest).toBeLessThan(pose.rise + 8);
      }
    }
  });

  it('walks a real cycle: legs and arms swing in opposition and frames differ', () => {
    const frames = Array.from({ length: 4 }, (_, i) => poseAt('walk', i));
    const hips = frames.map((p) => p.legs[0].hip - p.legs[1].hip);
    expect(Math.max(...hips) - Math.min(...hips)).toBeGreaterThan(1);
    for (const p of frames) {
      // the arm on the same side swings against the leg
      expect(
        Math.sign(p.arms[0].sh - 0.05) * Math.sign(p.legs[0].hip) <= 0 ||
          Math.abs(p.legs[0].hip) < 1e-6,
      ).toBe(true);
    }
    expect(new Set(frames.map((p) => p.legs[0].knee.toFixed(2))).size).toBeGreaterThan(1);
    // frame 2 is the mirror of frame 0
    expect(frames[2]!.legs[0].hip).toBeCloseTo(frames[0]!.legs[1].hip, 5);
    expect(frames[3]!.legs[1].hip).toBeCloseTo(frames[1]!.legs[0].hip, 5);
  });

  it('keeps the face towards the camera: head yaw is clamped in side views, free in back views', () => {
    for (const v of ['side', 'front3q', 'front'] as const) {
      const r = solveRig(base, poseAt('idle', 0), v);
      expect(Math.abs(r.head.v.a - Math.PI / 2)).toBeLessThanOrEqual(HEAD_TURN_MAX + 1e-6);
      expect(r.head.surf(7.9, -1.6, 1).nz).toBeGreaterThan(0);
      expect(r.head.surf(-7.9, -1.6, 1).nz).toBeGreaterThan(0);
    }
    const back = solveRig(base, poseAt('idle', 0), 'back');
    expect(back.head.v.sa).toBeLessThan(0);
  });

  it('breathes in idle: the chest rises between the two frames', () => {
    const a = solveRig(base, poseAt('idle', 0), 'side');
    const b = solveRig(base, poseAt('idle', 1), 'side');
    expect(b.spine(29).u).toBeGreaterThan(a.spine(29).u);
  });

  it('projects views from one yaw angle: front is narrower in depth, mirrored views agree', () => {
    const side = solveRig(base, poseAt('idle', 0), 'side');
    const front = solveRig(base, poseAt('idle', 0), 'front');
    const handSide = side.P(side.arms[0].hand);
    const handFront = front.P(front.arms[0].hand);
    expect(handSide.z).toBeGreaterThan(0);
    expect(Math.abs(handFront.x)).toBeGreaterThan(Math.abs(handSide.x));
    const q = solveRig(base, poseAt('idle', 0), 'front3q');
    const qb = solveRig(base, poseAt('idle', 0), 'back3q');
    expect(Math.abs(q.head.c.y - qb.head.c.y)).toBeLessThan(1);
    expect(front.head.surf(0, 0).nz).toBeGreaterThan(0.9);
    expect(solveRig(base, poseAt('idle', 0), 'back').head.surf(0, 0).nz).toBeLessThan(-0.9);
  });

  it('Fallout Shelter proportions: the head is about two fifths of the height', () => {
    const rig = solveRig(base, poseAt('idle', 0), 'side');
    const headH = rig.head.Ru + rig.head.chin;
    const total = -(rig.head.c.y - rig.head.Ru) + 0;
    const ratio = headH / total;
    expect(ratio).toBeGreaterThan(0.36);
    expect(ratio).toBeLessThan(0.48);
  });
});
