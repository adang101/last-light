/**
 * The Codex's pages (M4h) as `PickList` options: the sections, a section's entries and one entry's page. The host
 * opens them on its list; nothing here touches the colony.
 */
import { t } from '../../i18n';
import type { ColonyState } from '../../shared/colony';
import type { PickRow } from '../colony/PickList';
import type { SheetPage } from '../colony/ShipUi';
import type { CardModel } from '../story/storyModel';
import { ensureStoryArt } from '../story/artSource';
import { PORTRAIT } from '../story/art';
import { DPR } from '../ui/display';
import { ensureUnitPicture, releaseUnitPicture, unitPictureKey, unitPictureSize } from './art';
import { codexSections, type CodexContext, type CodexEntry, type CodexSectionId } from './model';
import type { ReadMarks } from './read';

export interface CodexHost {
  scene: Phaser.Scene;
  state(): ColonyState;
  context: CodexContext;
  marks: ReadMarks;
  open(page: SheetPage): void;
  openKindlings(): void;
  replay(card: CardModel, after: () => void): void;
}

const sections = (host: CodexHost) => codexSections(host.state(), host.context);
const fresh = (host: CodexHost, entries: readonly CodexEntry[]): number =>
  entries.filter((e) => !host.marks.has(e.id)).length;

const back = (go: () => void) => ({ labelKey: 'ui.story.back', onClick: go });

export function codexRoot(host: CodexHost): SheetPage {
  const rows = (): PickRow[] =>
    sections(host).map((s) => {
      const n = fresh(host, s.entries);
      const kindlings = s.id === 'kindlings';
      return {
        id: s.id,
        label: s.title,
        detail: kindlings
          ? t('ui.codex.section.kindlings_detail')
          : (s.count ?? (s.entries.length === 0 ? t('ui.codex.none') : '')),
        ...(n > 0 ? { tag: t('ui.codex.new_count', { n }) } : {}),
        keepOpen: true,
        onPick: () => {
          if (kindlings) host.openKindlings();
          else host.open(codexSection(host, s.id));
        },
      };
    });
  return {
    name: 'codex',
    options: () => ({ title: t('ui.codex.title'), rows: rows() }),
    sig: () =>
      rows()
        .map((r) => `${r.id}|${r.detail}|${r.tag ?? ''}`)
        .join('\n'),
  };
}

/** A small picture for a list row (a unit is drawn only on its own page). */
function rowArt(host: CodexHost, art: string | undefined): Partial<PickRow> {
  if (!art || art.startsWith('unit:')) return {};
  ensureStoryArt(host.scene, art, DPR);
  return { art, artSize: { w: 32, h: Math.round((32 * PORTRAIT.h) / PORTRAIT.w) } };
}

export function codexSection(host: CodexHost, id: CodexSectionId): SheetPage {
  const section = () => sections(host).find((s) => s.id === id)!;
  const rows = (): PickRow[] =>
    section().entries.map((e) => ({
      id: e.id,
      label: e.title,
      detail: e.detail,
      ...(host.marks.has(e.id) ? {} : { tag: t('ui.codex.new') }),
      ...rowArt(host, e.art),
      keepOpen: true,
      onPick: () => host.open(codexEntry(host, id, e.id)),
    }));
  return {
    name: `codex:${id}`,
    notice: section().count,
    options: () => ({
      title: section().title,
      rows: rows(),
      emptyText: t('ui.codex.none'),
      action: back(() => host.open(codexRoot(host))),
    }),
    sig: () =>
      rows()
        .map((r) => `${r.id}|${r.tag ?? ''}`)
        .join('\n'),
  };
}

export function codexEntry(host: CodexHost, section: CodexSectionId, id: string): SheetPage {
  const e = sections(host)
    .find((s) => s.id === section)!
    .entries.find((x) => x.id === id)!;
  host.marks.mark(e.id);
  const still = { keepOpen: true, onPick: () => undefined };
  const unit = e.art?.startsWith('unit:') ? e.art.slice(5) : null;
  const rows = (): PickRow[] => {
    const out: PickRow[] = [];
    if (unit && ensureUnitPicture(host.scene, unit, DPR))
      out.push({
        id: 'picture',
        label: e.title,
        detail: '',
        art: unitPictureKey(unit),
        artSize: unitPictureSize(unit),
        ...still,
      });
    else if (e.art && ensureStoryArt(host.scene, e.art, DPR))
      out.push({
        id: 'picture',
        label: e.title,
        detail: '',
        art: e.art,
        artSize: { w: PORTRAIT.w / 2, h: PORTRAIT.h / 2 },
        ...still,
      });
    const replay = e.replay;
    if (replay)
      out.push({
        id: 'replay',
        label: t('ui.codex.replay'),
        detail: t('ui.codex.replay_detail'),
        keepOpen: true,
        onPick: () => host.replay(replay, () => host.open(codexEntry(host, section, id))),
      });
    e.body.forEach((text, i) => out.push({ id: `text:${i}`, label: '', detail: text, ...still }));
    return out;
  };
  return {
    name: `codex:${section}:${id}`,
    options: () => ({
      title: e.title,
      rows: rows(),
      reading: true,
      action: back(() => host.open(codexSection(host, section))),
      ...(unit ? { onClose: () => releaseUnitPicture(host.scene, unit) } : {}),
    }),
    sig: () => e.id,
  };
}
