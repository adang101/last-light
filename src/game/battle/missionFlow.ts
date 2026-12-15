/**
 * Starting a mission battle from the colony scene: open the battle with the colony rules, build the map and the
 * squad, get the art ready for that map, and launch the BattleScene. Resuming a battle left unfinished goes the same
 * way, from the saved battle (the mission is already open then).
 */
import Phaser from 'phaser';
import { t } from '../../i18n';
import { MIN_BATTLE_MINUTES } from '../../data/missions/balance';
import { cloneState } from '../../shared/colony';
import type { ColonyErrorKey } from '../../shared/colony';
import type { BattleState } from '../../shared/battle';
import { DPR, viewSize } from '../ui/display';
import { COLORS, FONT_DISPLAY } from '../ui/theme';
import { prepareBattleArt } from './battleArt';
import type { SavedBattle } from './battleSave';
import { BATTLE_CLASS, buildMissionMap } from './missionBattle';
import { prepareMission, type MissionHost } from './missionHandoff';
import type { MissionBattleStart } from './BattleScene';

export type StartResult = { ok: true } | { ok: false; error: ColonyErrorKey };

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

  const { w, h } = viewSize(scene);
  const cover = scene.add
    .rectangle(0, 0, w, h, 0x05080d, 0.92)
    .setOrigin(0, 0)
    .setDepth(5000)
    .setInteractive();
  const label = scene.add
    .text(w / 2, h / 2, t('ui.battle.preparing'), {
      fontFamily: FONT_DISPLAY,
      fontSize: '22px',
      color: COLORS.textDim,
    })
    .setOrigin(0.5)
    .setResolution(DPR)
    .setDepth(5001);
  // Let the cover paint before the map is generated and the art baked.
  await new Promise((r) => setTimeout(r, 40));
  const map = buildMissionMap(spec);
  await prepareBattleArt({
    scene,
    map,
    squadClasses: spec.squad.map((s) => BATTLE_CLASS[s.classId].classId),
    onProgress: (f) => label.setText(t('ui.battle.preparing_pct', { pct: Math.round(f * 100) })),
  });

  const colony = cloneState(host.state());
  const opened = colony.missions.find((m) => m.id === missionId)?.openedAt ?? null;
  const waitMinutes =
    opened === null ? 0 : Math.max(0, opened + MIN_BATTLE_MINUTES - host.minute());
  const start: MissionBattleStart = {
    context,
    colony,
    ...(resume ? { saved: resume } : {}),
    waitMinutes,
  };
  cover.destroy();
  label.destroy();
  scene.scene.start('Battle', { mission: start });
  return { ok: true };
}
