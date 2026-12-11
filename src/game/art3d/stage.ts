/** Stages that turn models into sprite frames: unit frames (with contact shadow) and prop frames. */
import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  type Texture,
} from 'three';
import type { Rotation } from '../battle/iso';
import { makeIsoCamera, createRig, type Foundry, type RenderOptions } from './foundry';
import { blobTexture } from './materials';
import type { WorldRect } from './camera';

/** One sprite frame, in game world pixels relative to the unit's feet. */
export const UNIT_FRAME: WorldRect = { x: -62, y: -110, w: 156, h: 150 };
/** Feet anchor inside a frame, in world px from the frame's top-left. */
export const UNIT_ANCHOR = { x: -UNIT_FRAME.x, y: -UNIT_FRAME.y };

export interface UnitRenderOptions {
  scale: number;
  yaw: number;
  /** Frame to use (defaults to UNIT_FRAME). */
  frame?: WorldRect;
  bloom?: boolean;
  shadowOpacity?: number;
  ss?: number;
  /** Camera rotation the lighting is attached to (units are lit in screen space, so 0). */
  rot?: Rotation;
  seed?: number;
}

let blob: Texture | null = null;

/** Uniform size of every unit model relative to a tile: tuned so soldiers read as chunky as the cover. */
export const UNIT_MODEL_SCALE = 1.18;

/**
 * A reusable stage for one unit model: the rig, its shadow map, the shadow catcher and the contact
 * blob are created once, then `render(yaw)` only turns the model and draws a frame.
 */
export class UnitStage {
  private readonly scene = new Scene();
  private readonly holder = new Group();
  private readonly rig = createRig(0, { rim: 7, ambient: 0.9, neutral: true });
  private readonly catcher: Mesh;
  private readonly contact: Mesh;
  private readonly camera: ReturnType<typeof makeIsoCamera>;

  constructor(
    private readonly f: Foundry,
    model: Group,
    private readonly o: {
      scale: number;
      frame?: WorldRect;
      bloom?: boolean;
      ss?: number;
      shadowOpacity?: number;
      shadowMap?: number;
    },
  ) {
    const frame = o.frame ?? UNIT_FRAME;
    this.scene.add(this.rig.group);
    this.rig.fitShadow(0, 0.6, 0, 2.8, o.shadowMap ?? 512);
    model.scale.setScalar(UNIT_MODEL_SCALE);
    this.holder.add(model);
    this.scene.add(this.holder);
    this.catcher = new Mesh(
      new PlaneGeometry(10, 10),
      new ShadowMaterial({ opacity: o.shadowOpacity ?? 0.5, color: new Color(0x0a0618) }),
    );
    this.catcher.rotation.x = -Math.PI / 2;
    this.catcher.position.y = 0.002;
    this.catcher.receiveShadow = true;
    this.scene.add(this.catcher);
    blob ??= blobTexture();
    this.contact = new Mesh(
      new PlaneGeometry(0.95, 0.95),
      new MeshBasicMaterial({ map: blob, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    this.contact.rotation.x = -Math.PI / 2;
    this.contact.position.y = 0.004;
    this.scene.add(this.contact);
    this.camera = makeIsoCamera(0, frame, o.scale, { x: 0, y: 0, z: 0 });
  }

  render(yaw: number, seed = 0): HTMLCanvasElement {
    this.holder.rotation.y = yaw;
    const { camera, width, height } = this.camera;
    const opts: RenderOptions = {
      width,
      height,
      ss: this.o.ss ?? 1.5,
      bloom: this.o.bloom ? { strength: 0.5, radius: 0.5, threshold: 0.35 } : undefined,
      exposure: 1.05,
      shadows: true,
      envIntensity: 1.1,
      seed,
    };
    return this.f.render(this.scene, camera, opts);
  }

  dispose(): void {
    this.catcher.geometry.dispose();
    (this.catcher.material as ShadowMaterial).dispose();
    this.contact.geometry.dispose();
    (this.contact.material as MeshBasicMaterial).dispose();
    this.rig.key.shadow.map?.dispose();
  }
}

/** One-off unit frame (used by the lab). */
export function renderUnitFrame(f: Foundry, model: Group, o: UnitRenderOptions): HTMLCanvasElement {
  const st = new UnitStage(f, model, {
    scale: o.scale,
    frame: o.frame,
    bloom: o.bloom !== false,
    ss: o.ss ?? 2,
  });
  const out = st.render(o.yaw, o.seed ?? 0);
  st.dispose();
  return out;
}

/** Render an arbitrary group with the standard rig, no ground (used for the shield shell). */
export function renderPropFrame(
  f: Foundry,
  model: Group,
  frame: WorldRect,
  scale: number,
  o: { bloom?: boolean; shadows?: boolean } = {},
): HTMLCanvasElement {
  const scene = new Scene();
  const rig = createRig(0);
  scene.add(rig.group);
  scene.add(model);
  const { camera, width, height } = makeIsoCamera(0, frame, scale, { x: 0, y: 0, z: 0 });
  return f.render(scene, camera, {
    width,
    height,
    ss: 2,
    bloom: o.bloom ? { strength: 0.6, radius: 0.5, threshold: 0.5 } : undefined,
    exposure: 1.1,
    shadows: o.shadows ?? false,
  });
}
