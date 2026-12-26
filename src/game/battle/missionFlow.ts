/**
 * Starting a mission battle from the colony scene: open the battle with the colony rules, build the map and the
 * squad, get the art ready for that map, and launch the BattleScene. Resuming a battle left unfinished goes the same
 * way, from the saved battle (the mission is already open then). Every wait here can outlive the scene that asked
 * (Escape, a restart): after each one the host says whether it is still the current run, and a battle is never
 * started under a scene that has gone.
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { cloneState } from '../../shared/colony';
import type { ColonyErrorKey } from '../../shared/colony';
import type { BattleState } from '../../shared/battle';
import { DPR, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY, fontPx } from '../ui/theme';
import { prepareBattleArt } from './battleArt';
import type { SavedBattle } from './battleSave';
import { buildMissionMap, holdNight } from './missionBattle';
import { prepareMission, type MissionHost } from './missionHandoff';
import type { MissionBattleStart } from './BattleScene';
import { hangarTheme } from '../pixel/boardThemes';
import { missionTheme } from './groundWar';
import { HANGAR_DECK } from '../../data/maps/hangar_deck';
import type { HangarBattleStart } from './hangarBattle';
import { isModal, mute } from '../access/model';

export type StartResult =
  { ok: true } | { ok: false; error: ColonyErrorKey } | { ok: false; cancelled: true };

/**
 * `startMissionBattle(host, missionId)`: dispatches `openBattle` for a mission at contact, builds the battle from its
 * spec and launches the Battle scene. `saved` resumes an unfinished battle of the same mission instead.
 */
export async function startMissionBattle(
  scene: Phaser.Scene,
  host: MissionHost,
  missionId: string,
  saved: SavedBattle | null = null,
): Promise<StartResult> {
  let context = saved?.mission && saved.mission.missionId === missionId ? saved.mission : null;
  let resume: BattleState | undefined = context ? saved?.state : undefined;
  if (!context) {
    const prepared = prepareMission(host, missionId, t);
    if (!prepared.ok) return { ok: false, error: prepared.error as ColonyErrorKey };
    context = prepared.context;
    resume = undefined;
  }
  const spec = context.spec;
  const current = (): boolean => host.current?.() ?? scene.sys.isActive();

  const { w, h } = viewSize(scene);
  const cover = scene.add
    .rectangle(0, 0, w, h, 0x05080d, 0.92)
    .setOrigin(0, 0)
    .setDepth(5000)
    .setInteractive();
  isModal(mute(cover));
  const label = scene.add
    .text(w / 2, h / 2, t('ui.battle.preparing'), {
      fontFamily: FONT_DISPLAY,
      fontSize: fontPx(22),
      color: COLORS.textDim,
    })
    .setOrigin(0.5)
    .setResolution(DPR)
    .setDepth(5001);
  // Let the cover paint before the map is generated and the art baked.
  await new Promise((r) => setTimeout(r, 40));
  if (!current()) return { ok: false, cancelled: true };
  const map = buildMissionMap(spec, holdNight(host.state(), spec));
  await prepareBattleArt({
    scene,
    map,
    squadClasses: spec.squad.map((s) => s.classId),
    ground: {
      drop: spec.drop === true || (spec.cinders?.length ?? 0) > 0,
      supportId: spec.supportId,
      // M4k: a second wave is not on the map yet: its looks are fetched with the rest
      ...(spec.call?.wave ? { wave: spec.call.wave.units } : {}),
    },
    ...missionTheme(map, spec),
    onProgress: (f) => label.setText(t('ui.battle.preparing_pct', { pct: Math.round(f * 100) })),
  });

  if (!current()) return { ok: false, cancelled: true }; // the cover and label went with the scene
  const colony = cloneState(host.state());
  const start: MissionBattleStart = {
    context,
    colony,
    ...(resume ? { saved: resume } : {}),
    now: () => host.minute(),
  };
  cover.destroy();
  label.destroy();
  scene.scene.start('Battle', { mission: start });
  return { ok: true };
}

/** The opening's hangar deck (M4k): the Ember's own hangar. Nothing is opened on the colony; the scene keeps its log. */
export async function startHangarBattle(
  scene: Phaser.Scene,
  hangar: HangarBattleStart,
  current: () => boolean = () => scene.sys.isActive(),
): Promise<StartResult> {
  const { w, h } = viewSize(scene);
  const cover = scene.add
    .rectangle(0, 0, w, h, 0x05080d, 0.92)
    .setOrigin(0, 0)
    .setDepth(5000)
    .setInteractive();
  isModal(mute(cover));
  const label = scene.add
    .text(w / 2, h / 2, t('ui.opening.ui.preparing'), {
      fontFamily: FONT_DISPLAY,
      fontSize: fontPx(22),
      color: COLORS.textDim,
    })
    .setOrigin(0.5)
    .setResolution(DPR)
    .setDepth(5001);
  await new Promise((r) => setTimeout(r, 40));
  if (!current()) return { ok: false, cancelled: true };
  // the room is only a picture: without it the fight goes on
  const room = await import('./hangarRoom').then((m) => m.hangarRoom()).catch(() => null);
  if (!current()) return { ok: false, cancelled: true };
  await prepareBattleArt({
    scene,
    map: HANGAR_DECK,
    squadClasses: hangar.squad.map((m) => m.classId),
    theme: { id: 'hangar', def: { ...hangarTheme(), ...(room ? { edge: room.edge } : {}) } },
    onProgress: (f) => label.setText(t('ui.battle.preparing_pct', { pct: Math.round(f * 100) })),
  });
  if (!current()) return { ok: false, cancelled: true };
  cover.destroy();
  label.destroy();
  scene.scene.start('Battle', { hangar, ...(room ? { room } : {}) });
  return { ok: true };
}
